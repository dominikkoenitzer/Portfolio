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

// The headers of the last answer, kept apart so the replies above compare whole.
let headers: Record<string, string> = {};

async function ask(): Promise<Reply> {
  const reply: Reply = { status: 0, body: null };
  headers = {};
  const res = {
    end() {
      return res;
    },
    json(payload: unknown) {
      reply.body = payload;
      return res;
    },
    setHeader(name: string, value: string) {
      headers[name.toLowerCase()] = value;
    },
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

describe("github-contributions when GitHub does not answer", () => {
  it("gives up at its deadline with a 504, which the widget retries", async () => {
    env.GITHUB_TOKEN = "stand-in";
    vi.spyOn(console, "error").mockImplementation(() => {});
    // The deadline is handed over by hand, so the test does not wait it out.
    const deadline = new AbortController();
    vi.spyOn(AbortSignal, "timeout").mockImplementation(() => deadline.signal);
    globalThis.fetch = ((_url: unknown, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
      })) as typeof fetch;

    const answer = ask();
    await new Promise((resolve) => setTimeout(resolve, 0));
    deadline.abort(new DOMException("The operation timed out.", "TimeoutError"));
    const reply = await Promise.race([
      answer,
      new Promise<"no answer">((resolve) => setTimeout(() => resolve("no answer"), 1000)),
    ]);

    expect(reply).not.toBe("no answer");
    expect((reply as Reply).status).toBe(504);
  });

  it("still answers with the calendar when only the commits stall", async () => {
    env.GITHUB_TOKEN = "stand-in";
    vi.spyOn(console, "error").mockImplementation(() => {});
    const deadline = new AbortController();
    vi.spyOn(AbortSignal, "timeout").mockImplementation(() => deadline.signal);
    const calendar = { totalContributions: 7, weeks: [] };
    globalThis.fetch = ((_url: unknown, init?: RequestInit) =>
      String(init?.body).includes("contributionCalendar")
        ? Promise.resolve(new Response(JSON.stringify({ data: { user: { contributionsCollection: { contributionCalendar: calendar } } } })))
        : new Promise((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
          })) as typeof fetch;

    const answer = ask();
    await new Promise((resolve) => setTimeout(resolve, 0));
    deadline.abort(new DOMException("The operation timed out.", "TimeoutError"));

    expect(await answer).toEqual({ status: 200, body: { total: 7, weeks: [], recentCommits: [] } });
  });
});

const OWNER = "dominikkoenitzer";
const calendarReply = {
  data: { user: { contributionsCollection: { contributionCalendar: { totalContributions: 3, weeks: [] } } } },
};
const commit = (message: string, login: string, day: number) => ({
  message,
  committedDate: `2026-03-0${day}T10:00:00Z`,
  url: `https://example.com/commit/${day}`,
  oid: `oid${day}`,
  author: { user: { login } },
});
const repo = (name: string, visibility: { isPrivate?: boolean }, ...commits: ReturnType<typeof commit>[]) => ({
  name,
  ...visibility,
  defaultBranchRef: { target: { history: { nodes: commits } } },
});

/** Answers the calendar query, and the commits query with `commits`, as GitHub would. */
function gitHub(commits: () => Response) {
  globalThis.fetch = (async (_url: unknown, init?: RequestInit) =>
    String(init?.body).includes("contributionCalendar")
      ? new Response(JSON.stringify(calendarReply), { status: 200 })
      : commits()) as typeof fetch;
}
const repositories = (...nodes: ReturnType<typeof repo>[]) => () =>
  new Response(JSON.stringify({ data: { user: { repositories: { nodes } } } }), { status: 200 });
const shown = (reply: Reply) =>
  (reply.body as { recentCommits: { message: string; repository: string }[] }).recentCommits.map(
    (c) => `${c.repository}: ${c.message}`,
  );

describe("github-contributions recent commits", () => {
  it("publishes no commit of a private repository, even when GitHub hands one over", async () => {
    env.GITHUB_TOKEN = "stand-in";
    gitHub(
      repositories(
        repo("open-thing", { isPrivate: false }, commit("public work", OWNER, 1)),
        repo("secret-thing", { isPrivate: true }, commit("private work", OWNER, 2)),
      ),
    );

    const reply = await ask();

    expect(reply.status).toBe(200);
    expect(shown(reply)).toEqual(["open-thing: public work"]);
  });

  it("publishes no commit of a repository whose visibility is not given", async () => {
    env.GITHUB_TOKEN = "stand-in";
    gitHub(
      repositories(
        repo("open-thing", { isPrivate: false }, commit("public work", OWNER, 1)),
        repo("unknown-thing", {}, commit("unmarked work", OWNER, 2)),
      ),
    );

    expect(shown(await ask())).toEqual(["open-thing: public work"]);
  });

  it("lists only the owner's own commits, not those of other authors", async () => {
    env.GITHUB_TOKEN = "stand-in";
    gitHub(
      repositories(
        repo(
          "open-thing",
          { isPrivate: false },
          commit("own work", OWNER, 1),
          commit("someone else's work", "another-person", 2),
        ),
      ),
    );

    expect(shown(await ask())).toEqual(["open-thing: own work"]);
  });
});

describe("github-contributions cache header", () => {
  it("keeps a full answer for an hour", async () => {
    env.GITHUB_TOKEN = "stand-in";
    gitHub(repositories(repo("open-thing", { isPrivate: false }, commit("own work", OWNER, 1))));

    await ask();

    expect(headers["cache-control"]).toBe("public, s-maxage=3600, stale-while-revalidate=86400");
  });

  it("keeps an answer whose commits query failed for a minute only", async () => {
    env.GITHUB_TOKEN = "stand-in";
    gitHub(() => new Response("bad gateway", { status: 502 }));

    const reply = await ask();

    expect(reply).toEqual({ status: 200, body: { total: 3, weeks: [], recentCommits: [] } });
    expect(headers["cache-control"]).toBe("public, s-maxage=60, stale-while-revalidate=300");
  });

  it("keeps an answer whose commits query came back with GraphQL errors for a minute only", async () => {
    env.GITHUB_TOKEN = "stand-in";
    gitHub(
      () =>
        new Response(JSON.stringify({ errors: [{ type: "RATE_LIMITED", message: "API rate limit exceeded." }] }), {
          status: 200,
        }),
    );

    const reply = await ask();

    expect(reply.status).toBe(200);
    expect(headers["cache-control"]).toBe("public, s-maxage=60, stale-while-revalidate=300");
  });
});
