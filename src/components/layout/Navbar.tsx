import { m as motion, useMotionValueEvent, useScroll } from "framer-motion";
import { useLenis } from "lenis/react";
import { Search } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { SearchTrigger } from "@/components/search/SearchTrigger";
import { ToastAction } from "@/components/ui/toast";
import { NAV_LINKS } from "@/constants";
import { useBodyScrollLock } from "@/hooks/use-body-scroll-lock";
import { useOverlayLayer } from "@/hooks/use-overlay-layer";
import { useHaptic } from "@/hooks/use-haptic";
import { useRoutePrefetch } from "@/hooks/use-route-prefetch";
import { toast } from "@/hooks/use-toast";
import { allowsPrefetch, readConnection } from "@/lib/route-prefetch";
import { isActivePath } from "@/lib/active-path";
import { reloadWhenFree } from "@/lib/reload-hold";
import { serverAnswers } from "@/lib/server-answers";
import { useLanguage } from "@/lib/language-context";
import { DUR, EASE_OUT, SPRING_SOFT, stagger } from "@/lib/motion";
import { useMotionLayoutReady } from "@/lib/motion-ready";
import { prefersReducedMotion } from "@/lib/prefers-reduced-motion";
import { isSameLocation } from "@/lib/same-location";
import { translations } from "@/lib/translations";
import { cn } from "@/lib/utils";
import { LanguageToggle } from "./LanguageToggle";
import { ThemeToggle } from "./ThemeToggle";
import { NavbarMobileMenu } from "./NavbarMobileMenu";

/**
 * The palette reaches the whole project catalogue, the timeline and the FAQ
 * copy, so it is loaded on demand. The specifiers are written once and reused
 * as the preload, so hovering the button and clicking it ask for one chunk.
 */
const loadSearchDialog = () => import("@/components/search/SearchDialog");
const loadSearchIndex = () => import("@/components/search/search-index");

/**
 * The palette is held in state rather than behind `React.lazy`, which is the
 * one place this file departs from the pattern the rest of the app uses.
 * `lazy` needs a Suspense boundary, and React throttles the reveal of content
 * that replaces a fallback by ~300ms: with the chunk already in memory the
 * panel still took 330ms to appear, all of it that throttle. Loaded into state
 * by the preload below, the component is simply there when the visitor asks
 * for it and the panel mounts on the next frame. The props type is read back
 * off the import, so it cannot drift from the component's own.
 */
type SearchDialogComponent = Awaited<
  ReturnType<typeof loadSearchDialog>
>["default"];

/**
 * What stands in for the palette while its chunk is still in flight: the same
 * wash and the same card, with the field's own geometry, so a slow network
 * shows an empty search rather than nothing at all. Everything below the input
 * row belongs to the real panel, which replaces this the moment it resolves.
 * With the preloads on hover, focus and the modifier key, this is rarely seen.
 */
function SearchShell({
  hint,
  label,
  onClose,
}: {
  hint: string;
  label: string;
  onClose: () => void;
}) {
  return (
    // Announced rather than hidden: it covers the page with an opaque wash, so
    // an assistive technology that was told nothing would leave its user on a
    // trigger they can no longer see. Escape still closes it, and so does a
    // tap beside the card, as on the real panel: a phone has no Escape key.
    // `pointer-events-auto` because it renders inside the header, which lets
    // clicks through, and a wash that let taps through to the page under it
    // was worse than none.
    <div
      aria-busy="true"
      aria-label={label}
      aria-modal="true"
      className="pointer-events-auto fixed inset-0 z-80"
      role="dialog"
    >
      <div className="absolute inset-0 bg-background/95" onClick={onClose} />
      <div className="pointer-events-none absolute inset-0 flex justify-center sm:px-4 sm:pt-28">
        <div className="pointer-events-auto flex h-14 w-full max-w-xl items-center gap-3 overflow-hidden rounded-b-2xl border-border/60 border-b bg-card px-4 shadow-xs sm:rounded-2xl sm:border">
          <Search className="size-[18px] shrink-0 text-muted-foreground" />
          <span className="truncate text-base text-muted-foreground">
            {hint}
          </span>
        </div>
      </div>
    </div>
  );
}

