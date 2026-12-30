import { afterEach, describe, expect, it, vi } from "vitest";

import * as React from "react";
import type { ReactNode } from "react";

import { callComponent, fakeKey, findElement } from "@/lib/fake-hooks";

vi.mock("react-dom", async (actual) => ({ ...(await actual<object>()), createPortal: (node: unknown) => node }));
vi.mock("@/hooks/use-body-scroll-lock", () => ({ useBodyScrollLock: () => {} }));
vi.mock("@/hooks/use-overlay-layer", () => ({ useOverlayLayer: () => () => true }));
// The grow is read from the values it starts at; the springs themselves are not run.
const animate = vi.hoisted(() => vi.fn(() => ({ stop: () => {} })));
// Whether AnimatePresence still holds the viewer: false once it is closing.
const presence = vi.hoisted(() => ({ present: true }));
vi.mock("framer-motion", async (actual) => ({ ...(await actual<object>()), animate, useIsPresent: () => presence.present }));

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

// Renders the viewer again and again with hooks that keep their state, refs and
// effect deps between renders, as React does, so a test can open, arrow and close.
function mountLightbox() {
  type Slot = { value?: unknown; deps?: unknown[]; cleanup?: void | (() => void) };
  const slots: Slot[] = [];
  const internals = (React as unknown as Record<string, { H: unknown }>)
    .__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;
  return (props: Parameters<typeof Lightbox>[0]) => {
    let at = 0;
    const pending: Array<{ layout: boolean; run: () => void }> = [];
    const changed = (slot: Slot, deps?: unknown[]) =>
      !deps || !slot.deps || deps.some((dep, i) => !Object.is(dep, slot.deps?.[i]));
    const effect = (layout: boolean) => (make: () => void | (() => void), deps?: unknown[]) => {
      const slot = (slots[at++] ??= {});
      if (!changed(slot, deps)) return;
      slot.deps = deps;
      pending.push({
        layout,
        run: () => {
          if (typeof slot.cleanup === "function") slot.cleanup();
          slot.cleanup = make();
        },
      });
    };
    const dispatcher = {
      readContext: (context: { _currentValue: unknown }) => context._currentValue,
      useContext: (context: { _currentValue: unknown }) => context._currentValue,
      useCallback: <T,>(callback: T) => callback,
      useMemo: <T,>(make: () => T, deps?: unknown[]) => {
        const slot = (slots[at++] ??= {});
        if (changed(slot, deps) || !("value" in slot)) {
          slot.value = make();
          slot.deps = deps;
        }
        return slot.value as T;
      },
      useRef: <T,>(current: T) => (slots[at++] ??= { value: { current } }).value as { current: T },
      useState: (initial: unknown) => {
        const slot = (slots[at++] ??= { value: typeof initial === "function" ? initial() : initial });
        return [slot.value, (next: unknown) => (slot.value = next)];
      },
      useEffect: effect(false),
      useLayoutEffect: effect(true),
      useInsertionEffect: () => {},
    };
    const previous = internals.H;
    internals.H = dispatcher;
    let tree: ReactNode;
    try {
      tree = Lightbox(props);
    } finally {
      internals.H = previous;
    }
    const image = findElement(tree, (element) => "dragElastic" in element.props)!;
    return {
      image,
      tree,
      // Attaches a stand-in for the <img>, then commits what this render scheduled.
      commit: (element: unknown) => {
        (image.props.ref as { current: unknown }).current = element;
        for (const run of pending.filter((p) => p.layout)) run.run();
        for (const run of pending.filter((p) => !p.layout)) run.run();
      },
    };
  };
}

// An <img> as the effect sees it: its box, whether its file has arrived, and its listeners.
function fakeImage(box: { left: number; top: number; width: number; height: number }, naturalWidth: number) {
  const listeners: Record<string, Array<() => void>> = {};
  const element = {
    box,
    naturalWidth,
    getBoundingClientRect: () => element.box,
    addEventListener: (type: string, listener: () => void) => (listeners[type] ??= []).push(listener),
    removeEventListener: (type: string, listener: () => void) => {
      listeners[type] = (listeners[type] ?? []).filter((l) => l !== listener);
    },
    // The file arrives: the image takes its real size, then `load` fires.
    load(real: typeof box) {
      element.box = real;
      element.naturalWidth = 1600;
      for (const listener of listeners.load ?? []) listener();
    },
    // The file fails: no size, and `error` fires.
    fail() {
      for (const listener of listeners.error ?? []) listener();
    },
  };
  return element;
}

