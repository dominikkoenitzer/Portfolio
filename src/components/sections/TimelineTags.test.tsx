import { describe, expect, it } from "vitest";

import { callComponent, findElement } from "@/lib/fake-hooks";
import { TimelineTags } from "./TimelineTags";

const TAGS = ["Alpha", "Beta", "Gamma", "Delta", "Epsilon"];

// The "+N" chip of a row that shows two tags, rendered with the popover open or shut.
function chip(open: boolean) {
  const { tree } = callComponent(
    TimelineTags,
    { tags: TAGS, moreLabel: (count: number) => `${count} more` },
    [2, open],
  );
  return findElement(tree, (element) => element.type === "button")!.props as {
    onClick: (event: unknown) => void;
    onPointerEnter: (event: unknown) => void;
  };
}

// A click as Radix's PopoverTrigger runs it: the chip's own handler, then the
// library's toggle unless that handler cancelled it (composeEventHandlers).
function click(props: ReturnType<typeof chip>, open: boolean) {
  const event = {
    defaultPrevented: false,
    preventDefault() {
      event.defaultPrevented = true;
    },
  };
  props.onClick(event);
  return event.defaultPrevented ? open : !open;
}

describe("TimelineTags +N chip", () => {
  it("stays open when the mouse clicks the chip its hover opened", () => {
    const props = chip(true);
    props.onPointerEnter({ pointerType: "mouse" });
    expect(click(props, true)).toBe(true);
    // A second click closes it.
    expect(click(props, true)).toBe(false);
  });

  it("still opens on a tap and on Enter", () => {
    const tapped = chip(false);
    tapped.onPointerEnter({ pointerType: "touch" });
    expect(click(tapped, false)).toBe(true);
    expect(click(chip(false), false)).toBe(true);
  });

  it("opens on a click after the hover-opened popover was dismissed", () => {
    const props = chip(false);
    props.onPointerEnter({ pointerType: "mouse" });
    expect(click(props, false)).toBe(true);
  });
});
