// @ts-expect-error -- the app tsconfig carries no Node types; vitest runs this file in Node.
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it, vi } from "vitest";

type Reply = { status: number; headers: Record<string, string> };
type Handler = (req: object, res: object) => void;

const server = vi.hoisted(() => ({ handler: null as Handler | null }));
vi.mock("node:http", () => ({
  createServer: (handler: Handler) => {
    server.handler = handler;
    return { listen() {}, close() {} };
  },
}));

const config = JSON.parse(
  readFileSync(new URL("../../vercel.json", import.meta.url), "utf8"),
) as { redirects: { source: string; destination: string; permanent?: boolean }[] };

/** One request to the test server, answered without a socket. */
function request(url: string): Reply {
  const reply: Reply = { status: 0, headers: {} };
  const res = {
    setHeader(key: string, value: string) {
      reply.headers[key.toLowerCase()] = String(value);
    },
    writeHead(status: number, headers: Record<string, string> = {}) {
      reply.status = status;
      for (const [key, value] of Object.entries(headers)) reply.headers[key.toLowerCase()] = value;
      return res;
    },
    end() {
      return res;
    },
  };
  server.handler?.({ url, method: "GET", headers: {} }, res);
  return reply;
}

beforeAll(async () => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  await import("../../scripts/serve-dist.mjs");
});

describe("the test server's redirects", () => {
  it("keeps the query on a redirect, as it does on a trailing slash", () => {
    expect(request("/experience/?ref=old").headers.location).toBe("/experience?ref=old");
    expect(request("/timeline?ref=old").headers.location).toBe("/experience?ref=old");
  });

  it("names on every rule in vercel.json whether it is permanent", () => {
    expect(config.redirects.filter((r) => typeof r.permanent !== "boolean")).toEqual([]);
  });

  it("answers every rule with the status the host gives it", () => {
    for (const rule of config.redirects) {
      const path = rule.source.replace(/:(\w+)\+?/g, "x");
      expect([path, request(path).status]).toEqual([path, rule.permanent === false ? 307 : 308]);
    }
  });
});
