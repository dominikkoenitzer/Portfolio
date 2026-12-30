import { Analytics } from "@vercel/analytics/react";
import { domAnimation, LazyMotion, MotionConfig } from "framer-motion";
import { type ReactNode, useEffect, useState } from "react";
import { BrowserRouter } from "react-router-dom";
import { AnimatedRoutes } from "@/components/AnimatedRoutes";
import { PageLayout } from "@/components/layout/PageLayout";
import { SmoothScroll } from "@/components/layout/SmoothScroll";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { MotionLayoutReady } from "@/lib/motion-ready";
import { pathOnly } from "@/lib/path-only";

type MotionFeatures = typeof domAnimation;

// Layout and drag load after the first paint; shared-layout elements remount on MotionLayoutReady to use them.
function MotionFeaturesProvider({ children }: { children: ReactNode }) {
  const [features, setFeatures] = useState<MotionFeatures>(domAnimation);
  useEffect(() => {
    let live = true;
    import("@/lib/motion-features").then(
      ({ domMax }) => live && setFeatures(domMax),
      // Without them the site still animates; it only loses gliding and dragging.
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, []);
  return (
    <LazyMotion features={features}>
      <MotionLayoutReady.Provider value={features !== domAnimation}>
        {children}
      </MotionLayoutReady.Provider>
    </LazyMotion>
  );
}

// No data-fetching provider at the root: the only query on the site is the
// About page's GitHub calendar, which carries its own QueryClientProvider, so
// react-query loads with that route instead of with every page.
const App = () => (
  /* reducedMotion="user" makes framer-motion collapse transform/layout
     animations to instant for visitors who prefer reduced motion, while
     keeping opacity fades: one site-wide a11y default for every reveal. */
  <MotionFeaturesProvider>
    <MotionConfig reducedMotion="user">
      <TooltipProvider>
        <Toaster />
        <BrowserRouter>
          <SmoothScroll>
            <PageLayout>
              <AnimatedRoutes />
            </PageLayout>
          </SmoothScroll>
        </BrowserRouter>
        <Analytics beforeSend={pathOnly} />
      </TooltipProvider>
    </MotionConfig>
  </MotionFeaturesProvider>
);

export default App;
