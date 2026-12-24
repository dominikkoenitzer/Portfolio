import { describe, expect, it } from "vitest";

import { pathOnly } from "./path-only";

describe("pathOnly", () => {
  it.each([
    ["https://site.example/projects?q=typed%20text&sort=az", "https://site.example/projects"],
    ["https://site.example/projects#typed?q=text", "https://site.example/projects"],
    ["https://site.example/projects/zephyr", "https://site.example/projects/zephyr"],
    ["https://site.example/", "https://site.example/"],
  ])("sends %s as %s", (url, sent) => {
    expect(pathOnly({ type: "pageview", url })).toEqual({ type: "pageview", url: sent });
  });
});
