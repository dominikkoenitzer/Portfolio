import { expect, test } from "@playwright/test";

for (const [width, height, size] of [[1440, 900, 201.6], [1920, 1080, 208], [390, 844, 68], [360, 740, 68]]) {
  for (const locale of ["en-US", "de-CH", "fr-CH", "zh-CN"]) {
    test(`start page at ${width} px in ${locale}`, async ({ browser }) => {
      const context = await browser.newContext({ locale, reducedMotion: "reduce", viewport: { width, height } });
      const page = await context.newPage();
      await page.goto("/");
      const hero = page.locator("#hero");
      const name = hero.locator(".font-title");
      await expect(name).toBeVisible();
      await page.evaluate(() => document.fonts.ready.then(() => null));
      expect(await name.evaluate((el) => Number.parseFloat(getComputedStyle(el).fontSize))).toBeCloseTo(size, 0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

      // Buttons come before the round links, for the eye and for the Tab key, and all four fit the first screen.
      const links = hero.getByRole("link");
      await expect(links).toHaveCount(4);
      expect(await links.evaluateAll((all) => all.map((a) => new URL((a as HTMLAnchorElement).href).protocol + (a.getAttribute("href") ?? "").replace(/^\w+:.*/, "")))).toEqual(["http:/contact", "http:/projects", "https:", "mailto:"]);
      const last = await links.last().boundingBox();
      expect((last?.y ?? height) + (last?.height ?? 0)).toBeLessThanOrEqual(height);
      await context.close();
    });
  }
}