/** Offset at which the bar takes its condensed island state. */
const CONDENSE_AT = 50;
/** The bar may only hide past this offset; nearer the top it always shows. */
const HIDE_BELOW = 80;
/** Movement smaller than this is jitter, not a direction change. */
const DIRECTION_THRESHOLD = 8;

const NAV_KEY_BY_PATH: Record<string, keyof typeof translations.en.nav> = {
  "/": "home",
  "/about": "about",
  "/experience": "experience",
  "/skills": "skills",
  "/projects": "projects",
  "/services": "services",
  "/contact": "contact",
  "/donate": "donate",
};

/** The row's cascade, and the entrance of one item inside it. */
const NAV_ROW = stagger(0.1, 0.05);
const NAV_ITEM = {
  hidden: { opacity: 0, y: -8 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: DUR.base, ease: EASE_OUT },
  },
} as const;

/**
 * The cream surface a cluster takes once the row sits over content, so the
 * labels stay legible. It fills its parent, which is sized by the cluster's
 * own padding, so the pill hugs what it stands behind instead of stretching
 * across the page. The blur class only flips while the layer is transparent,
 * so it is never caught mid-fade. 90% cream is opaque enough that the labels
 * measure 10:1 over the content the pill covers (worst of /projects,
 * /services, /about and /donate at 1440); unscrolled, straight over the
 * aurora, they measure 6.1:1.
 */
function Island({ show }: { show: boolean }) {
  return (
    <motion.div
      animate={{ opacity: show ? 1 : 0 }}
      aria-hidden
      /* `left` is written on its own rather than through `inset-0` plus an
         override: two utilities that set the same property leave the winner to
         Tailwind's own ordering, which is not something to bet a layout on.
         It is `left-0` for both surfaces: the pill's air is the row's own
         padding, 16px on each side, so the two islands are the same shape.
         The controls pill used to take `left-2`, which ate 8px of that air on
         the left only and left the circles sitting off-centre in their own
         surface: 8px before them, 16px after. */
      className={cn(
        "pointer-events-none absolute top-0 right-0 bottom-0 left-0 rounded-full border border-border/60 bg-background/90 shadow-xs",
        show && "backdrop-blur-xl",
      )}
      initial={false}
      transition={{ duration: DUR.fast, ease: EASE_OUT }}
    />
  );
}

