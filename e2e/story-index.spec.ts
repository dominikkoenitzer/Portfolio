import { expect, test } from "@playwright/test";

test.describe("a project's contents by keyboard", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("Tab after a jump continues inside the section it jumped to", async ({ page }) => {
    await page.goto("/projects/entropy");
    await page.waitForLoadState("networkidle");
    const index = page.getByRole("navigation", { name: "On this page" });
    const entry = index.getByRole("button", { name: "Two engines that agree to the last guess" });
    await entry.focus();
    await page.keyboard.press("Enter");
    const section = page.locator("section", {
      has: page.getByRole("heading", { name: "Two engines that agree to the last guess" }),
    });
    // The page glides there; wait until the section's top has arrived under the header.
    await expect
      .poll(() => section.evaluate((el) => Math.round(el.getBoundingClientRect().top)))
      .toBeLessThan(200);
    await page.keyboard.press("Tab");
    const after = await section.evaluate(
      (el) =>
        el.contains(document.activeElement) ||
        (el.compareDocumentPosition(document.activeElement!) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0,
    );
    expect(after, "focus after Tab sits in or after the section").toBe(true);
  });
});
