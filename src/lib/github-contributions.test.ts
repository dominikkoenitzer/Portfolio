import { afterEach, describe, expect, it, vi } from "vitest";
import handler from "../../api/github-contributions.js";

// @ts-expect-error -- the app tsconfig carries no Node types; vitest runs this file in Node.
const env: Record<string, string | undefined> = process.env;
const realFetch = globalThis.fetch;
const realToken = env.GITHUB_TOKEN;

afterEach(() => {
  globalThis.fetch = realFetch;
  if (realToken === undefined) delete env.GITHUB_TOKEN;
  else env.GITHUB_TOKEN = realToken;
  vi.restoreAllMocks();
});

type Reply = { status: number; body: unknown };

async function ask(): Promise<Reply> {
  const reply: Reply = { status: 0, body: null };
  const res = {
    end() {
      return res;
    },
    json(payload: unknown) {
      reply.body = payload;
      return res;
    },
    setHeader() {},
    status(code: number) {
      reply.status = code;
      return res;
    },
  };
  await handler({ method: "GET", query: { username: "dominikkoenitzer" } }, res);
  return reply;
}

describe("github-contributions when GitHub's GraphQL API refuses", () => {
  it.each(["RATE_LIMITED", "RATE_LIMIT"])("answers 429 for GitHub's rate limit (%s), which the widget does not retry", async (type) => {
    env.GITHUB_TOKEN = "stand-in";
    vi.spyOn(console, "error").mockImplementation(() => {});
    // GitHub answers an exhausted GraphQL budget with HTTP 200 and this error type.
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          errors: [{ type, message: "API rate limit exceeded for user ID 1." }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      )) as typeof fetch;

    const reply = await ask();

    expect(reply.status).toBe(429);
  });

  it("answers 502 for any other GraphQL error", async () => {
    env.GITHUB_TOKEN = "stand-in";
    vi.spyOn(console, "error").mockImplementation(() => {});
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({ errors: [{ type: "INSUFFICIENT_SCOPES", message: "Your token has not been granted the required scopes." }] }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      )) as typeof fetch;

    const reply = await ask();

    expect(reply.status).toBe(502);
  });
});
