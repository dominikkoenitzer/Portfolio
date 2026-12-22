import { describe, expect, it, vi } from "vitest";

import { prefetchStoryFor } from "@/pages/story/story-loader";
import { createPrefetchRegistry } from "./route-prefetch";

vi.mock("@/pages/story/story-loader", () => ({ prefetchStoryFor: vi.fn() }));

describe("createPrefetchRegistry and project stories", () => {
  it("warms the story of every project link, not only the first", () => {
    const registry = createPrefetchRegistry(() => Promise.resolve({}), () => null);
    registry.arm();
    registry.prefetch("/projects/zephyr");
    registry.prefetch("/projects/entropy");
    expect(vi.mocked(prefetchStoryFor).mock.calls).toEqual([
      ["/projects/zephyr"],
      ["/projects/entropy"],
    ]);
  });
});
