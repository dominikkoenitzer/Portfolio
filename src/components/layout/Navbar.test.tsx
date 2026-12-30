import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { callComponent, findElement } from "@/lib/fake-hooks";

const dismiss = vi.hoisted(() => vi.fn());
const toast = vi.hoisted(() => vi.fn((_shown: unknown) => ({ dismiss })));
const reload = vi.hoisted(() => vi.fn());
const fetch = vi.fn();
let online = true;

type Shown = {
  title: string;
  closeLabel: string;
  action?: ReactElement<{ altText: string; onClick: () => void; children: string }>;
};

// The palette's chunk fails the way it does offline, or in a tab left open across a deploy.
const palette = vi.hoisted(() => ({ gone: true }));
vi.mock("@/components/search/SearchDialog", () => {
  if (palette.gone) throw new Error("Failed to fetch dynamically imported module");
  return { default: () => null };
});
vi.mock("@/components/search/search-index", () => ({ buildSearchIndex: () => {} }));
vi.mock("@/hooks/use-toast", () => ({ toast }));
vi.mock("framer-motion", () => ({
  m: new Proxy({}, { get: () => () => null }),
  useMotionValueEvent: () => {},
  useScroll: () => ({ scrollY: {} }),
}));
vi.mock("lenis/react", () => ({ useLenis: () => undefined }));
vi.mock("react-router-dom", () => ({ Link: () => null, useLocation: () => ({ pathname: "/" }) }));
vi.mock("@/components/search/SearchTrigger", () => ({ SearchTrigger: () => null }));
vi.mock("@/components/layout/LanguageToggle", () => ({ LanguageToggle: () => null }));
vi.mock("@/components/layout/ThemeToggle", () => ({ ThemeToggle: () => null }));
vi.mock("@/components/layout/NavbarMobileMenu", () => ({ NavbarMobileMenu: () => null }));
vi.mock("@/constants", () => ({ NAV_LINKS: [{ name: "Home", targetId: "/" }] }));
vi.mock("@/hooks/use-body-scroll-lock", () => ({ useBodyScrollLock: () => {} }));
vi.mock("@/hooks/use-overlay-layer", () => ({ useOverlayLayer: () => () => true }));
vi.mock("@/hooks/use-haptic", () => ({ useHaptic: () => () => {} }));
vi.mock("@/hooks/use-route-prefetch", () => ({ useRoutePrefetch: () => ({ warm: () => {} }) }));
vi.mock("@/lib/motion-ready", () => ({ useMotionLayoutReady: () => false }));
vi.mock("@/lib/prefers-reduced-motion", () => ({ prefersReducedMotion: () => false }));
vi.mock("@/lib/language-context", () => ({ useLanguage: () => ({ language: "de" }) }));
const de = {
  contact: { closeNotice: "Hinweis schließen" },
  errorBoundary: { reload: "Neu laden" },
  nav: { closeMenu: "Menü schließen", home: "Start", navigation: "Navigation", openMenu: "Menü öffnen" },
  search: { label: "Suche", loadFailed: "Suche nicht geladen, Verbindung?", loadFailedReload: "Suche nicht geladen, neu laden", open: "Suche öffnen", placeholder: "Suchen" },
};
vi.mock("@/lib/translations", () => ({ translations: { de, en: de } }));

const { Navbar } = await import("./Navbar");
const { holdReload, resetReloadHold } = await import("@/lib/reload-hold");
const { SearchTrigger } = await import("@/components/search/SearchTrigger");

beforeEach(() => {
  vi.stubGlobal("document", { activeElement: null, body: { style: {} } });
  vi.stubGlobal("window", { location: { href: "https://example.invalid/", reload } });
  vi.stubGlobal("navigator", {
    get onLine() {
      return online;
    },
  });
  vi.stubGlobal("fetch", fetch);
  online = true;
  fetch.mockResolvedValue({ status: 200 });
});
afterEach(() => {
  vi.unstubAllGlobals();
  resetReloadHold();
  toast.mockClear();
  dismiss.mockClear();
  reload.mockClear();
  fetch.mockReset();
});

/** The header's search button, as the bar renders it. */
function trigger() {
  const { tree } = callComponent(Navbar, {});
  const button = findElement(tree, (el) => el.type === SearchTrigger);
  return button!.props as { onOpen: () => void; onPreload: () => void };
}

const settle = () => new Promise((done) => setTimeout(done, 0));

describe("a search palette that cannot load", () => {
  it("offline tells the visitor who opened it, in the page's language, and offers no reload", async () => {
    online = false;
    trigger().onOpen();
    await settle();
    expect(toast).toHaveBeenCalledTimes(1);
    const shown = toast.mock.calls[0][0] as Shown;
    expect(shown.title).toBe("Suche nicht geladen, Verbindung?");
    expect(shown.closeLabel).toBe("Hinweis schließen");
    expect(shown.action).toBeUndefined();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("offers no reload either while the server is out of reach or answers with an error", async () => {
    fetch.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    const { onOpen } = trigger();
    onOpen();
    await settle();
    fetch.mockResolvedValueOnce({ status: 503 });
    onOpen();
    await settle();
    expect(toast).toHaveBeenCalledTimes(2);
    for (const [shown] of toast.mock.calls as [Shown][]) {
      expect(shown.title).toBe("Suche nicht geladen, Verbindung?");
      expect(shown.action).toBeUndefined();
    }
  });

  it("offers a reload when the server answers, and reloads only if it still does", async () => {
    trigger().onOpen();
    await settle();
    const shown = toast.mock.calls[0][0] as Shown;
    expect(shown.title).toBe("Suche nicht geladen, neu laden");
    expect(shown.action!.props.children).toBe("Neu laden");
    expect(shown.action!.props.altText).toBe("Neu laden");
    online = false;
    shown.action!.props.onClick();
    await settle();
    expect(reload).not.toHaveBeenCalled();
    expect((toast.mock.calls[1][0] as Shown).title).toBe("Suche nicht geladen, Verbindung?");
    online = true;
    shown.action!.props.onClick();
    await settle();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("waits with the reload while the contact form holds an unsent message", async () => {
    const letGo = holdReload();
    trigger().onOpen();
    await settle();
    (toast.mock.calls[0][0] as Shown).action!.props.onClick();
    await settle();
    expect(reload).not.toHaveBeenCalled();
    letGo();
    await settle();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("speaks once when a second press fails while the first check is out", async () => {
    let answer: (res: { status: number }) => void = () => {};
    fetch.mockReturnValueOnce(new Promise((done) => (answer = done)));
    const { onOpen } = trigger();
    onOpen();
    await settle();
    onOpen();
    await settle();
    answer({ status: 200 });
    await settle();
    expect(toast).toHaveBeenCalledTimes(1);
  });

  it("says nothing about a preload nobody asked for", async () => {
    trigger().onPreload();
    await settle();
    expect(toast).not.toHaveBeenCalled();
  });

  it("says it once when a preload already in flight fails as well", async () => {
    const { onOpen, onPreload } = trigger();
    onPreload();
    onOpen();
    await settle();
    expect(toast).toHaveBeenCalledTimes(1);
  });

  // Last, since the palette stays loaded from here on.
  it("takes its notice back once the palette is there", async () => {
    online = false;
    const { onOpen } = trigger();
    onOpen();
    await settle();
    expect(toast).toHaveBeenCalledTimes(1);
    expect(dismiss).not.toHaveBeenCalled();
    palette.gone = false;
    onOpen();
    await settle();
    expect(dismiss).toHaveBeenCalledTimes(1);
    expect(toast).toHaveBeenCalledTimes(1);
  });
});
