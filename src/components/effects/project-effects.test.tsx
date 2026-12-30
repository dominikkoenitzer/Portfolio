import { afterEach, describe, expect, it, vi } from "vitest";

import { callComponent, fakeKey } from "@/lib/fake-hooks";

vi.mock("react-dom", async (actual) => ({ ...(await actual<object>()), createPortal: (node: unknown) => node }));
vi.mock("@/hooks/use-body-scroll-lock", () => ({ useBodyScrollLock: () => {} }));
vi.mock("@/hooks/use-overlay-layer", () => ({ useOverlayLayer: () => () => true }));

const { Lightbox } = await import("./project-effects");

const LABELS = { close: "Close", counter: "{index} of {total}", next: "Next", previous: "Previous", thumb: "Show {index}", title: "Pictures" };

afterEach(() => vi.unstubAllGlobals());

// The viewer on the second of three pictures, with the document key listener it binds.
function press(key: string, held: Parameters<typeof fakeKey>[1] = {}) {
  const listeners: Array<(event: unknown) => void> = [];
  vi.stubGlobal("document", {
    activeElement: null,
    addEventListener: (type: string, listener: (event: unknown) => void) => {
      if (type === "keydown") listeners.push(listener);
    },
    getElementById: () => null,
    removeEventListener: () => {},
  });
  vi.stubGlobal("Image", class {});
  const onSelect = vi.fn();
  const onClose = vi.fn();
  const { effects } = callComponent(Lightbox, {
    alt: "Shot",
    images: ["/a.png", "/b.png", "/c.png"],
    index: 1,
    labels: LABELS,
    onClose,
    onSelect,
  });
  for (const effect of effects) effect();
  const event = fakeKey(key, held);
  for (const listener of listeners) listener(event);
  return { cancelled: event.defaultPrevented, closed: onClose.mock.calls.length, shown: onSelect.mock.calls.map((c) => c[0]) };
}

describe("Lightbox keys", () => {
  it("moves through the pictures with a plain arrow, Home and End", () => {
    expect(press("ArrowRight")).toEqual({ cancelled: true, closed: 0, shown: [2] });
    expect(press("ArrowLeft")).toEqual({ cancelled: true, closed: 0, shown: [0] });
    expect(press("Home")).toEqual({ cancelled: true, closed: 0, shown: [0] });
    expect(press("End")).toEqual({ cancelled: true, closed: 0, shown: [2] });
  });

  it.each([
    ["Alt+ArrowLeft (Back)", "ArrowLeft", { altKey: true }],
    ["Alt+ArrowRight (Forward)", "ArrowRight", { altKey: true }],
    ["Alt+Home (home page)", "Home", { altKey: true }],
    ["Meta+ArrowLeft (Back on a Mac)", "ArrowLeft", { metaKey: true }],
    ["Meta+ArrowRight (Forward on a Mac)", "ArrowRight", { metaKey: true }],
    ["Ctrl+End (end of page)", "End", { ctrlKey: true }],
  ] as const)("leaves %s to the browser", (_name, key, held) => {
    expect(press(key, held)).toEqual({ cancelled: false, closed: 0, shown: [] });
  });

  it("still closes on Escape", () => {
    expect(press("Escape")).toEqual({ cancelled: true, closed: 1, shown: [] });
  });
});
