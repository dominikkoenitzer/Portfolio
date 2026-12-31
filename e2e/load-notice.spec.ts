import { createServer, request, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, test, type Page } from "@playwright/test";

/** The site behind a server that can be taken away. WebKit never asks again for a file that failed, so a request blocked in the page would prove little. */
let server: Server;
let origin = "";
let up = true;

test.beforeEach(async ({ baseURL }) => {
  up = true;
  const target = new URL(baseURL ?? "http://127.0.0.1:4317");
  server = createServer((req, res) => {
    if (!up) {
      req.socket.destroy();
      return;
    }
    const onward = request(
      { headers: { ...req.headers, host: target.host }, host: target.hostname, method: req.method, path: req.url, port: target.port },
      (answer) => {
        res.writeHead(answer.statusCode ?? 502, answer.headers);
        answer.pipe(res);
      }
    );
    onward.on("error", () => res.destroy());
    req.pipe(onward);
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

test.afterEach(async () => {
  server.closeAllConnections();
  await new Promise((done) => server.close(done));
});

const searchButton = (page: Page) => page.locator("button:has(svg.lucide-search):visible").first();

for (const width of [1280, 390, 360]) {
  test(`a search that cannot load says so, and opens once the server is back, at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    // Without the idle preload, which would fetch the palette before the server goes.
    await page.addInitScript(() => {
      window.requestIdleCallback = () => 0;
    });
    await page.goto(`${origin}/about`);
    up = false;
    const open = searchButton(page);
    await open.click();
    const notice = page.getByText("Search could not load. Check your connection and try again.").first();
    await expect(notice).toBeVisible();
    await expect(page.getByRole("button", { name: "Reload page" })).toHaveCount(0);
    expect(page.url()).toMatch(/\/about$/);
    up = true;
    // On a phone the notice lies over the header until it is closed.
    if (width < 640) await page.getByRole("button", { exact: true, name: "Close" }).click();
    await open.click();
    await expect(page.getByRole("dialog").getByRole("combobox")).toBeVisible();
    await expect(notice).toHaveCount(0);
  });
}

test("a search whose file is gone while the server answers offers a reload", async ({ page }) => {
  await page.route(/\/assets\/SearchDialog-[\w-]+\.js$/, (route) => route.fulfill({ status: 404, body: "" }));
  await page.goto(`${origin}/about`);
  await searchButton(page).click();
  await expect(page.getByText("Search could not load. Reloading the page usually fixes it.").first()).toBeVisible();
  // The file stays gone: once it answers, the pointer resting on the search button fetches it and the notice goes before the click.
  const loaded = page.waitForEvent("load");
  await page.getByRole("button", { name: "Reload page" }).click();
  await loaded;
  await expect(page.locator("main")).toBeVisible();
});

test("a language that cannot load says so, and the notice goes once one is there", async ({ page }) => {
  await page.goto(`${origin}/about`);
  up = false;
  const pick = async (lang: string) => {
    await page.locator("button:has(svg.lucide-languages):visible").first().click();
    await page.locator(`[data-radix-popper-content-wrapper] button:has([lang="${lang}"])`).first().click();
  };
  await pick("de");
  const notice = page.getByText("The language could not load. Check your connection and try again.").first();
  await expect(notice).toBeVisible();
  up = true;
  await pick("de");
  await expect(page.locator("html")).toHaveAttribute("lang", "de");
  await expect(notice).toHaveCount(0);
});

test("a page whose file did not arrive comes with the reload its card offers", async ({ page }) => {
  await page.addInitScript(() => {
    window.requestIdleCallback = () => 0;
  });
  await page.goto(`${origin}/about`);
  up = false;
  await page.evaluate(() => {
    history.pushState(null, "", "/projects");
    dispatchEvent(new PopStateEvent("popstate"));
  });
  const reload = page.getByRole("button", { name: "Reload page" });
  await expect(reload).toBeVisible();
  up = true;
  await reload.click();
  await expect(reload).toHaveCount(0);
  await expect(page.locator("main h1")).toBeVisible();
  await expect(page.locator('main a[href^="/projects/"]').first()).toBeVisible();
});
