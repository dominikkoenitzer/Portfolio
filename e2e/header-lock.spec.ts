import { expect, test } from "@playwright/test";
import { scrollAtRest, settle } from "./helpers";

test("closing the search beside its card leaves the header in place", async ({ page }) => {
  await page.goto("/projects");
  await expect(page.locator("main#main-content")).toBeVisible();
  await settle(page);
  await page.mouse.move(700, 600);
  await page.mouse.wheel(0, 1500);
  await scrollAtRest(page);
  await page.mouse.wheel(0, -200);
  await scrollAtRest(page);
  const header = page.locator("header").first();
  await expect.poll(async () => (await header.boundingBox())?.y ?? -1).toBeGreaterThanOrEqual(0);
  await page.locator("header [data-search-trigger]:visible").first().click();
  await expect(page.getByRole("combobox")).toBeFocused();
  // The lock comes a frame later and reports a scroll to 0; the bar has to have seen it.
  await expect.poll(() => page.evaluate(() => document.body.style.position)).toBe("fixed");
  await scrollAtRest(page);
  await page.mouse.click(20, 880);
  await expect(page.getByRole("combobox")).toHaveCount(0);
  await scrollAtRest(page);
  await page.waitForTimeout(800);
  expect((await header.boundingBox())?.y ?? -1).toBeGreaterThanOrEqual(0);
});
