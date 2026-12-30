import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { callComponent } from "@/lib/fake-hooks";
import type { LanguageContextValue } from "@/lib/language-context";

const toast = vi.hoisted(() => vi.fn());
const loaded = new Set<string>(["en"]);
// Chinese is not fetched yet and its file cannot be had: offline, or gone after a deploy.
const loadTranslation = vi.fn((lang: string) => {
  if (lang === "zh") return Promise.reject(new Error("Failed to fetch dynamically imported module"));
  loaded.add(lang);
  return Promise.resolve();
});
const copy = (lang: string) => ({
  contact: { closeNotice: `${lang} close` },
  errorBoundary: { body: `${lang} did not load`, reload: `${lang} reload` },
});
vi.mock("@/lib/translations", () => ({
  isTranslationLoaded: (lang: string) => loaded.has(lang),
  loadTranslation: (lang: string) => loadTranslation(lang),
  translations: { de: copy("de"), en: copy("en"), fr: copy("fr"), zh: copy("zh") },
}));
vi.mock("@/hooks/use-toast", () => ({ toast }));

const { LanguageProvider } = await import("./language-provider");
const { holdReload, resetReloadHold } = await import("@/lib/reload-hold");

const KEY = "preferred-language";
let store = new Map<string, string>();
let online = true;
const reload = vi.fn();
const fetch = vi.fn();
const win = Object.assign(new EventTarget(), {
  clearTimeout,
  location: { href: "https://example.invalid/about", reload },
  setTimeout,
});

beforeEach(() => {
  store = new Map();
  online = true;
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    removeItem: (k: string) => void store.delete(k),
    setItem: (k: string, v: string) => void store.set(k, v),
  });
  vi.stubGlobal("navigator", {
    language: "en-US",
    languages: ["en-US"],
    get onLine() {
      return online;
    },
  });
  vi.stubGlobal("window", win);
  vi.stubGlobal("document", { documentElement: {} });
  vi.stubGlobal("fetch", fetch);
});

let unmount: (() => void)[] = [];
afterEach(() => {
  for (const off of unmount) off();
  unmount = [];
  vi.unstubAllGlobals();
  resetReloadHold();
  loaded.clear();
  loaded.add("en");
  toast.mockClear();
  reload.mockClear();
  fetch.mockReset();
  loadTranslation.mockClear();
});

function mount(): LanguageContextValue {
  const { tree, effects } = callComponent(LanguageProvider, { children: null });
  for (const effect of effects) {
    const off = effect();
    if (off) unmount.push(off);
  }
  return (tree as ReactElement<{ value: LanguageContextValue }>).props.value;
}

const settle = () => new Promise((done) => setTimeout(done, 0));

type Shown = { title: string; closeLabel: string; action: ReactElement<{ altText: string; onClick: () => void; children: string }> };

describe("a language picked while its file cannot load", () => {
  it("says so offline, in the page's language, and keeps the choice", async () => {
    online = false;
    mount().setLanguage("zh");
    await settle();
    expect(toast).toHaveBeenCalledTimes(1);
    const shown = toast.mock.calls[0][0] as Shown;
    expect(shown.title).toBe("en did not load");
    expect(shown.closeLabel).toBe("en close");
    expect(shown.action.props.children).toBe("en reload");
    shown.action.props.onClick();
    expect(reload).toHaveBeenCalledTimes(1);
    expect(store.get(KEY)).toBe("zh");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("says so when the server check fails or answers with a server error, and does not reload", async () => {
    fetch.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    const value = mount();
    value.setLanguage("zh");
    await settle();
    expect(toast).toHaveBeenCalledTimes(1);

    fetch.mockResolvedValueOnce({ status: 503 });
    value.setLanguage("zh");
    await settle();
    expect(toast).toHaveBeenCalledTimes(2);
    expect(loadTranslation.mock.calls.filter(([lang]) => lang === "zh")).toHaveLength(2);
    expect(reload).not.toHaveBeenCalled();
  });

  it("waits with the reload while the contact form holds an unsent message", async () => {
    online = false;
    const letGo = holdReload();
    mount().setLanguage("zh");
    await settle();
    const shown = toast.mock.calls[0][0] as Shown;
    shown.action.props.onClick();
    expect(reload).not.toHaveBeenCalled();
    letGo();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("stays quiet when the same language loaded on a second pick while the first check was out", async () => {
    let answer: (res: { status: number }) => void = () => {};
    fetch.mockReturnValueOnce(new Promise((done) => (answer = done)));
    const value = mount();
    value.setLanguage("zh");
    await settle();
    expect(fetch).toHaveBeenCalledTimes(1);
    // The file comes through on the second try.
    loadTranslation.mockImplementationOnce((lang: string) => {
      loaded.add(lang);
      return Promise.resolve();
    });
    value.setLanguage("zh");
    await settle();
    answer({ status: 503 });
    await settle();
    expect(toast).not.toHaveBeenCalled();
  });

  it("reloads without a word when the server answers", async () => {
    fetch.mockResolvedValueOnce({ status: 200 });
    mount().setLanguage("zh");
    await settle();
    expect(reload).toHaveBeenCalledTimes(1);
    expect(toast).not.toHaveBeenCalled();
  });

  it("says so for the system row too", async () => {
    online = false;
    vi.stubGlobal("navigator", { language: "zh-CN", languages: ["zh-CN"], onLine: false });
    store.set(KEY, "en");
    mount().followBrowserLanguage();
    await settle();
    expect(toast).toHaveBeenCalledTimes(1);
  });

  it("stays quiet for a change from another tab or from the browser's language", async () => {
    online = false;
    mount();
    win.dispatchEvent(Object.assign(new Event("storage"), { key: KEY, newValue: "zh" }));
    vi.stubGlobal("navigator", { language: "zh-CN", languages: ["zh-CN"], onLine: false });
    win.dispatchEvent(new Event("languagechange"));
    await settle();
    expect(loadTranslation.mock.calls.filter(([lang]) => lang === "zh")).toHaveLength(2);
    expect(toast).not.toHaveBeenCalled();
  });

  it("stays quiet when a later pick has taken its place", async () => {
    online = false;
    const value = mount();
    value.setLanguage("zh");
    value.setLanguage("fr");
    await settle();
    expect(toast).not.toHaveBeenCalled();
  });
});
