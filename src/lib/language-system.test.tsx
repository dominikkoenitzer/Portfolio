import type { ReactElement, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { callComponent, findElement } from "@/lib/fake-hooks";
import type { LanguageContextValue } from "@/lib/language-context";

const loadTranslation = vi.fn((_lang: string) => Promise.resolve());
const toggles = { language: "Language", useSystem: "Use system language" };
vi.mock("@/lib/translations", () => ({
  isTranslationLoaded: () => true,
  loadTranslation: (lang: string) => loadTranslation(lang),
  translations: { de: { toggles }, en: { toggles }, fr: { toggles }, zh: { toggles } },
}));
vi.mock("@/components/ui/popover", () => ({
  Popover: ({ children }: { children: ReactNode }) => <>{children}</>,
  PopoverContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  PopoverTrigger: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
let shown: LanguageContextValue | undefined;
vi.mock("@/lib/language-context", async (actual) => ({
  ...(await actual<object>()),
  useLanguage: () => shown,
}));

const { LanguageProvider } = await import("./language-provider");
const { LanguageToggle } = await import("@/components/layout/LanguageToggle");

const KEY = "preferred-language";
let browser: string[] = [];
let store = new Map<string, string>();
const win = Object.assign(new EventTarget(), {
  clearTimeout,
  location: { href: "https://example.invalid/about" },
  setTimeout,
});

beforeEach(() => {
  store = new Map();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    removeItem: (k: string) => void store.delete(k),
    setItem: (k: string, v: string) => void store.set(k, v),
  });
  vi.stubGlobal("navigator", {
    get language() {
      return browser[0];
    },
    get languages() {
      return browser;
    },
    onLine: true,
  });
  vi.stubGlobal("window", win);
  vi.stubGlobal("document", { documentElement: {} });
});

let unmount: (() => void)[] = [];
afterEach(() => {
  for (const off of unmount) off();
  unmount = [];
  vi.unstubAllGlobals();
  loadTranslation.mockClear();
});

/** Mounts the provider with its effects running, and returns what it offers. */
function mount(): LanguageContextValue {
  const { tree, effects } = callComponent(LanguageProvider, { children: null });
  for (const effect of effects) {
    const off = effect();
    if (off) unmount.push(off);
  }
  return (tree as ReactElement<{ value: LanguageContextValue }>).props.value;
}

/** Clicks the row of the open language sheet that the test picks. */
function choose(value: LanguageContextValue, pick: (props: Record<string, unknown>) => boolean) {
  shown = value;
  const { tree } = callComponent(LanguageToggle, {});
  const row = findElement(tree, (el) => el.type === "button" && pick(el.props));
  (row?.props.onClick as () => void)();
}
const systemRow = (props: Record<string, unknown>) => !("aria-pressed" in props);

describe("use system language", () => {
  it("follows a later browser change, and a reload, instead of staying on the language of the moment", async () => {
    browser = ["de-CH"];
    store.set(KEY, "fr");
    const value = mount();
    expect(value.language).toBe("fr");
    choose(value, systemRow);
    await Promise.resolve();
    expect(loadTranslation).toHaveBeenLastCalledWith("de");

    browser = ["en-US"];
    win.dispatchEvent(new Event("languagechange"));
    expect(loadTranslation).toHaveBeenLastCalledWith("en");
    expect(store.has(KEY)).toBe(false);
    expect(mount().language).toBe("en");
  });

  it("makes another open tab follow the browser too", () => {
    browser = ["de-CH"];
    store.set(KEY, "fr");
    mount();
    store.delete(KEY);
    win.dispatchEvent(Object.assign(new Event("storage"), { key: KEY, newValue: null }));
    expect(loadTranslation).toHaveBeenLastCalledWith("de");
  });

  it("keeps a language picked by name when the browser changes", () => {
    browser = ["de-CH"];
    const value = mount();
    choose(value, (props) => props["aria-pressed"] === false && (props.children as unknown[]).length > 0 && JSON.stringify(props.children).includes('"fr"'));
    expect(store.get(KEY)).toBe("fr");
    loadTranslation.mockClear();
    browser = ["en-US"];
    win.dispatchEvent(new Event("languagechange"));
    expect(loadTranslation).not.toHaveBeenCalled();
    expect(mount().language).toBe("fr");
  });
});
