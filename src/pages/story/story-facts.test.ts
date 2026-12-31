import { describe, expect, it } from "vitest";
import llmsFull from "../../../public/llms-full.txt?raw";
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

  it("shows Inkling's backup and Shrine's resolution steps as the apps do them now", () => {
    expect(text("inkling")).toContain("VACUUM INTO");
    expect(text("inkling")).not.toContain("wal_checkpoint");
    expect(text("punds")).toContain("steps of a tenth");
    expect(text("punds")).not.toMatch(/qualityStepper|three tiers|18 tests/);
    expect(llmsFull).not.toContain("quality tiers");
  });

  it("counts nine Spectrum tools", () => {
    expect(text("spectrum")).toContain("Nine colour tools");
  });

  it("says what Alt+E types, how Zephyr reads a date and where Jester writes first", () => {
    expect(text("entropy")).toContain("the username alone where the page asks only for that");
    expect(text("time")).toContain("pickBestSample<T extends SyncSample>");
    expect(text("zephyr")).toContain("today and tomorrow last");
    expect(text("zephyr")).toContain("only after on, by, due, until or this");
    expect(text("zephyr")).not.toMatch(/every write/);
    expect(text("jester")).not.toContain("hidden temporary file");
  });

  it("points a Remnants comparison at the current upstream commit", () => {
    expect(text("remnants")).toContain("Clone upstream at 04c0d99f");
  });
});
