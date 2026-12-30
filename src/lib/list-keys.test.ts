import { afterEach, describe, expect, it, vi } from "vitest";
import { fakeKey } from "./fake-hooks";
import { listKeyTarget, moveFocusInList } from "./list-keys";

describe("listKeyTarget", () => {
  it("moves down and up one row", () => {
    expect(listKeyTarget("ArrowDown", 0, 4)).toBe(1);
    expect(listKeyTarget("ArrowUp", 2, 4)).toBe(1);
  });

  it("wraps at both ends", () => {
    expect(listKeyTarget("ArrowDown", 3, 4)).toBe(0);
    expect(listKeyTarget("ArrowUp", 0, 4)).toBe(3);
  });

  it("jumps to the first and last row", () => {
    expect(listKeyTarget("Home", 2, 4)).toBe(0);
    expect(listKeyTarget("End", 1, 4)).toBe(3);
  });

  it("starts at an end when no row has focus", () => {
    expect(listKeyTarget("ArrowDown", -1, 4)).toBe(0);
    expect(listKeyTarget("ArrowUp", -1, 4)).toBe(3);
  });

  it("leaves other keys and empty lists alone", () => {
    expect(listKeyTarget("Enter", 1, 4)).toBeNull();
    expect(listKeyTarget("Tab", 1, 4)).toBeNull();
    expect(listKeyTarget("ArrowDown", -1, 0)).toBeNull();
  });
});

describe("moveFocusInList", () => {
  afterEach(() => vi.unstubAllGlobals());

  // A list of three buttons with focus on the second.
  function press(key: string, held: Parameters<typeof fakeKey>[1] = {}) {
    const focused: number[] = [];
    const buttons = [0, 1, 2].map((i) => ({ focus: () => focused.push(i) }));
    vi.stubGlobal("document", { activeElement: buttons[1] });
    const event = fakeKey(key, held, { currentTarget: { querySelectorAll: () => buttons } });
    moveFocusInList(event as never);
    return { cancelled: event.defaultPrevented, focused };
  }

  it("moves focus with a plain arrow, Home and End", () => {
    expect(press("ArrowDown")).toEqual({ cancelled: true, focused: [2] });
    expect(press("Home")).toEqual({ cancelled: true, focused: [0] });
    expect(press("End")).toEqual({ cancelled: true, focused: [2] });
  });

  it.each([
    ["Alt+Home (home page)", "Home", { altKey: true }],
    ["Alt+ArrowUp", "ArrowUp", { altKey: true }],
    ["Meta+ArrowDown (end of page on a Mac)", "ArrowDown", { metaKey: true }],
    ["Meta+ArrowUp (top of page on a Mac)", "ArrowUp", { metaKey: true }],
    ["Ctrl+End (end of page)", "End", { ctrlKey: true }],
  ] as const)("leaves %s to the browser", (_name, key, held) => {
    expect(press(key, held)).toEqual({ cancelled: false, focused: [] });
  });
});
