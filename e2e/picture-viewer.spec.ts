import { expect, type Page, test } from "@playwright/test";

/** Opens the first of the two pictures side by side on Flow's page in the viewer. */
async function open(page: Page) {
  await page.goto("/projects/flow");
  const shot = page.locator("button:has(img[src*='flow-recording'])");
  await shot.scrollIntoViewIfNeeded();
  await shot.click();
  const viewer = page.getByRole("dialog");
  const picture = viewer.locator("img[class*='object-contain']");
  await expect(viewer.locator("p.tabular-nums")).toHaveText("1 of 2");
  // The picture grows into its place; a click is aimed only once it stands still.
  let last = "";
  await expect
    .poll(async () => {
      const box = JSON.stringify(await picture.boundingBox());
      // Full size and in its place, not only between two frames of its way there.
      const there = await picture.evaluate((el: HTMLImageElement) => {
        const move = new DOMMatrix(getComputedStyle(el).transform);
        return el.naturalWidth > 0 && move.isIdentity;
      });
      const still = there && box === last;
      last = box;
      return still;
    }, { intervals: [150] })
    .toBe(true);
  const box = (await picture.boundingBox())!;
  return { viewer, box };
}

for (const [name, size] of [
  ["a wide window", { width: 1280, height: 800 }],
  ["a phone", { width: 390, height: 844 }],
] as const) {
  test.describe(`the picture viewer on ${name}`, () => {
    test.use({ viewport: size });

    test("closes on a click beside the picture", async ({ page }) => {
      for (const place of ["above", "below", "header"] as const) {
        const { viewer, box } = await open(page);
        const y = place === "above" ? box.y - 6 : place === "below" ? box.y + box.height + 6 : 20;
        await page.mouse.click(size.width / 2, y);
        await expect(viewer, place).toHaveCount(0);
      }
    });

    test("stays open when a double-click opened it and the picture is still on its way", async ({ page }) => {
      await page.route(/flow-recording.*\.webp/, async (route) => {
        await new Promise((done) => setTimeout(done, 900));
        await route.continue();
      });
      await page.goto("/projects/flow");
      const shot = page.locator("button:has(img[src*='flow-recording'])");
      await shot.scrollIntoViewIfNeeded();
      await shot.dblclick({ delay: 40 });
      const viewer = page.getByRole("dialog");
      await page.waitForTimeout(1500);
      await expect(viewer).toHaveCount(1);
      await page.mouse.click(size.width / 2, 20);
      await expect(viewer).toHaveCount(0);
    });

    test("stays open on a click on the picture, the arrows and the small pictures", async ({ page }) => {
      const { viewer, box } = await open(page);
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await expect(viewer.locator("p.tabular-nums")).toHaveText("1 of 2");
      await viewer.getByRole("button", { name: "Next image" }).click();
      await expect(viewer.locator("p.tabular-nums")).toHaveText("2 of 2");
      await viewer.getByRole("button", { name: "Previous image" }).click();
      await expect(viewer.locator("p.tabular-nums")).toHaveText("1 of 2");
      await viewer.locator("button:has(img[loading='lazy'])").nth(1).click();
      await expect(viewer.locator("p.tabular-nums")).toHaveText("2 of 2");
      await viewer.getByRole("button", { name: "Close viewer" }).click();
      await expect(viewer).toHaveCount(0);
    });

    test("turns the page on a drag that ends beside the picture, and stays open", async ({ page }) => {
      const { viewer, box } = await open(page);
      await page.mouse.move(box.x + box.width / 2, box.y + box.height - 10);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width / 2 - 90, box.y + box.height, { steps: 6 });
      await page.mouse.move(box.x + box.width / 2 - 160, box.y + box.height + 8, { steps: 6 });
      // A hand is slower than a frame: let go only once the picture has followed.
      const picture = viewer.locator("img[class*='object-contain']");
      await expect.poll(async () => (await picture.boundingBox())!.x).toBeLessThan(box.x - 5);
      await page.mouse.up();
      await expect(viewer.locator("p.tabular-nums")).toHaveText("2 of 2");
      await page.waitForTimeout(400);
      await expect(viewer).toHaveCount(1);
    });
  });
}
