import { expect, type Locator, type Page, test } from "@playwright/test";

/** Records every text the status line shows from now on. */
const record = (status: Locator) =>
  status.evaluate((el) => {
    const seen: string[] = [el.textContent ?? ""];
    new MutationObserver(() => seen.push(el.textContent ?? "")).observe(el, { characterData: true, childList: true, subtree: true });
    (window as unknown as { seen: string[] }).seen = seen;
  });
const shown = (page: Page) => page.evaluate(() => (window as unknown as { seen: string[] }).seen);
const counts = (texts: string[], pattern: RegExp) => texts.flatMap((t) => (pattern.exec(t) ? [Number(pattern.exec(t)?.[1])] : []));
const sorted = (values: number[]) => [...values].sort((a, b) => a - b);

/** Opens a page on a made-up clock that moves only when the test says so, and brings the demo into view. */
async function open(page: Page, path: string, name: string) {
  await page.clock.install({ time: new Date("2026-10-28T16:00:00Z") });
  await page.goto(path);
  const demo = page.getByRole("figure", { name });
  await demo.waitFor({ state: "attached" });
  // Stopped only once the demo is there: the page loads it by timers of its own.
  await page.clock.pauseAt(new Date("2026-10-28T16:05:00Z"));
  await demo.scrollIntoViewIfNeeded();
  // Lets the demo see that it is in view; its own start is then due, but the clock stands still.
  await page.waitForTimeout(300);
  return demo;
}

/** Moves the clock on in steps, so every state in between is drawn. */
async function play(page: Page, ms: number) {
  for (let at = 0; at < ms; at += 100) {
    await page.clock.runFor(100);
    await page.waitForTimeout(20);
  }
}

test("a draw pressed as the entropy demo comes into view is not started over by the demo", async ({ page }) => {
  const demo = await open(page, "/projects/entropy", "Random characters picked by modulo and by rejection sampling, side by side");
  const status = demo.locator("[data-bar] p");
  await record(status);
  await demo.getByRole("button", { name: "Draw 300" }).click();
  await play(page, 3500);
  await expect(status).toHaveText(/^After 300 draws/);
  const draws = counts(await shown(page), /^(\d+) of 300 draws$/);
  expect(draws.length).toBeGreaterThan(0);
  expect(draws).toEqual(sorted(draws));
});

test("a sync pressed as the time demo comes into view is not started over by the demo", async ({ page }) => {
  const demo = await open(page, "/projects/time", "Time correcting a wrong device clock with five round trips to its server");
  const status = demo.locator("[data-bar] p");
  await record(status);
  await demo.getByRole("button", { name: "Sync", exact: true }).click();
  await play(page, 3000);
  await expect(status).toHaveText(/trip won/);
  const trips = counts(await shown(page), /^Round trip (\d) of 5$/);
  expect(trips.length).toBeGreaterThan(0);
  expect(trips).toEqual(sorted(trips));
});

const TIMER = "Zephyr's focus timer drawn as a sun crossing the sky";

test("a timer started and paused as the demo comes into view stays paused", async ({ page }) => {
  const demo = await open(page, "/projects/zephyr", TIMER);
  await demo.getByRole("button", { name: "Start", exact: true }).click();
  await demo.getByRole("button", { name: "Pause", exact: true }).click();
  await play(page, 2500);
  await expect(demo).toContainText("25:00");
});

test("a break picked as the timer demo comes into view waits for Start", async ({ page }) => {
  const demo = await open(page, "/projects/zephyr", TIMER);
  await demo.getByRole("radio", { name: "Break, 5 min" }).click();
  await play(page, 2500);
  await expect(demo).toContainText("05:00");
});

test("a device clock set by hand as the time demo comes into view waits for Sync", async ({ page }) => {
  const demo = await open(page, "/projects/time", "Time correcting a wrong device clock with five round trips to its server");
  await demo.getByRole("slider").press("ArrowRight");
  await play(page, 3000);
  await expect(demo.locator("[data-bar] p")).toHaveText(/^The device is /);
});
