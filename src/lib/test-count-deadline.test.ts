import { afterEach, describe, expect, it, vi } from "vitest";
import handler from "../../api/test-count.js";

const realFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = realFetch;
  vi.restoreAllMocks();
});

describe("test-count when GitHub does not answer", () => {
  it("gives up at its deadline instead of holding the request open", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    // The deadline is handed over by hand, so the test does not wait it out.
    const deadline = new AbortController();
    vi.spyOn(AbortSignal, "timeout").mockImplementation(() => deadline.signal);
    globalThis.fetch = ((_url: unknown, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
      })) as typeof fetch;
    const reply = { status: 0 };
    const res = {
      end() {
        return res;
      },
      json() {
        return res;
      },
      setHeader() {},
      status(code: number) {
        reply.status = code;
        return res;
      },
    };

    const answer = handler({ method: "GET", query: { project: "mochi" } }, res);
    await new Promise((resolve) => setTimeout(resolve, 0));
    deadline.abort(new DOMException("The operation timed out.", "TimeoutError"));
    const settled = await Promise.race([
      answer.then(() => "answered"),
      new Promise<"no answer">((resolve) => setTimeout(() => resolve("no answer"), 1000)),
    ]);

    expect(settled).toBe("answered");
    expect(reply.status).toBe(502);
  });
});
