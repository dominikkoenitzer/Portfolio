import { expect, test } from "@playwright/test";

/** What a crawler reads before it runs a script, and a reader without scripting. */
test.describe("served documents", () => {
  test.use({ javaScriptEnabled: false });

  test("every listed page carries its own heading, text and links before any script", async ({ page, request }) => {
    test.slow();
    const sitemap = await (await request.get("/sitemap.xml")).text();
    const listed = [...sitemap.matchAll(/<loc>https:\/\/[^/<]+([^<]*)<\/loc>/g)].map((m) => m[1] || "/");
    expect(listed.length).toBeGreaterThan(20);
    const seen = new Set<string>();
    for (const path of listed.filter((item) => !item.startsWith("/cv/"))) {
      const response = await page.goto(path);
      expect(response?.status(), path).toBe(200);
      await expect(page.locator("h1"), path).toHaveCount(1);
      const text = (await page.locator(".no-js").innerText()).trim();
      expect(seen.has(text), path).toBe(false);
      seen.add(text);
      const links = await page.locator(".no-js a").evaluateAll((all) => all.map((a) => a.getAttribute("href")));
      expect(links, path).toEqual(expect.arrayContaining(listed.filter((item) => item !== path)));
    }
  });
});
