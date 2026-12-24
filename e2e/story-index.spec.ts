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
    // Focus is on the section itself, without the ring a keyboard focus would draw around it.
    await expect(section).toBeFocused();
    await expect(section).toHaveCSS("outline-style", "none");
    await page.keyboard.press("Tab");
    const after = await section.evaluate(
      (el) =>
        el.contains(document.activeElement) ||
        (el.compareDocumentPosition(document.activeElement!) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0,
    );
    expect(after, "focus after Tab sits in or after the section").toBe(true);
  });
});

test.describe("the privacy contents by keyboard", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("Tab after a jump reaches the link in that section", async ({ page, browserName }) => {
    await page.goto("/privacy");
    await page.waitForLoadState("networkidle");
    const contents = page.getByRole("navigation", { name: "On this page" });
    await contents.getByRole("link", { name: /Your Rights/ }).focus();
    await page.keyboard.press("Enter");
    const section = page.locator("section#your-rights");
    await expect
      .poll(() => section.evaluate((el) => Math.round(el.getBoundingClientRect().top)))
      .toBeLessThan(200);
    await expect(section).toBeFocused();
    await expect(section).toHaveCSS("outline-style", "none");
    // WebKit, like Safari out of the box, moves Tab between form controls only
    // and never to a link, so the Tab step is walked in the other two.
    if (browserName === "webkit") return;
    await page.keyboard.press("Tab");
    await expect(section.getByRole("link")).toBeFocused();
  });

  test("the mark goes back to the first entry after a jump to the top", async ({ page }) => {
    await page.goto("/privacy");
    await page.waitForLoadState("networkidle");
    const marked = page.getByRole("navigation", { name: "On this page" }).locator('[aria-current]');
    const jump = (to: "end" | "top") =>
      page.evaluate((to) => window.scrollTo({ top: to === "end" ? document.body.scrollHeight : 0, behavior: "instant" }), to);
    await expect(marked).toHaveAttribute("href", "#introduction");
    await jump("end");
    await expect(marked).toHaveAttribute("href", /^#(?!introduction)/);
    await jump("top");
    await expect(marked).toHaveAttribute("href", "#introduction");
  });
});
