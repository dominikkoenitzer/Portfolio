import type { KeyboardEvent } from "react";
import { describe, expect, it, vi } from "vitest";

import { callComponent, fakeKey, findElement } from "@/lib/fake-hooks";

vi.mock("@/lib/translations", () => ({ translations: {} }));
vi.mock("@/components/effects/project-effects", () => ({ Lightbox: () => null }));

const { Pills } = await import("./kit");

const OPTIONS = [
  { value: "a", label: "A" },
  { value: "b", label: "B" },
  { value: "c", label: "C" },
] as const;

function press(key: string, held: Parameters<typeof fakeKey>[1] = {}) {
  const onChange = vi.fn();
  const focused: number[] = [];
  const buttons = OPTIONS.map((_, i) => ({ focus: () => focused.push(i) }));
  const { tree } = callComponent(Pills<"a" | "b" | "c">, { label: "Pick", onChange, options: OPTIONS, value: "b" });
  const group = findElement(tree, (el) => el.props.role === "radiogroup");
  const event = fakeKey(key, held, { currentTarget: { querySelectorAll: () => buttons } });
  (group?.props.onKeyDown as (e: KeyboardEvent<HTMLDivElement>) => void)(event as never);
  return { cancelled: event.defaultPrevented, changed: onChange.mock.calls.map((c) => c[0]), focused };
}

describe("Pills keys", () => {
  it("moves the choice and the focus with a plain arrow", () => {
    expect(press("ArrowRight")).toEqual({ cancelled: true, changed: ["c"], focused: [2] });
    expect(press("ArrowUp")).toEqual({ cancelled: true, changed: ["a"], focused: [0] });
  });

  it.each([
    ["Alt+ArrowLeft", "ArrowLeft", { altKey: true }],
    ["Alt+ArrowRight", "ArrowRight", { altKey: true }],
    ["Meta+ArrowLeft", "ArrowLeft", { metaKey: true }],
    ["Meta+ArrowDown", "ArrowDown", { metaKey: true }],
    ["Ctrl+ArrowUp", "ArrowUp", { ctrlKey: true }],
  ] as const)("leaves %s to the browser", (_name, key, held) => {
    expect(press(key, held)).toEqual({ cancelled: false, changed: [], focused: [] });
  });
});
