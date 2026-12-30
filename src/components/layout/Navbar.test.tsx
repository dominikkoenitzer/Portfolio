import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { callComponent, findElement } from "@/lib/fake-hooks";

const toast = vi.hoisted(() => vi.fn());
const reload = vi.hoisted(() => vi.fn());

// The palette's chunk fails the way it does offline, or in a tab left open across a deploy.
vi.mock("@/components/search/SearchDialog", () => {
  throw new Error("Failed to fetch dynamically imported module");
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
  errorBoundary: { body: "Seite nicht geladen.", reload: "Neu laden" },
  nav: { closeMenu: "Menü schließen", home: "Start", navigation: "Navigation", openMenu: "Menü öffnen" },
  search: { label: "Suche", open: "Suche öffnen", placeholder: "Suchen" },
};
vi.mock("@/lib/translations", () => ({ translations: { de, en: de } }));

const { Navbar } = await import("./Navbar");
const { holdReload, resetReloadHold } = await import("@/lib/reload-hold");
const { SearchTrigger } = await import("@/components/search/SearchTrigger");

beforeEach(() => {
  vi.stubGlobal("document", { activeElement: null, body: { style: {} } });
  vi.stubGlobal("window", { location: { reload } });
});
afterEach(() => {
  vi.unstubAllGlobals();
  resetReloadHold();
  toast.mockClear();
  reload.mockClear();
});

/** The header's search button, as the bar renders it. */
function trigger() {
  const { tree } = callComponent(Navbar, {});
  const button = findElement(tree, (el) => el.type === SearchTrigger);
  return button!.props as { onOpen: () => void; onPreload: () => void };
}

const settle = () => new Promise((done) => setTimeout(done, 0));

describe("a search palette that cannot load", () => {
  it("tells the visitor who opened it, in the page's language, and offers a reload", async () => {
    trigger().onOpen();
    await settle();
    expect(toast).toHaveBeenCalledTimes(1);
    const shown = toast.mock.calls[0][0] as { title: string; closeLabel: string; action: ReactElement<{ altText: string; onClick: () => void; children: string }> };
    expect(shown.title).toBe("Seite nicht geladen.");
    expect(shown.closeLabel).toBe("Hinweis schließen");
    expect(shown.action.props.children).toBe("Neu laden");
    expect(shown.action.props.altText).toBe("Neu laden");
    shown.action.props.onClick();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("waits with the reload while the contact form holds an unsent message", async () => {
    const letGo = holdReload();
    trigger().onOpen();
    await settle();
    const shown = toast.mock.calls[0][0] as { action: ReactElement<{ onClick: () => void }> };
    shown.action.props.onClick();
    expect(reload).not.toHaveBeenCalled();
    letGo();
    expect(reload).toHaveBeenCalledTimes(1);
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
});
