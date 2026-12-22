import { beforeEach, describe, expect, it } from "vitest";

import {
  holdReload,
  holdsReload,
  reloadWhenFree,
  resetReloadHold,
} from "./reload-hold";

describe("a reload held back", () => {
  beforeEach(() => resetReloadHold());

  it("runs at once while nothing holds it", () => {
    let reloads = 0;
    reloadWhenFree(() => (reloads += 1));
    expect(reloads).toBe(1);
  });

  it("waits while something holds it and runs when that lets go", () => {
    let reloads = 0;
    const letGo = holdReload();
    reloadWhenFree(() => (reloads += 1));
    expect(reloads).toBe(0);
    letGo();
    expect(reloads).toBe(1);
  });

  it("waits until the last hold lets go", () => {
    let reloads = 0;
    const first = holdReload();
    const second = holdReload();
    reloadWhenFree(() => (reloads += 1));
    first();
    expect(reloads).toBe(0);
    second();
    expect(reloads).toBe(1);
  });

  it("counts a hold let go twice only once", () => {
    let reloads = 0;
    const first = holdReload();
    const second = holdReload();
    reloadWhenFree(() => (reloads += 1));
    first();
    first();
    expect(reloads).toBe(0);
    second();
    expect(reloads).toBe(1);
  });

  it("runs a reload only once, however many holds let go after it", () => {
    let reloads = 0;
    const letGo = holdReload();
    reloadWhenFree(() => (reloads += 1));
    letGo();
    holdReload()();
    expect(reloads).toBe(1);
  });

  it("holds nothing back when no reload was asked for", () => {
    const letGo = holdReload();
    letGo();
    let reloads = 0;
    reloadWhenFree(() => (reloads += 1));
    expect(reloads).toBe(1);
  });
});

describe("what the contact form holds a reload for", () => {
  it("holds while a message is unsent and while the confirmation stands", () => {
    // Arriving, typing, sending, the confirmation in place of the form, and "Send another" pressed.
    const steps = [
      { unsent: false, status: "idle" },
      { unsent: true, status: "idle" },
      { unsent: true, status: "sending" },
      { unsent: false, status: "sent" },
      { unsent: false, status: "idle" },
    ] as const;

    expect(steps.map((s) => holdsReload(s.unsent, s.status))).toEqual([
      false,
      true,
      true,
      true,
      false,
    ]);
  });

  it("lets go once the text is gone and nothing was sent", () => {
    expect(holdsReload(false, "idle")).toBe(false);
    expect(holdsReload(false, "sending")).toBe(false);
  });
});
