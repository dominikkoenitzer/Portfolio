import { expect, type Locator, test } from "@playwright/test";

/** Scrolls the page until the demo is wholly out of view. */
const leave = (demo: Locator) =>
  demo.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const top = r.top + window.scrollY;
    window.scrollTo({ top: top > window.innerHeight ? 0 : top + r.height + window.innerHeight, behavior: "instant" });
  });

/**
 * Waits until the page itself has been told that the demo is in view, or out
 * of it, and has acted on it. An observer made here is served after the
 * demo's own, and React's work after that takes a few tasks. Not animation
 * frames: those stand still with the stopped clock.
 */
const told = (demo: Locator, inView: boolean) =>
  demo.evaluate(
    (el, wanted) =>
      new Promise<void>((resolve) => {
        const observer = new IntersectionObserver((entries) => {
          if (entries.some((entry) => entry.isIntersecting) !== wanted) return;
          observer.disconnect();
          const { port1, port2 } = new MessageChannel();
          let left = 7;
          port1.onmessage = () => {
            left -= 1;
            if (left > 0) return port2.postMessage(null);
            port1.close();
            resolve();
          };
          port2.postMessage(null);
        });
        observer.observe(el);
      }),
    inView,
  );

test("the sync demo still plays its moment after being scrolled past quickly", async ({ page }) => {
  // The demo's timers run on a made-up clock that moves only when the test says so.
  await page.clock.install({ time: new Date("2026-10-28T16:00:00Z") });
  await page.goto("/projects/time");
  const demo = page.getByRole("figure", { name: "Time correcting a wrong device clock with five round trips to its server" });
  const status = demo.locator("[data-bar] p");
  await expect(status).toHaveText(/^The device is /);
  // Stopped only once the demo is there: the page loads it by timers of its own.
  await page.clock.pauseAt(new Date("2026-10-28T16:05:00Z"));
  await leave(demo);
  await told(demo, false);
  // In view for 0.3 s, less than the 0.7 s the demo waits before it plays.
  await demo.scrollIntoViewIfNeeded();
  await told(demo, true);
  await page.clock.runFor(300);
  await leave(demo);
  await told(demo, false);
  await page.clock.runFor(2000);
  await expect(status).toHaveText(/^The device is /);
  await demo.scrollIntoViewIfNeeded();
  await told(demo, true);
  await page.clock.runFor(1000);
  await expect(status).not.toHaveText(/^The device is /);
});
