import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchFailedFiles, serverAnswers } from "@/lib/server-answers";

const origin = "https://example.invalid";
const fetch = vi.fn();

beforeEach(() => {
  fetch.mockReset().mockResolvedValue({ status: 200 });
  vi.stubGlobal("fetch", fetch);
  vi.stubGlobal("navigator", { onLine: true });
  vi.stubGlobal("window", { location: { href: `${origin}/about`, origin } });
  vi.stubGlobal("performance", {
    getEntriesByType: () => [
      { decodedBodySize: 900, name: `${origin}/assets/arrived.js` },
      { decodedBodySize: 0, name: `${origin}/assets/failed.js` },
      { decodedBodySize: 0, name: `${origin}/assets/style.css` },
      { decodedBodySize: 0, name: "https://elsewhere.invalid/assets/x.js" },
    ],
  });
  vi.stubGlobal("document", {
    querySelectorAll: () => [
      { href: `${origin}/assets/arrived.js` },
      { href: `${origin}/assets/never-seen.js` },
    ],
  });
});

afterEach(() => vi.unstubAllGlobals());

const asked = () => fetch.mock.calls.map(([url]) => url as string);

describe("files that never arrived", () => {
  it("are fetched past the cache, and only those", async () => {
    await fetchFailedFiles();
    expect(asked()).toEqual([
      `${origin}/assets/failed.js`,
      `${origin}/assets/never-seen.js`,
    ]);
    expect(fetch.mock.calls[0]?.[1]).toMatchObject({ cache: "reload" });
  });

  it("change nothing about the answer when they fail again", async () => {
    fetch.mockImplementation((url: string) =>
      url.endsWith(".js")
        ? Promise.reject(new Error("gone"))
        : Promise.resolve({ status: 200 }),
    );
    expect(await serverAnswers()).toBe(true);
  });

  it("are left alone while the server is away", async () => {
    fetch.mockResolvedValue({ status: 503 });
    expect(await serverAnswers()).toBe(false);
    expect(asked()).toEqual([`${origin}/about`]);
  });
});

describe("a server that stays silent", () => {
  it("counts as away after five seconds", async () => {
    const limit = vi.spyOn(AbortSignal, "timeout");
    const cut = new AbortController();
    limit.mockReturnValue(cut.signal);
    fetch.mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener("abort", () =>
            reject(new Error("cut off")),
          );
        }),
    );
    const answer = serverAnswers();
    expect(limit).toHaveBeenCalledWith(5000);
    cut.abort();
    expect(await answer).toBe(false);
    limit.mockRestore();
  });
});
