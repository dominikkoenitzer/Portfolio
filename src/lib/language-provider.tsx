import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  LanguageContext,
  type LanguageContextValue,
} from "@/lib/language-context";
import { type Language, SUPPORTED_LANGUAGE_CODES } from "@/config/languages";
import { reloadWhenFree } from "@/lib/reload-hold";
import { isTranslationLoaded, loadTranslation } from "@/lib/translations";

const STORAGE_KEY = "preferred-language";

/** How long the first page waits for its language before it shows in English. */
const FIRST_LOAD_DEADLINE_MS = 10_000;

const isSupported = (code: string): code is Language =>
  (SUPPORTED_LANGUAGE_CODES as readonly string[]).includes(code);

/** Reduce any raw locale tag ("en-US", "DE", "fr_CH") to a supported language. */
const toSupported = (raw: string | null | undefined): Language | null => {
  if (!raw) {
    return null;
  }
  const tag = raw.toLowerCase();
  if (isSupported(tag)) {
    return tag;
  }
  const primary = tag.split(/[-_]/)[0];
  return isSupported(primary) ? primary : null;
};

/** Walk the browser's ordered preference list and take the first we support. */
const detectFromBrowser = (): { resolved: Language; raw: string | null } => {
  if (typeof navigator === "undefined") {
    return { resolved: "en", raw: null };
  }
  const prefs =
    navigator.languages && navigator.languages.length > 0
      ? navigator.languages
      : [navigator.language];
  const raw = prefs[0] ?? null;
  for (const pref of prefs) {
    const supported = toSupported(pref);
    if (supported) {
      return { resolved: supported, raw };
    }
  }
  return { resolved: "en", raw };
};

const readStored = (): Language | null => {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored && isSupported(stored) ? stored : null;
  } catch {
    return null;
  }
};

type LanguageProviderProps = {
  children: ReactNode;
  defaultLanguage?: Language;
};

export function LanguageProvider({
  children,
  defaultLanguage = "en",
}: LanguageProviderProps) {
  const [detected, setDetected] = useState(detectFromBrowser);

  const [language, setLanguageState] = useState<Language>(
    () => readStored() ?? detected.resolved ?? defaultLanguage,
  );

  // The language asked for last. Two quick picks load in parallel and can
  // resolve in either order; only the latest may take effect, or the page
  // shows one language while the other is stored.
  const latestRequest = useRef<Language>(language);

  // Only English ships in the entry chunk; the other languages are fetched on
  // demand (see lib/translations). Nothing renders under the provider until
  // the initial language's copy is in memory, so `translations[language]` is
  // never read before it exists. English visitors pay nothing; the others
  // wait one small request instead of seeing an English page flip over.
  const [ready, setReady] = useState(() => isTranslationLoaded(language));
  useEffect(() => {
    if (ready) return;
    let cancelled = false;
    let late = false;
    // English ships in the entry chunk, so a page is always possible;
    // without this the whole site stayed blank, cursor included.
    const fallBack = () => {
      if (cancelled) return;
      cancelled = true;
      setLanguageState("en");
      setReady(true);
    };
    // A file that never answers is a failure too, or the page stayed blank for as long as it hung.
    const deadline = window.setTimeout(() => {
      late = !cancelled;
      fallBack();
    }, FIRST_LOAD_DEADLINE_MS);
    loadTranslation(language).then(
      () => {
        window.clearTimeout(deadline);
        if (!cancelled) setReady(true);
        // Past the deadline it still brings the page into the visitor's language, unless they picked another since.
        else if (late && latestRequest.current === language) setLanguageState(language);
      },
      () => {
        window.clearTimeout(deadline);
        fallBack();
      },
    );
    return () => {
      cancelled = true;
      window.clearTimeout(deadline);
    };
  }, [language, ready]);

  // Every path that changes the language goes through here, so the copy is
  // always loaded before the switch is visible.
  const applyLanguage = useCallback((next: Language) => {
    latestRequest.current = next;
    loadTranslation(next).then(
      () => {
        if (latestRequest.current === next) setLanguageState(next);
      },
      () => {
        if (latestRequest.current !== next) return;
        // A tab left open across a deploy asks for a chunk that no longer
        // exists, and every retry fails the same way. The choice is already
        // stored, so a reload picks the new build up in that language; offline,
        // the page stays as it is and a later switch tries again.
        if (!navigator.onLine) return;
        // The browser can say online while the server is out of reach, and a reload then swaps the page for the browser's error page.
        reloadWhenFree(() => {
          fetch(window.location.href, { method: "HEAD", cache: "no-store" }).then(
            (res) => {
              // A newer choice or a message begun while the check was out comes first.
              if (res.status >= 500 || latestRequest.current !== next) return;
              reloadWhenFree(() => window.location.reload());
            },
            () => {},
          );
        });
      },
    );
  }, []);

  const setLanguage = useCallback(
    (next: Language) => {
      applyLanguage(next);
      try {
        localStorage.setItem(STORAGE_KEY, next);
      } catch {
        /* private mode etc., the in-memory choice still applies */
      }
    },
    [applyLanguage],
  );

  const followBrowserLanguage = useCallback(() => {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* private mode etc., the in-memory switch still applies */
    }
    const next = detectFromBrowser();
    setDetected(next);
    applyLanguage(next.resolved);
  }, [applyLanguage]);

  // Mirror the choice across open tabs.
  useEffect(() => {
    const sync = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY) return;
      // Another tab forgot the pick: follow the browser again.
      if (e.newValue === null) {
        applyLanguage(detectFromBrowser().resolved);
      } else if (isSupported(e.newValue)) {
        applyLanguage(e.newValue);
      }
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [applyLanguage]);

  // Track the OS/browser language until the user makes an explicit choice.
  useEffect(() => {
    const onBrowserChange = () => {
      const next = detectFromBrowser();
      setDetected(next);
      if (readStored() === null) {
        applyLanguage(next.resolved);
      }
    };
    window.addEventListener("languagechange", onBrowserChange);
    return () => window.removeEventListener("languagechange", onBrowserChange);
  }, [applyLanguage]);

  // Keep <html lang> accurate for SEO and assistive tech.
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const value = useMemo<LanguageContextValue>(
    () => ({
      language,
      setLanguage,
      followBrowserLanguage,
      detectedLanguage: detected.resolved,
      detectedLanguageCode: detected.raw,
    }),
    [language, setLanguage, followBrowserLanguage, detected],
  );

  return (
    <LanguageContext.Provider value={value}>
      {ready ? children : null}
    </LanguageContext.Provider>
  );
}
