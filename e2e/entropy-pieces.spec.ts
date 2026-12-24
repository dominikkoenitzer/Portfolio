import { expect, test } from "@playwright/test";

test("the analyzer demo has room for every piece it lists", async ({ page }) => {
  await page.goto("/projects/entropy");
  const demo = page.getByRole("figure", { name: "Entropy's analyzer splitting four passwords into the patterns an attacker would try" });
  await demo.scrollIntoViewIfNeeded();
  for (const password of ["P@ssw0rd!23", "Sunflower2024!", "drowssap1999", "Mxk!r7Lp2#vQ"]) {
    const pill = demo.getByRole("radio", { name: password });
    await pill.click();
    await expect(pill).toHaveAttribute("aria-checked", "true");
    await expect.poll(() => demo.locator("ul").evaluate((el) => el.scrollHeight - el.clientHeight), { message: password }).toBeLessThanOrEqual(0);
  }
});