export function Navbar() {
  const [isScrolled, setIsScrolled] = useState(false);
  const [scrollingDown, setScrollingDown] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  // A keyboard user tabbing into the bar while it is slid away would otherwise
  // be moving focus through links drawn above the viewport.
  const [keyboardFocusWithin, setKeyboardFocusWithin] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  // Counts openings, and stays 0 until the first one: it mounts the dialog and
  // then re-keys it, so every opening starts on an empty query and a fresh
  // highlight without the panel writing its own state from an effect.
  const [searchSession, setSearchSession] = useState(0);
  const [SearchDialog, setSearchDialog] = useState<SearchDialogComponent | null>(
    null,
  );
  const [reduceMotion] = useState(prefersReducedMotion);
  const layoutReady = useMotionLayoutReady();
  // Reaching for a nav link is enough intent to fetch the page behind it, so
  // the click has nothing left to download. `onFocus` and `onMouseEnter` are
  // already taken by the hover pill, hence the separate pointer handler.
  const { warm } = useRoutePrefetch();
  // Which link the pointer/keyboard is on, and whether it is still there. The
  // `on` flag exists so the travelling pill can fade out where it stands: a
  // shared-layout element only glides while a single instance stays mounted, so
  // unmounting it on mouse-out would make it vanish instead.
  const [hover, setHover] = useState<{ index: number; on: boolean } | null>(
    null,
  );
  const searchReturnFocus = useRef<HTMLElement | null>(null);
  // Whether the visitor is waiting on the palette, read when its chunk fails to load.
  const searchWanted = useRef(false);
  // Counts the presses, so a slow check never speaks for an older one.
  const searchAttempt = useRef(0);
  const searchNotice = useRef<ReturnType<typeof toast> | null>(null);
  const location = useLocation();
  // Smooth-scroll driver, shared with the back-to-top control: a nav entry for
  // the page you are already on scrolls to the top rather than doing nothing.
  const lenis = useLenis();
  const { language } = useLanguage();
  const t = translations[language];
  const haptic = useHaptic();
  const navLinks = NAV_LINKS.map((link) => ({
    ...link,
    name: t.nav[NAV_KEY_BY_PATH[link.targetId]] ?? link.name,
  }));

  // Lenis drives the real window scroll, so the window-level scrollY that
  // useScroll reads stays authoritative with or without smooth scrolling.
  const { scrollY } = useScroll();
  // null until the first event: a reload halfway down the page must not read as
  // one giant downward jump and swallow the bar before the user touches it.
  const lastScrollY = useRef<number | null>(null);

  useMotionValueEvent(scrollY, "change", (y) => {
    // A scroll lock (drawer, palette, dialogs) fixes the body, which reports a scrollY of
    // 0 and would flip both states. Ignoring it also keeps the last real offset,
    // so the restore on close reads as no movement at all.
    if (mobileMenuOpen || document.body.style.position === "fixed") {
      return;
    }

    setIsScrolled(y > CONDENSE_AT);

    const previous = lastScrollY.current;
    if (previous === null || y <= HIDE_BELOW) {
      lastScrollY.current = y;
      setScrollingDown(false);
      return;
    }

    const delta = y - previous;
    if (Math.abs(delta) < DIRECTION_THRESHOLD) {
      return;
    }
    lastScrollY.current = y;
    setScrollingDown(delta > 0);
  });

  // Off-screen while scrolling down past the hero, back the moment the user
  // scrolls up. Never hidden while the drawer is open: the same button that
  // closes it lives in this row, so hiding the bar would trap the user. Nor
  // while keyboard focus is inside it, so the focused control is on screen.
  const navHidden =
    scrollingDown && !mobileMenuOpen && !reduceMotion && !keyboardFocusWithin;
  // Shared-layout gliding is movement across the screen, which is exactly what
  // reduced motion asks us not to do; without a layoutId each indicator simply
  // appears on the link it belongs to.
  const glide = reduceMotion ? undefined : SPRING_SOFT;

  /*
   * Closing on the route itself rather than on each link's onClick: the links
   * did close the drawer themselves, but the browser's own back button does not
   * go through them, so going back left the drawer open and scroll-locked over
   * a page that had already changed underneath it. Adjusted during render
   * rather than in an effect, which is what React asks for when state has to
   * follow a prop: an effect here costs a second render pass every navigation.
   * The palette follows for the same reason: the back button left it open and
   * scroll-locked over the page it had been opened on.
   */
  const [lastPath, setLastPath] = useState(location.pathname);
  if (lastPath !== location.pathname) {
    setLastPath(location.pathname);
    if (mobileMenuOpen) setMobileMenuOpen(false);
    if (searchOpen) setSearchOpen(false);
  }

  const closeMobileMenu = useCallback(() => {
    haptic("light");
    setMobileMenuOpen(false);
  }, [haptic]);

  const openMobileMenu = useCallback(() => {
    haptic("medium");
    setMobileMenuOpen(true);
  }, [haptic]);

  /**
   * Everything the first open would otherwise pay for: the chunk, and the
   * index itself. Building it is not free the first time, because it is the
   * call that pulls in the project catalogue and warms the platform's date and
   * unicode tables, which measured ~320ms of the first open on its own. After
   * this the index module has it cached and opening is one frame.
   */
  const preloadSearch = useCallback(() => {
    let answer: Promise<boolean> | undefined;
    loadSearchDialog()
      .catch(async (error: unknown) => {
        // Once the server is back a second try is enough, also where the browser keeps the failed file.
        if (!searchWanted.current) throw error;
        answer = serverAnswers();
        if (!(await answer)) throw error;
        return loadSearchDialog();
      })
      // The updater form, because the value is itself a function.
      .then((module) => {
        setSearchDialog(() => module.default);
        searchAttempt.current += 1;
        searchNotice.current?.dismiss();
        searchNotice.current = null;
      })
      // Offline, or a tab left open across a deploy: the panel is not coming,
      // so the stand-in must not wait for it with the page locked behind it.
      .catch(() => {
        setSearchOpen(false);
        // A preload nobody asked for fails quietly; a visitor who opened the palette is told.
        if (!searchWanted.current) return;
        searchWanted.current = false;
        const attempt = searchAttempt.current;
        const tell = (reachable: boolean) => {
          // A newer press answers for itself.
          if (searchAttempt.current !== attempt) return;
          searchNotice.current = toast({
            // A reload only helps while the server answers; offline it would lose the page.
            action: reachable ? (
              <ToastAction
                altText={t.errorBoundary.reload}
                onClick={() =>
                  reloadWhenFree(() => {
                    void serverAnswers().then((still) => {
                      if (still) reloadWhenFree(() => window.location.reload());
                      else tell(false);
                    });
                  })
                }
              >
                {t.errorBoundary.reload}
              </ToastAction>
            ) : undefined,
            closeLabel: t.contact.closeNotice,
            title: reachable ? t.search.loadFailedReload : t.search.loadFailed,
            variant: "destructive",
          });
        };
        void (answer ?? serverAnswers()).then(tell);
      });
    loadSearchIndex()
      .then((module) => module.buildSearchIndex(language, t))
      .catch(() => {});
  }, [language, t]);

  const openSearch = useCallback(() => {
    haptic("medium");
    searchWanted.current = true;
    searchAttempt.current += 1;
    // A cold open (before hover, focus, the modifier key or the idle window
    // have armed it) starts the load here and shows the shell until it lands.
    preloadSearch();
    // Captured here, not in the dialog: the drawer hands focus back to the
    // hamburger as it closes, and that runs first, so the dialog would see the
    // wrong element as the control to return focus to.
    searchReturnFocus.current = document.activeElement as HTMLElement | null;
    // The drawer covers the header and locks the page; two overlays at once
    // would fight over both. The lock below stays on throughout, because it
    // reads one flag for both.
    setMobileMenuOpen(false);
    setSearchSession((session) => session + 1);
    setSearchOpen(true);
  }, [haptic, preloadSearch]);

  const closeSearch = useCallback(() => {
    setSearchOpen(false);
  }, []);

  useEffect(() => {
    searchWanted.current = searchOpen;
  }, [searchOpen]);

  useBodyScrollLock(mobileMenuOpen || searchOpen);
  // The drawer and the palette are never open together (opening the palette
  // closes the drawer), so they share one layer.
  const isTopLayer = useOverlayLayer(mobileMenuOpen || searchOpen);

  // Arm the palette after load so the first open is rarely the slow one; hover and focus preload it too.
  useEffect(() => {
    // Not on a connection the visitor pays for by the byte. Arming the palette
    // pulls the search index, and the index pulls the whole project catalogue
    // in four languages: 85 kB gzipped, spent on spec, on a page that may never
    // render a project. The route prefetcher already refuses to spend on
    // Save-Data and 2G, and this is the same kind of spend, so it answers to
    // the same policy. Hover, focus and opening the palette still preload
    // unconditionally: those are the visitor asking.
    if (!allowsPrefetch(readConnection())) return;

    // Counted from load, not mount: an earlier idle parsed the catalogue before the hero's largest paint.
    let timer = 0;
    let id = 0;
    const arm = () => {
      timer = window.setTimeout(() => {
        const idle = window.requestIdleCallback;
        if (idle) id = idle(preloadSearch, { timeout: 2000 });
        else preloadSearch();
      }, 2000);
    };
    if (document.readyState === "complete") arm();
    else window.addEventListener("load", arm, { once: true });
    return () => {
      window.removeEventListener("load", arm);
      window.clearTimeout(timer);
      if (id) window.cancelIdleCallback?.(id);
    };
  }, [preloadSearch]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing || e.keyCode === 229) return;
      // Only when this is the overlay in front: the lightbox and the CV dialog
      // bind their own handler, and every one of them used to fire at once.
      if (e.key === "Escape" && !isTopLayer(e)) return;
      if (e.key === "Escape" && mobileMenuOpen) {
        closeMobileMenu();
      }
      // Escape is handled inside the panel as well, for the case where focus
      // has been moved out of it; both paths just close.
      if (e.key === "Escape" && searchOpen) {
        closeSearch();
      }
    };

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [mobileMenuOpen, closeMobileMenu, searchOpen, closeSearch, isTopLayer]);

  /*
   * The drawer is hidden by a media query (`lg:hidden`), but the scroll lock
   * follows React state, so crossing that breakpoint while it is open took the
   * panel, its backdrop AND the hamburger off the screen and left the page
   * locked with nothing visible to unlock it. A tablet rotating from portrait
   * to landscape is the real case: the only way out was a physical Escape key,
   * which a tablet does not have. The breakpoint is the one `lg:` compiles to.
   */
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1024px)");
    const onChange = (event: MediaQueryListEvent) => {
      if (event.matches) setMobileMenuOpen(false);
    };
    desktop.addEventListener("change", onChange);
    return () => desktop.removeEventListener("change", onChange);
  }, []);

  return (
    <motion.header
      animate={{ y: navHidden ? "-100%" : "0%" }}
      /* `pointer-events-none`, re-enabled on the two clusters below: the bar
         spans the whole width but is now mostly empty, and a centred row that
         swallowed clicks in both of its flanks would be worse than the
         right-aligned one that swallowed them in one. */
      className="pointer-events-none fixed top-0 right-0 left-0 z-50"
      data-no-callout
      initial={{ y: reduceMotion ? "0%" : "-100%" }}
      /* Only the header's own DOM counts: the drawer and the palette are
         portaled out of it but their focus events still bubble here through
         React. `:focus-visible` keeps a mouse click on a control from pinning
         the bar in place for the rest of the scroll. */
      onBlur={(event) => {
        const next = event.relatedTarget as Element | null;
        // The language popover is portaled out of the header too, but it is
        // the header's own menu: focus moving into it must keep the bar, or the
        // bar slides away and drags the open popover off screen with it.
        const intoHeaderPopover = Boolean(next?.closest?.("[data-radix-popper-content-wrapper]"));
        if (!event.currentTarget.contains(next) && !intoHeaderPopover) {
          setKeyboardFocusWithin(false);
        }
      }}
      onFocus={(event) => {
        if (
          event.currentTarget.contains(event.target) &&
          event.target.matches(":focus-visible")
        ) {
          setKeyboardFocusWithin(true);
        }
      }}
      style={{ paddingTop: "var(--safe-top, 0px)" }}
      transition={SPRING_SOFT}
    >
      {/* The page's own gutter ladder and column cap, so the row is measured
          against the same box as the hero and the footer. Because the box is
          `mx-auto`, its centre is the viewport's centre: anything centred
          inside it lands on the page axis at every width. */}
      <div className="mx-auto max-w-7xl px-6 pt-2.5 pb-2 sm:px-8 md:px-12 lg:px-16">
        {/* The row itself: one centred group in flow, one cluster out of it. */}
        <div className="relative flex h-16 items-center justify-center md:h-18">
          {/* No mark or wordmark: Home is the first entry of the nav list, so
              the whole row is one set of links and nothing else. That is what
              lets it be centred honestly: the group holds only the eight
              links, so its geometric centre is also its optical centre.
              Below xl it sits 12px left of centre: at 1024 the French and
              German rows are wide enough that the scrolled pill would
              otherwise touch the controls on the right. */}
          <nav
            aria-label={t.nav.navigation}
            className="-translate-x-3 pointer-events-auto relative hidden w-fit shrink-0 lg:block xl:translate-x-0"
          >
            <Island show={isScrolled} />

            <motion.ul
              animate="show"
              /* `relative` so the row paints above the island, which is a
                 positioned sibling earlier in the tree. The px-4 is the
                 pill's air: it sits on this element, not on the surface, so
                 the surface can only ever be the row plus 16px each side. */
              className="relative flex h-16 items-center gap-0 px-3 md:h-18 xl:gap-0.5 xl:px-4"
              initial={reduceMotion ? "show" : "hidden"}
              onMouseLeave={() =>
                setHover((h) => (h ? { ...h, on: false } : null))
              }
              variants={NAV_ROW}
            >
              {navLinks.map((link, index) => {
                const isActive = isActivePath(location.pathname, link.targetId);
                return (
                  <motion.li key={link.targetId} variants={NAV_ITEM}>
                    <Link
                      aria-current={isActive ? "page" : undefined}
                      className={cn(
                        // Ink, not the muted slate: at the top of the page
                        // the row sits on the strongest part of the aurora,
                        // where slate lands at 3.1:1 and ink at about 9:1.
                        // The current page is marked by the violet underline
                        // below and by `aria-current`, so the label itself
                        // does not have to carry a second, weaker signal.
                        // Tighter below xl (with no gap between entries): the
                        // French row is the widest, and at 1024 it has to fit
                        // beside three controls (search, theme, language)
                        // with the scrolled pill clear of them too. Measure
                        // again after any font or label change; Geist is
                        // wider than the face this was first tuned for.
                        "group relative flex min-h-11 items-center whitespace-nowrap rounded-full px-1.5 font-medium text-sm transition-colors duration-200 ease-out xl:px-3",
                        isActive
                          ? "font-semibold text-foreground"
                          : "text-foreground/90 hover:text-foreground",
                      )}
                      onBlur={() =>
                        setHover((h) => (h ? { ...h, on: false } : null))
                      }
                      onFocus={() => {
                        warm(link.targetId);
                        setHover({ index, on: true });
                      }}
                      onMouseEnter={() => setHover({ index, on: true })}
                      onPointerEnter={() => warm(link.targetId)}
                      /* Clicking the entry for the page you are already on used
                         to do nothing at all: the router has nowhere to go, so
                         a visitor halfway down /projects pressed "Projects" and
                         the page sat still. Take them to the top, the way the
                         back-to-top control does, Lenis included so the smooth
                         scroll and Lenis's own target stay in sync. From a
                         filtered list the link does navigate, and the scroll
                         restoration lands it: a glide begun here would be saved
                         as the place Back returns to. */
                      onClick={() => {
                        if (!isSameLocation(location, link.targetId)) return;
                        if (lenis) {
                          lenis.scrollTo(0);
                        } else {
                          window.scrollTo({
                            top: 0,
                            left: 0,
                            behavior: reduceMotion ? "auto" : "smooth",
                          });
                        }
                      }}
                      to={link.targetId}
                    >
                      {/* One pill for the whole row: framer projects it from
                          the link the pointer left to the one it arrived at,
                          so the highlight travels instead of blinking. */}
                      {hover !== null && hover.index === index && (
                        <motion.span
                          animate={{ opacity: hover.on ? 1 : 0 }}
                          aria-hidden
                          className="absolute inset-0 rounded-full bg-primary/[0.07]"
                          initial={{ opacity: 0 }}
                          layoutId={
                            reduceMotion ? undefined : "navbar-hover-pill"
                          }
                          transition={
                            reduceMotion
                              ? { duration: DUR.fast, ease: EASE_OUT }
                              : SPRING_SOFT
                          }
                        />
                      )}
                      {/* The current page: a second shared element, so the
                          underline slides across the row on navigation while
                          the hover pill runs its own errand. A shape rather
                          than a colour alone, and `aria-current` above says
                          the same thing without one. */}
                      {isActive && (
                        <motion.span
                          aria-hidden
                          className="absolute inset-x-3 bottom-[0.3rem] h-[2px] rounded-full bg-primary"
                          key={String(layoutReady)}
                          layoutId={
                            reduceMotion ? undefined : "navbar-active-pill"
                          }
                          transition={glide}
                        />
                      )}
                      <span className="relative">{link.name}</span>
                    </Link>
                  </motion.li>
                );
              })}
            </motion.ul>
          </nav>

          {/* The utilities park at the gutter, out of flow, so they cannot
              pull the links off the axis: inside the centred group the
              language button alone shifted every label 28px to the left. Out
              of flow also means the nav's centring is language- and
              breakpoint-independent, which is the whole point.
              `-right-4` cancels this cluster's own 16px of pill air, so the
              control that is actually visible at the top of the page lines up
              with the page column rather than sitting 16px inside it; the
              surface overhangs into the gutter, which is where the old
              right-aligned bar put it too. */}
          <div className="-right-4 pointer-events-auto absolute inset-y-0 flex items-center">
            <div className="relative flex h-16 items-center md:h-18">
              <Island show={isScrolled} />
              <div className="relative flex items-center gap-1.5 px-4">
                {/* Two forms of one control: the input-shaped bar where the row
                    has room for it, the 44px circle where it does not. At 1024
                    the French link row leaves 11px between its last label and
                    this cluster, so a 160px bar cannot live there. */}
                <SearchTrigger
                  onOpen={openSearch}
                  onPreload={preloadSearch}
                />
                <ThemeToggle />
                <LanguageToggle />
                <button
                  aria-expanded={mobileMenuOpen}
                  aria-label={mobileMenuOpen ? t.nav.closeMenu : t.nav.openMenu}
                  className="group relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-primary/15 bg-primary/6 transition-colors duration-200 ease-out hover:bg-primary/12 lg:hidden"
                  data-menu-trigger
                  onClick={mobileMenuOpen ? closeMobileMenu : openMobileMenu}
                >
                  {/* Three bars that fold into a cross. */}
                  <span className="relative flex h-5 w-5 items-center justify-center">
                    <motion.span
                      animate={{
                        rotate: mobileMenuOpen ? 45 : 0,
                        y: mobileMenuOpen ? 0 : -6,
                      }}
                      className="absolute h-0.5 w-[18px] origin-center rounded-full bg-primary"
                      transition={{ duration: DUR.fast, ease: EASE_OUT }}
                    />
                    <motion.span
                      animate={{
                        opacity: mobileMenuOpen ? 0 : 1,
                        scaleX: mobileMenuOpen ? 0 : 1,
                      }}
                      className="absolute h-0.5 w-[18px] origin-center rounded-full bg-primary"
                      transition={{ duration: DUR.fast, ease: EASE_OUT }}
                    />
                    <motion.span
                      animate={{
                        rotate: mobileMenuOpen ? -45 : 0,
                        y: mobileMenuOpen ? 0 : 6,
                      }}
                      className="absolute h-0.5 w-[18px] origin-center rounded-full bg-primary"
                      transition={{ duration: DUR.fast, ease: EASE_OUT }}
                    />
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
      <NavbarMobileMenu
        activePath={location.pathname}
        nav={t.nav}
        navLinks={navLinks}
        onClose={closeMobileMenu}
        onOpenSearch={openSearch}
        onPreloadSearch={preloadSearch}
        open={mobileMenuOpen}
      />

      {/* Mounted from the first opening onwards, so the panel can animate out;
          the key makes each opening a fresh panel with an empty query. */}
      {SearchDialog && searchSession > 0 ? (
        <SearchDialog
          key={searchSession}
          onClose={closeSearch}
          open={searchOpen}
          returnFocusTo={searchReturnFocus}
        />
      ) : null}
      {/* The one frame (or the one slow network) where the palette has been
          asked for and its chunk has not landed. Escape still closes it. */}
      {searchOpen && !SearchDialog ? (
        <SearchShell
          hint={t.search.placeholder}
          label={t.search.label}
          onClose={closeSearch}
        />
      ) : null}
    </motion.header>
  );
}
