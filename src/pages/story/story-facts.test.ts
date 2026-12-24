import { describe, expect, it } from "vitest";
import type { Story } from "./types";

const stories = import.meta.glob<{ story: Story }>(["./stories/*.ts", "!./stories/*.test.ts"], { eager: true });
const text = (slug: string) => JSON.stringify(stories[`./stories/${slug}.ts`].story);

describe("story facts", () => {
  it("says an Oxidize removal is permanent unless a backup is turned on", () => {
    expect(text("oxidize")).toContain("permanent unless you turn on a backup, with --backup");
    expect(text("oxidize")).not.toMatch(/Nothing goes without a backup|nothing it cannot put back|every piece of it first|one place Oxidize deletes for good/);
  });

  it("says Daifuku runs with the user's own rights by default", () => {
    expect(text("daifuku")).toContain("By default the daemon runs with your own rights");
    expect(text("daifuku")).not.toContain("The daemon runs elevated");
  });

  it("counts nine Spectrum tools", () => {
    expect(text("spectrum")).toContain("Nine colour tools");
  });

  it("points a Remnants comparison at the current upstream commit", () => {
    expect(text("remnants")).toContain("Clone upstream at 04c0d99f");
  });
});
