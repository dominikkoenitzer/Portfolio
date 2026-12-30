import { expect, test } from "@playwright/test";

test("the system-language row follows a browser language change", async ({ page }) => {
  await page.addInitScript(() => {
    let langs = ["de-CH"];
    Object.defineProperty(navigator, "languages", { configurable: true, get: () => langs });
    Object.defineProperty(navigator, "language", { configurable: true, get: () => langs[0] });
    (window as unknown as { setLangs: (l: string[]) => void }).setLangs = (l) => {
      langs = l;
      window.dispatchEvent(new Event("languagechange"));
    };
  });
  await page.goto("/about");
  await expect(page.locator("html")).toHaveAttribute("lang", "de");
  await page.evaluate(() => (window as unknown as { setLangs: (l: string[]) => void }).setLangs(["fr-CH"]));
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await page.locator("button:has(svg.lucide-languages):visible").first().click();
  const sheet = page.locator("[data-radix-popper-content-wrapper]");
  await expect(sheet.locator('button[aria-pressed="true"] [lang="fr"]')).toBeVisible();
  // No "use system language" row: the system language is the one shown.
  await expect(sheet.locator("button:not([aria-pressed]) [lang]")).toHaveCount(0);
});

test("a stored language whose file never answers still gets a page, in English", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("preferred-language", "de"));
  // The German chunk is requested and never answered, as on a line that drops it.
  await page.route(/\/assets\/de-[\w-]+\.js$/, () => {});
  // The hung request may hold the load event back.
  await page.goto("/about", { waitUntil: "domcontentloaded" });
  await expect(page.locator("#root")).not.toBeEmpty({ timeout: 15_000 });
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  expect(await page.evaluate(() => localStorage.getItem("preferred-language"))).toBe("de");
});

test("a language picked while the server is out of reach leaves the page standing", async ({ page }) => {
  await page.goto("/about");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  // The browser still says online, but nothing answers any more.
  await page.route("**/*", (route) => route.abort("connectionrefused"));
  await page.locator("button:has(svg.lucide-languages):visible").first().click();
  await page.locator('[data-radix-popper-content-wrapper] button:has([lang="de"])').first().click();
  await page.waitForTimeout(2000);
  expect(page.url()).toMatch(/\/about$/);
  await expect(page.locator("main")).toBeVisible();
});