// A crop of the middle half of a picture, 300 by 150 on the page: the whole picture is 600 by 300 there.
const ORIGIN = { rect: { left: 100, top: 200, width: 300, height: 150 }, crop: [0.25, 0.25, 0.75, 0.75] as [number, number, number, number], radius: 8 };
// Where the picture sits in the viewer once its file has arrived.
const SHOWN = { left: 240, top: 150, width: 800, height: 400 };

function stubViewerDocument() {
  vi.stubGlobal("document", {
    activeElement: null,
    addEventListener: () => {},
    getElementById: () => null,
    removeEventListener: () => {},
  });
  vi.stubGlobal("Image", class {});
}

const viewer = (index: number) => ({
  alt: "Shot",
  images: ["/a.webp", "/b.webp"],
  index,
  labels: LABELS,
  onClose: () => {},
  onSelect: () => {},
  origin: ORIGIN,
  originIndex: 0,
});

describe("Lightbox grow out of a crop", () => {
  it("does not measure the grow from a picture whose file has not arrived", () => {
    stubViewerDocument();
    const render = mountLightbox();
    const first = render(viewer(0));
    // Before its file arrives the image is only its 1px border: a 2 by 2 box.
    const image = fakeImage({ left: 639, top: 349, width: 2, height: 2 }, 0);
    first.commit(image);
    const style = first.image.props.style as Record<string, { get: () => unknown }>;
    expect(style.scale.get()).toBeLessThanOrEqual(1);
    image.load(SHOWN);
    // 600 wide on the page, 800 wide in the viewer.
    expect(style.scale.get()).toBe(0.75);
    expect(style.x.get()).toBe(250 - 640);
  });

  it("returns only the picture it was opened on to the crop, and does not replay the grow", () => {
    stubViewerDocument();
    animate.mockClear();
    const render = mountLightbox();
    render(viewer(0)).commit(fakeImage(SHOWN, 1600));
    const grows = animate.mock.calls.length;
    expect(grows).toBeGreaterThan(0);

    // Right: the second picture is no crop's, so it fades on close.
    const second = render(viewer(1));
    second.commit(fakeImage(SHOWN, 1600));
    expect(second.image.props.exit).toBeUndefined();

    // Left: back on the first picture, which fades in like the others and still returns on close.
    const back = render(viewer(0));
    back.commit(fakeImage(SHOWN, 1600));
    expect(animate.mock.calls.length).toBe(grows);
    expect(back.image.props.initial).toEqual({ opacity: 0 });
    expect(back.image.props.exit).toMatchObject({ scale: 0.75, x: 250 - 640 });
  });

  it("keeps a picture whose file is on the way out of sight until it can grow", () => {
    stubViewerDocument();
    const render = mountLightbox();
    const first = render(viewer(0));
    const image = fakeImage({ left: 639, top: 349, width: 2, height: 2 }, 0);
    first.commit(image);
    const style = first.image.props.style as Record<string, { get: () => unknown }>;
    // A file drawn as it arrives already has its full size before `load`.
    expect(style.clipPath.get()).toBe("inset(50% 50% 50% 50%)");
    image.load(SHOWN);
    expect(style.scale.get()).toBe(0.75);
  });

  it("drops a pending grow when the viewer closes before the file arrives", () => {
    stubViewerDocument();
    animate.mockClear();
    const render = mountLightbox();
    const image = fakeImage({ left: 639, top: 349, width: 2, height: 2 }, 0);
    const first = render(viewer(0));
    first.commit(image);
    presence.present = false;
    try {
      render(viewer(0)).commit(image);
      image.load(SHOWN);
    } finally {
      presence.present = true;
    }
    expect(animate).not.toHaveBeenCalled();
    expect((first.image.props.style as Record<string, { get: () => unknown }>).scale.get()).toBe(1);
  });

  it("drops a pending grow when arrowing away, and shows the picture again on the way back", () => {
    stubViewerDocument();
    animate.mockClear();
    const render = mountLightbox();
    const image = fakeImage({ left: 639, top: 349, width: 2, height: 2 }, 0);
    const first = render(viewer(0));
    first.commit(image);
    render(viewer(1)).commit(fakeImage(SHOWN, 1600));
    image.load(SHOWN);
    render(viewer(0)).commit(fakeImage(SHOWN, 1600));
    expect(animate).not.toHaveBeenCalled();
    expect((first.image.props.style as Record<string, { get: () => unknown }>).clipPath.get()).toBe("inset(0% 0% 0% 0% round 16px)");
  });

  it("shows a picture whose file fails instead of keeping it clipped away", () => {
    stubViewerDocument();
    const render = mountLightbox();
    const image = fakeImage({ left: 639, top: 349, width: 2, height: 2 }, 0);
    const first = render(viewer(0));
    first.commit(image);
    image.fail();
    expect((first.image.props.style as Record<string, { get: () => unknown }>).clipPath.get()).toBe("inset(0% 0% 0% 0% round 16px)");
  });
});

