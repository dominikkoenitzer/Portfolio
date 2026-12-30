import { afterEach, describe, expect, it, vi } from "vitest";

import { callComponent } from "@/lib/fake-hooks";

vi.mock("react-dom", async (actual) => ({ ...(await actual<object>()), createPortal: (node: unknown) => node }));
vi.mock("react-router-dom", () => ({ Link: () => null }));
vi.mock("@/components/layout/LanguageToggle", () => ({ LanguageToggle: () => null }));
vi.mock("@/components/search/SearchTrigger", () => ({ SearchTrigger: () => null }));
vi.mock("@/hooks/use-route-prefetch", () => ({ useRoutePrefetch: () => ({ warmOnIntent: () => ({}) }) }));

const { NavbarMobileMenu } = await import("./NavbarMobileMenu");

afterEach(() => vi.unstubAllGlobals());

type Fake = { name: string; shown: boolean; isConnected: boolean; focus: () => void; getBoundingClientRect: () => { width: number } };

// The header's search button and menu button; a hidden one takes no focus, as in a browser.
function page() {
  const body = { name: "body" };
  const doc = {
    activeElement: body as unknown,
    body,
    documentElement: { dataset: {} as Record<string, string> },
    querySelectorAll: (selector: string) =>
      [search, menu].filter((el) => selector.includes(el.name === "menu" ? "data-menu-trigger" : "data-search-trigger")),
  };
  const control = (name: string): Fake => {
    const el: Fake = {
      name,
      shown: true,
      isConnected: true,
      focus: () => {
        if (el.shown) doc.activeElement = el;
      },
      getBoundingClientRect: () => ({ width: el.shown ? 44 : 0 }),
    };
    return el;
  };
  const search = control("search");
  const menu = control("menu");
  vi.stubGlobal("document", doc);
  vi.stubGlobal("window", { clearTimeout: () => {}, setTimeout: () => 1 });
  return { body, doc, menu, search };
}

// Opens the drawer from the menu button, then closes it after `between` has run.
function openAndClose(between: (p: ReturnType<typeof page>) => void, clicked = false) {
  const p = page();
  // WebKit leaves a clicked button unfocused.
  if (!clicked) p.menu.focus();
  const { effects } = callComponent(NavbarMobileMenu, {
    activePath: "/",
    nav: new Proxy({}, { get: (_, key) => String(key) }),
    navLinks: [],
    onClose: () => {},
    onOpenSearch: () => {},
    onPreloadSearch: () => {},
    open: true,
  } as never);
  const cleanups = effects.map((effect) => effect());
  p.doc.activeElement = p.body;
  between(p);
  for (const cleanup of cleanups) if (typeof cleanup === "function") cleanup();
  return (p.doc.activeElement as { name: string }).name;
}

describe("NavbarMobileMenu focus on close", () => {
  it("hands focus back to the menu button on a narrow window", () => {
    expect(openAndClose(() => {})).toBe("menu");
  });

  it("does not drop focus on the page when the window grows past the menu button", () => {
    expect(
      openAndClose((p) => {
        p.menu.shown = false;
      }),
    ).toBe("search");
  });

  it("falls back the same way after a click in WebKit", () => {
    expect(openAndClose(() => {}, true)).toBe("menu");
    expect(
      openAndClose((p) => {
        p.menu.shown = false;
      }, true),
    ).toBe("search");
  });
});
