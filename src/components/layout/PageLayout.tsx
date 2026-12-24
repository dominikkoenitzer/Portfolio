import { lazy, type ReactNode, Suspense, useEffect, useState } from "react";
import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { ScrollToTopFab } from "@/components/layout/ScrollToTopFab";
import { SkipLink } from "@/components/layout/SkipLink";
import { CustomCursor } from "@/components/ui/CustomCursor";
import { useViewportHeight } from "@/hooks/use-viewport-height";
import { LanguageProvider } from "@/lib/language-provider";
import { canDrawWebGL2 } from "@/lib/webgl";

// Pulls in the ~70KB ogl lib, so it stays lazy and off the critical path.
const AuroraBackground = lazy(
  () => import("@/components/backgrounds/AuroraBackground"),
);

interface PageLayoutProps {
  children: ReactNode;
}

export function PageLayout({ children }: PageLayoutProps) {
  // Keeps --vh in sync with the real visual viewport so 100vh layouts
  // don't overshoot iOS Safari's collapsing toolbar.
  useViewportHeight();

  // Hold the WebGL background (GL context + shader compile) until the browser is
  // idle so it never competes with first paint / hydration, critical on phones,
  // where that work otherwise lands right in the middle of the initial render.
  // A browser that refuses WebGL never fetches it at all.
  const [showVeil, setShowVeil] = useState(false);
  useEffect(() => {
    const idle = window.requestIdleCallback;
    if (idle) {
      const id = idle(() => setShowVeil(canDrawWebGL2()), { timeout: 2000 });
      return () => window.cancelIdleCallback?.(id);
    }
    const t = setTimeout(() => setShowVeil(canDrawWebGL2()), 200);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    // Own scroll position ourselves: the browser's automatic restore on reload/
    // back-forward would otherwise fight Lenis (leaving its internal target out
    // of sync). We always land at the top on load and reset on every route
    // change (see AnimatedRoutes), so manual restoration is consistent.
    if ("scrollRestoration" in window.history) {
      window.history.scrollRestoration = "manual";
    }
    window.scrollTo(0, 0);
    document.body.style.fontFamily =
      "'Geist Variable', -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', 'Oxygen', 'Ubuntu', 'Cantarell', sans-serif";
  }, []);

  return (
    <LanguageProvider defaultLanguage="en">
      <SkipLink />
      {/* Wrapped, because this is the only lazy import above the route-level
          boundary: when its chunk or its stylesheet failed to arrive. A stale
          chunk URL after a redeploy is the ordinary case, and the rejection
          reached the root and React unmounted the entire app. Every route went
          blank white, no nav, no text, no recovery card. It is a background;
          the correct failure is that it is simply not there. */}
      {showVeil && (
        <ErrorBoundary fallback={null}>
          <Suspense fallback={null}>
            <AuroraBackground />
          </Suspense>
        </ErrorBoundary>
      )}
      {/* The stylesheet hides the native cursor on every mouse device, so a
          cursor that throws must give it back, not leave the page with none. */}
      <ErrorBoundary fallback={<NativeCursor />}>
        <CustomCursor />
      </ErrorBoundary>

      <Navbar />

      {/* `overflow-x-clip`, not `-hidden`: both cut off sideways overflow, but
          `hidden` also makes <main> a scroll container, and every `sticky`
          element inside it (the project contents box, the privacy contents,
          the Experience years) then sticks to a box that never scrolls. */}
      <main
        className="min-h-screen-mobile w-full overflow-x-clip pt-24 focus:outline-hidden sm:pt-28 md:pt-32"
        id="main-content"
        tabIndex={-1}
      >
        {children}
      </main>

      <Footer />
      <ScrollToTopFab />
    </LanguageProvider>
  );
}

/** Undoes the stylesheet's `cursor: none` for the whole page. */
function NativeCursor() {
  return <style>{"*,*::before,*::after{cursor:auto!important}"}</style>;
}
