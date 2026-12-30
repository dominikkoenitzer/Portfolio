import type { ReactElement, ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { callComponent, findElement } from "@/lib/fake-hooks";

vi.mock("framer-motion", async (actual) => ({ ...(await actual<object>()), useReducedMotion: () => false }));
vi.mock("react-dom", async (actual) => ({ ...(await actual<object>()), createPortal: (node: unknown) => node }));
vi.mock("@/hooks/use-body-scroll-lock", () => ({ useBodyScrollLock: () => {} }));
vi.mock("@/hooks/use-opener-origin", () => ({ useOpenerOrigin: () => {} }));
vi.mock("@/hooks/use-overlay-layer", () => ({ useOverlayLayer: () => () => true }));
vi.mock("@/lib/language-context", () => ({ useLanguage: () => ({ language: "en" }) }));
vi.mock("@/lib/translations", () => ({
  translations: { en: { about: new Proxy({}, { get: (_, key) => String(key) }) } },
}));

const { CvPreview } = await import("./CvPreview");

afterEach(() => vi.unstubAllGlobals());

const escape = () => Object.assign(new Event("keydown"), { key: "Escape" });

// The open dialog with a document loaded in its frame; the frame's window is where keys go once the visitor clicked into it.
function openDialog() {
  const opener = { focus: vi.fn() };
  const frameWindow = new EventTarget();
  const frame = Object.assign(new EventTarget(), { contentWindow: frameWindow });
  const panel = { querySelector: (selector: string) => (selector === "iframe" ? frame : null) };
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal("document", { activeElement: opener, body: {}, getElementById: () => null });

  const { tree: preview } = callComponent(CvPreview, {}, [true]);
  const dialog = findElement(preview, (el) => typeof el.props.onClose === "function") as ReactElement<{
    onClose: () => void;
  }>;
  const onClose = vi.fn();
  const { tree, effects } = callComponent(dialog.type as (props: object) => ReactNode, { ...dialog.props, onClose });
  const panelEl = findElement(tree, (el) => el.props.role === "dialog") as ReactElement<{ ref: { current: unknown } }>;
  panelEl.props.ref.current = panel;
  const cleanups = effects.map((effect) => effect());
  frame.dispatchEvent(new Event("load"));
  const close = () => {
    for (const cleanup of cleanups) if (typeof cleanup === "function") cleanup();
  };
  return { frame, frameWindow, onClose, opener, close };
}

describe("CvPreview Escape", () => {
  it("closes the preview from the outer page", () => {
    const { onClose } = openDialog();
    window.dispatchEvent(escape());
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closes the preview with focus inside the document", () => {
    const { frameWindow, onClose } = openDialog();
    frameWindow.dispatchEvent(escape());
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closes the preview from a document loaded anew in the frame", () => {
    const { frame, onClose } = openDialog();
    const reloaded = new EventTarget();
    frame.contentWindow = reloaded;
    frame.dispatchEvent(new Event("load"));
    reloaded.dispatchEvent(escape());
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("leaves other keys inside the document alone", () => {
    const { frameWindow, onClose } = openDialog();
    frameWindow.dispatchEvent(Object.assign(new Event("keydown"), { key: "a" }));
    expect(onClose).not.toHaveBeenCalled();
  });

  it("stops listening in the document once closed, focus back on the opener", () => {
    const { frameWindow, onClose, opener, close } = openDialog();
    close();
    frameWindow.dispatchEvent(escape());
    expect(onClose).not.toHaveBeenCalled();
    expect(opener.focus).toHaveBeenCalled();
  });
});