// The text a polite live region in the viewer holds, and the language marked on each part of it.
function spoken(tree: ReactNode) {
  const region = findElement(tree, (element) => element.props["aria-live"] === "polite");
  if (!region) return undefined;
  const parts: Array<{ text: string; lang?: string }> = [];
  const walk = (node: ReactNode, lang?: string) => {
    if (node == null || typeof node === "boolean") return;
    if (typeof node === "string" || typeof node === "number") {
      parts.push({ text: String(node), lang });
      return;
    }
    if (Array.isArray(node)) {
      for (const child of node) walk(child, lang);
      return;
    }
    if (React.isValidElement<Record<string, unknown>>(node)) {
      walk(node.props.children as ReactNode, (node.props.lang as string | undefined) ?? lang);
    }
  };
  walk(region.props.children as ReactNode);
  return {
    text: parts.map((part) => part.text).join("").trim(),
    marked: parts.filter((part) => part.lang).map((part) => [part.text, part.lang]),
  };
}

describe("Lightbox announcements", () => {
  const ALTS = ["First capture", "Second capture"];
  const gallery = (index: number, images = ["/a.webp", "/b.webp"]) => ({
    alt: ALTS[index],
    altLang: "en",
    images,
    index,
    labels: { ...LABELS, title: ALTS[index] },
    onClose: () => {},
    onSelect: () => {},
  });

  it("says nothing on open, where the dialog's name already says it", () => {
    stubViewerDocument();
    const render = mountLightbox();
    expect(spoken(render(gallery(0)).tree)).toEqual({ text: "", marked: [] });
  });

  it("says the new place and description after each step, and again when back on the first", () => {
    stubViewerDocument();
    const render = mountLightbox();
    render(gallery(0)).commit(fakeImage(SHOWN, 1600));

    const next = render(gallery(1));
    next.commit(fakeImage(SHOWN, 1600));
    expect(spoken(next.tree)).toEqual({ text: "2 of 2 Second capture", marked: [["Second capture", "en"]] });

    const back = render(gallery(0));
    back.commit(fakeImage(SHOWN, 1600));
    expect(spoken(back.tree)).toEqual({ text: "1 of 2 First capture", marked: [["First capture", "en"]] });

    // A render that changes nothing leaves the same words, so nothing is said twice.
    expect(spoken(render(gallery(0)).tree)).toEqual(spoken(back.tree));
  });

  it("marks no language on the description when it is the page's own", () => {
    stubViewerDocument();
    const render = mountLightbox();
    render({ ...gallery(0), altLang: undefined }).commit(fakeImage(SHOWN, 1600));
    expect(spoken(render({ ...gallery(1), altLang: undefined }).tree)).toEqual({ text: "2 of 2 Second capture", marked: [] });
  });

  it("says nothing new in a viewer with a single capture", () => {
    stubViewerDocument();
    const render = mountLightbox();
    render(gallery(0, ["/a.webp"])).commit(fakeImage(SHOWN, 1600));
    expect(spoken(render(gallery(0, ["/a.webp"])).tree)).toEqual({ text: "", marked: [] });
  });
});
