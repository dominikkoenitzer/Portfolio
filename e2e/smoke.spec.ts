import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page, test } from "@playwright/test";
import {
  canWebGL,
  liveCanvases,
  loseContexts,
  revealAll,
  scrollAtRest,
  settle,
  watchErrors,
} from "./helpers";
import { PROJECT_TITLES, ROUTES } from "./routes";

const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function seriousViolations(page: Page) {
  const result = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
  return result.violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => ({
      id: v.id,
      impact: v.impact,
      nodes: v.nodes.slice(0, 5).map((n) => ({
        target: n.target.join(" "),
        why: n.failureSummary?.split("\n").slice(1, 2).join(" ").trim(),
      })),
    }));
}

async function expectRendered(page: Page) {
  await expect(page.locator("#root > *").first()).toBeAttached();
  await expect(page.locator("main#main-content")).toBeVisible();
  await expect(page.locator("h1").first()).toBeVisible();
}

test.describe("every route", () => {
  for (const route of ROUTES) {
    test(`${route.path} renders cleanly and passes axe in both themes`, async ({
      page,
    }) => {
      const errors = watchErrors(page, { notFound: route.status === 404 });
      const response = await page.goto(route.path);
      expect(response?.status()).toBe(route.status);
      await expectRendered(page);
      await revealAll(page);
      expect(await seriousViolations(page), "axe, light theme").toEqual([]);

      await page.emulateMedia({ colorScheme: "dark" });
      await page.reload();
      await expectRendered(page);
      await expect(page.locator("html")).toHaveClass(/\bdark\b/);
      await revealAll(page);
      expect(await seriousViolations(page), "axe, dark theme").toEqual([]);

      expect(errors).toEqual([]);
    });
  }
});

test.describe("not found", () => {
  test("a project link with no project keeps its address and says the page is missing", async ({
    page,
  }) => {
    const errors = watchErrors(page, { notFound: true });
    const response = await page.goto("/projects/no-such-project");
    expect(response?.status()).toBe(404);
    await expectRendered(page);
    await expect(
      page.getByRole("heading", { level: 1, name: "Page not found" }),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/projects\/no-such-project$/);
    expect(errors).toEqual([]);
  });
});

// Keys that may repeat in one head by design.
const REPEATING_HEAD_KEYS = ["og:locale:alternate", "article:tag"];

/** What the browser ended up with: repeated head tags and structured data blocks. */
const headRepeats = (repeating: string[]) => {
  const keys = [...document.head.querySelectorAll("title, meta, link[rel='canonical']")].flatMap((tag) => {
    if (tag.tagName === "TITLE") return ["<title>"];
    if (tag.tagName === "LINK") return ["canonical"];
    return [tag.getAttribute("name") ?? tag.getAttribute("property") ?? []].flat();
  });
  const blocks = [...document.querySelectorAll('script[type="application/ld+json"]')].map((block) => block.textContent ?? "");
  const repeated = (items: string[]) => [...new Set(items.filter((item, index) => items.indexOf(item) !== index))];
  return {
    tags: repeated(keys).filter((key) => !repeating.includes(key)),
    blocks: repeated(blocks).map((block) => block.slice(0, 60)),
    routeBlocks: document.querySelectorAll("script[data-route]").length,
  };
};

test.describe("head", () => {
  for (const route of ROUTES) {
    test(`${route.path} holds each head tag once after it has rendered`, async ({ page }) => {
      const served = await (await page.request.get(route.path)).text();
      await page.goto(route.path);
      await expectRendered(page);
      await expect
        .poll(() => page.evaluate(headRepeats, REPEATING_HEAD_KEYS))
        .toEqual({ tags: [], blocks: [], routeBlocks: 0 });

      // Whatever the served document described, the rendered page still describes.
      const rendered = await page.evaluate(() =>
        [...document.querySelectorAll('script[type="application/ld+json"]')].map(
          (block) => JSON.parse(block.textContent ?? "{}")["@type"],
        ),
      );
      const routeTypes = [...served.matchAll(/<script[^>]*data-route[^>]*>(.*?)<\/script>/gs)].map(
        (match) => JSON.parse(match[1])["@type"],
      );
      expect(rendered).toEqual(expect.arrayContaining(routeTypes));

      // A project's trail ends in its title, served and rendered alike.
      const title = PROJECT_TITLES.get(route.path);
      if (title) {
        const lastCrumbs = (graphs: Array<Record<string, unknown>>) =>
          graphs
            .filter((graph) => graph["@type"] === "BreadcrumbList")
            .map((graph) => (graph.itemListElement as Array<{ name: string }>).at(-1)?.name);
        const servedGraphs = [...served.matchAll(/<script[^>]*data-route[^>]*>(.*?)<\/script>/gs)].map(
          (match) => JSON.parse(match[1]),
        );
        const renderedGraphs = await page.evaluate(() =>
          [...document.querySelectorAll('script[type="application/ld+json"]')].map((block) =>
            JSON.parse(block.textContent ?? "{}"),
          ),
        );
        expect(lastCrumbs(servedGraphs)).toEqual([title]);
        expect(lastCrumbs(renderedGraphs)).toEqual([title]);
      }
    });
  }

  test("moving to another page leaves only that page's canonical", async ({ page }) => {
    await page.goto("/");
    await expectRendered(page);
    await page.getByRole("link", { name: "View work", exact: true }).click();
    await expect(page).toHaveURL(/\/projects$/);
    await expect
      .poll(() =>
        page.evaluate(() =>
          [...document.querySelectorAll("link[rel='canonical']")].map((link) => new URL(link.getAttribute("href") ?? "").pathname),
        ),
      )
      .toEqual(["/projects"]);
  });
});

test.describe("projects search", () => {
  test("keys typed inside the text land where the caret is", async ({ page }) => {
    await page.goto("/projects");
    await expectRendered(page);
    await settle(page);
    const field = page.getByRole("textbox", { name: "Search by name, tech, or keyword…" });
    await field.click();
    await page.keyboard.type("rct");
    await page.keyboard.press("Home");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.type("ea");
    await expect(field).toHaveValue("react");
    await expect(page).toHaveURL(/\/projects\?q=react$/);
  });
});

test.describe("projects", () => {
  test("the back link on a project page returns to the list as it was filtered", async ({
    page,
  }) => {
    await page.goto("/projects?type=desktop");
    await expectRendered(page);
    await page.getByRole("link", { name: /^View details about / }).first().click();
    await expect(page).toHaveURL(/\/projects\/[^/?]+$/);
    await expectRendered(page);
    await page.locator("main").getByRole("link", { name: "Projects", exact: true }).click();
    await expect(page).toHaveURL(/\/projects\?type=desktop$/);
  });

  test("a card's Download button leads to that app's project page", async ({ page }) => {
    await page.goto("/projects?type=desktop");
    await expectRendered(page);
    const download = page.getByRole("link", { name: /^Download / });
    expect(await download.count()).toBeGreaterThan(0);
    for (const link of await download.all()) {
      await expect(link).toHaveAttribute("href", /^\/projects\/[a-z-]+$/);
    }
    await download.first().click();
    await expect(page).toHaveURL(/\/projects\/[^/?]+$/);
    await expectRendered(page);
  });
});

/**
 * Where the site draws with WebGL. Whether a context is possible is measured
 * in the browser first: with one, the canvas must be there and live; without,
 * the page must still render with no error.
 */
const CANVAS_PAGES = [
  // The sky behind every page, mounted once the browser is idle.
  { path: "/", canvases: 1 },
  // The sky plus the skill sphere (wide screens, motion allowed).
  { path: "/skills", canvases: 2 },
  // The sky plus the services tree (wide screens, motion allowed).
  { path: "/services", canvases: 2 },
];

test.describe("WebGL", () => {
  for (const { path, canvases } of CANVAS_PAGES) {
    test(`${path} holds ${canvases} live WebGL canvas(es) where WebGL works`, async ({
      page,
    }) => {
      const errors = watchErrors(page);
      await page.goto(path);
      await expectRendered(page);
      if (await canWebGL(page)) {
        await expect
          .poll(async () => (await liveCanvases(page)).length, { timeout: 15_000 })
          .toBeGreaterThanOrEqual(canvases);
      } else {
        test.info().annotations.push({
          type: "webgl",
          description: "this browser could not create a WebGL context; checked the page without it",
        });
        await settle(page);
        expect(await liveCanvases(page)).toEqual([]);
      }
      expect(errors).toEqual([]);
    });
  }

  test("a lost context leaves the page standing", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/skills");
    await expectRendered(page);
    test.skip(!(await canWebGL(page)), "no WebGL in this browser");
    await expect.poll(async () => (await liveCanvases(page)).length).toBeGreaterThanOrEqual(2);
    await loseContexts(page);
    await page.waitForTimeout(500);
    await expect(page.locator("h1").first()).toBeVisible();
    expect(errors.filter((e) => e.startsWith("pageerror"))).toEqual([]);
  });
});

test.describe("reduced motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  test("the sphere and the tree stay off and the native cursor stays", async ({
    page,
  }) => {
    const errors = watchErrors(page);
    await page.goto("/skills");
    await expectRendered(page);
    await settle(page);
    // Only the sky may draw; the sphere is not mounted under reduced motion.
    expect((await liveCanvases(page)).length).toBeLessThanOrEqual(1);
    const cursor = await page.evaluate(() => getComputedStyle(document.body).cursor);
    expect(cursor).not.toBe("none");

    await page.goto("/services");
    await expectRendered(page);
    await settle(page);
    expect((await liveCanvases(page)).length).toBeLessThanOrEqual(1);
    expect(errors).toEqual([]);
  });

  test("scrolling stays native", async ({ page }) => {
    await page.goto("/about");
    await expectRendered(page);
    await settle(page);
    await expect(page.locator("html")).not.toHaveClass(/\blenis\b/);
    await page.locator("body").focus();
    await page.keyboard.press("PageDown");
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  });

  for (const width of [1440, 390, 360]) {
    test(`every logo of the tech list is in view at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/projects/entropy");
      await expectRendered(page);
      const list = page.getByRole("list", { name: "Entropy tech stack" });
      await list.scrollIntoViewIfNeeded();
      await expect(page.locator(".logoloop__track")).toHaveCount(0);
      const items = list.getByRole("listitem");
      expect(await items.count()).toBeGreaterThan(5);
      for (const item of await items.all()) {
        await expect(item).toBeInViewport({ ratio: 1 });
      }
    });
  }
});

/**
 * The smooth scroll's frame loop runs only while a glide is under way, so the
 * page is at rest between glides. Keyboard scrolling is native and must work
 * in that rest, and a wheel glide afterwards must start from where the keys
 * left the page rather than from where the last glide ended.
 */
test.describe("smooth scroll", () => {
  const scrollY = (page: Page) => page.evaluate(() => Math.round(window.scrollY));
  const atRest = async (page: Page) => {
    await expect(page.locator("html")).not.toHaveClass(/lenis-smooth/);
    // Settled once the position has held for half a second: on a slow runner
    // two frames can be more than one poll apart.
    let last = -1;
    let since = 0;
    await expect
      .poll(
        async () => {
          const y = await scrollY(page);
          if (y !== last) {
            last = y;
            since = Date.now();
          }
          return Date.now() - since;
        },
        { intervals: [100] },
      )
      .toBeGreaterThanOrEqual(500);
  };

  test("a wheel glide settles, the keys scroll at rest, the next glide starts there", async ({
    page,
  }) => {
    const errors = watchErrors(page);
    await page.goto("/about");
    await expectRendered(page);
    await settle(page);
    await expect(page.locator("html")).toHaveClass(/\blenis\b/);
    await page.mouse.move(400, 400);

    await page.mouse.wheel(0, 300);
    await expect(page.locator("html")).toHaveClass(/lenis-smooth/);
    await atRest(page);
    expect(await scrollY(page)).toBe(300);

    await page.locator("body").focus();
    await page.keyboard.press("PageDown");
    // A browser that animates key scrolling may start a frame or two late on
    // a slow machine, so wait for the move before waiting for the rest.
    await expect.poll(() => scrollY(page)).toBeGreaterThan(300);
    await atRest(page);
    const afterKeys = await scrollY(page);

    // Upwards, so the end of the page cannot clamp it: a glide that started
    // from the last glide's target would end at 100, not here.
    await page.mouse.wheel(0, -200);
    await atRest(page);
    expect(await scrollY(page)).toBe(afterKeys - 200);
    expect(errors).toEqual([]);
  });
});

test.describe("keyboard", () => {
  test("closing the phone menu after a click hands focus to the menu button", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await expectRendered(page);
    await settle(page);
    await page.getByRole("button", { name: "Open menu" }).click();
    const menu = page.getByRole("dialog", { name: "Menu" });
    await expect(menu.getByRole("button", { name: "Close menu" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(page.getByRole("button", { name: "Open menu" })).toBeFocused();
  });

  test("skip link, then the nav, reach the content and the next page", async ({
    page,
    browserName,
  }) => {
    // WebKit, like Safari out of the box, moves Tab between form controls
    // only and never to a link, so the link path is walked in the other two.
    test.skip(browserName === "webkit", "WebKit does not tab to links by default");
    await page.goto("/");
    await expectRendered(page);
    await settle(page);

    await page.keyboard.press("Tab");
    const skip = page.locator('a[href="#main-content"]');
    await expect(skip).toBeFocused();
    await expect(skip).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(page.locator("main#main-content")).toBeFocused();

    await page.evaluate(() => window.scrollTo(0, 0));
    await page.locator("body").focus();
    let reached = false;
    for (let i = 0; i < 25 && !reached; i++) {
      await page.keyboard.press("Tab");
      reached = await page.evaluate(() => {
        const el = document.activeElement as HTMLAnchorElement | null;
        return !!el?.closest("nav") && el.getAttribute("href") === "/about";
      });
    }
    expect(reached, "a nav link to /about is reachable by keyboard").toBe(true);
    const outline = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement;
      const style = getComputedStyle(el);
      return { outline: style.outlineStyle, shadow: style.boxShadow };
    });
    expect(
      outline.outline !== "none" || outline.shadow !== "none",
      "the focused link shows a focus ring",
    ).toBe(true);
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/about$/);
    await expect(page.locator("h1").first()).toBeVisible();
  });

  test("a click inside the search panel keeps its keys working", async ({ page }) => {
    await page.goto("/");
    await expectRendered(page);
    await settle(page);
    await page.locator("header [data-search-trigger]:visible").first().click();
    const field = page.getByRole("combobox");
    await expect(field).toBeFocused();
    // The key hints along the bottom edge hold nothing focusable.
    const hints = page.getByRole("dialog", { name: "Site search" }).locator('div[aria-hidden="true"]');
    await expect(hints).toHaveCount(1);
    await hints.click();
    const highlighted = (await field.getAttribute("aria-activedescendant")) ?? "";
    await page.keyboard.press("ArrowDown");
    await expect(field).not.toHaveAttribute("aria-activedescendant", highlighted);
    await page.keyboard.press("Tab");
    await expect(field).toBeFocused();
  });

  test("a jump to the last row right after the list grew brings that row into view", async ({ page }) => {
    await page.goto("/");
    await expectRendered(page);
    await settle(page);
    await page.locator("header [data-search-trigger]:visible").first().click();
    const field = page.getByRole("combobox");
    await expect(field).toBeFocused();
    const dialog = page.getByRole("dialog", { name: "Site search" });
    const options = dialog.getByRole("option");
    await expect(options.first()).toBeVisible();
    const before = await options.count();
    // The second key comes well inside the time the list's scroller takes to notice its new height.
    await page.keyboard.type("e");
    await page.keyboard.press("ControlOrMeta+ArrowDown");
    expect(await options.count(), "the letter made the list longer").toBeGreaterThan(before);
    const last = options.last();
    await expect(field).toHaveAttribute("aria-activedescendant", (await last.getAttribute("id")) ?? "");
    const scroller = dialog.locator("[data-lenis-prevent]");
    await expect
      .poll(
        async () => {
          const row = await last.boundingBox();
          const view = await scroller.boundingBox();
          return !!row && !!view && row.y + row.height <= view.y + view.height + 1;
        },
        { message: "the last row ends inside the list", timeout: 3000 },
      )
      .toBe(true);
  });

  test("a key typed after the list was scrolled keeps the highlighted first row in view", async ({ page }) => {
    await page.goto("/");
    await expectRendered(page);
    await settle(page);
    await page.locator("header [data-search-trigger]:visible").first().click();
    const field = page.getByRole("combobox");
    await expect(field).toBeFocused();
    const dialog = page.getByRole("dialog", { name: "Site search" });
    const options = dialog.getByRole("option");
    const scroller = dialog.locator("[data-lenis-prevent]");
    await page.keyboard.type("e");
    await expect(options.first()).toBeVisible();
    // Up from the first row wraps to the last, which scrolls the list to its end.
    await page.keyboard.press("ArrowUp");
    await expect
      .poll(() => scroller.evaluate((el) => el.scrollTop), { message: "the list scrolled to its last row" })
      .toBeGreaterThan(0);
    // A space leaves the results as they are and puts the highlight back on the first row.
    await page.keyboard.type(" ");
    const first = options.first();
    await expect(field).toHaveAttribute("aria-activedescendant", (await first.getAttribute("id")) ?? "");
    await expect
      .poll(
        async () => {
          const row = await first.boundingBox();
          const view = await scroller.boundingBox();
          return !!row && !!view && row.y >= view.y - 1 && row.y + row.height <= view.y + view.height + 1;
        },
        { message: "the highlighted row is inside the list", timeout: 3000 },
      )
      .toBe(true);
  });

  test("the search answers when opened before it has been armed", async ({ page }) => {
    // A saved-data connection never arms the palette, so only the open itself can load it.
    await page.addInitScript(() =>
      Object.defineProperty(navigator, "connection", { value: { saveData: true }, configurable: true }),
    );
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expectRendered(page);
    const armed = await page.evaluate(() =>
      performance
        .getEntriesByType("resource")
        .some((entry) => /\/(SearchDialog|search-index)-[^/]+\.js$/.test(entry.name)),
    );
    expect(armed, "the palette is still cold when it is opened").toBe(false);
    await page.locator("header [data-search-trigger]:visible").first().click();
    const field = page.getByRole("combobox");
    await expect(field).toBeFocused();
    await field.fill("psyche");
    const dialog = page.getByRole("dialog", { name: "Site search" });
    await expect(dialog.getByRole("option", { name: /Psyche/ }).first()).toBeVisible();
  });

  test("Enter and Escape that end a composition leave the search open", async ({
    page,
  }) => {
    await page.goto("/");
    await expectRendered(page);
    await settle(page);
    await page.locator("header [data-search-trigger]:visible").first().click();
    const field = page.getByRole("combobox");
    await expect(field).toBeFocused();
    await field.fill("contact");

    for (const key of ["Enter", "Escape"]) {
      for (const legacy of [false, true]) {
        await field.evaluate(
          (el, [key, legacy]) => {
            const event = new KeyboardEvent("keydown", {
              key,
              bubbles: true,
              cancelable: true,
              isComposing: !legacy,
            });
            // Safari sends the key that ends a composition after it, marked only by keyCode 229.
            if (legacy) Object.defineProperty(event, "keyCode", { value: 229 });
            el.dispatchEvent(event);
          },
          [key, legacy] as const,
        );
      }
    }
    await page.keyboard.type("s");
    await expect(field).toHaveValue("contacts");
    await expect(page).toHaveURL(/\/$/);
  });

  test("Tab stays inside the phone menu", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await expectRendered(page);
    await settle(page);
    await page.getByRole("button", { name: "Open menu" }).click();
    const menu = page.getByRole("dialog", { name: "Menu" });
    await expect(menu.getByRole("button", { name: "Close menu" })).toBeFocused();

    for (const key of ["Tab", "Shift+Tab"]) {
      for (let i = 1; i <= 16; i++) {
        await page.keyboard.press(key);
        const inside = await menu.evaluate((el) => el.contains(document.activeElement));
        expect(inside, `${key} press ${i} stays in the menu`).toBe(true);
      }
    }
  });

  test("the chosen subject goes into the mail link", async ({ page }) => {
    await page.goto("/contact");
    await expectRendered(page);
    await settle(page);
    const mail = page.locator('main a[href^="mailto:"]').first();
    const subject = async () =>
      new URL((await mail.getAttribute("href")) ?? "").searchParams.get("subject");
    expect(await subject()).toBe("Role at [company]");

    await page.getByRole("button", { name: "a role, Change what this is about" }).click();
    await page.getByRole("button", { name: "a freelance project", exact: true }).click();
    await expect.poll(subject).toBe("Freelance project: [short description]");
  });

  test("the subject list moves by keys and opens on the chosen subject", async ({ page }) => {
    await page.goto("/contact");
    await expectRendered(page);
    await settle(page);
    const list = page.getByRole("dialog", { name: "Change what this is about" });
    const option = (name: string) => list.getByRole("button", { name, exact: true });

    await page.getByRole("button", { name: "a role, Change what this is about" }).focus();
    await page.keyboard.press("Enter");
    await expect(option("a role")).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(option("a freelance project")).toBeFocused();
    await page.keyboard.press("End");
    await expect(option("something else")).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(option("a role")).toBeFocused();
    await page.keyboard.press("ArrowUp");
    await expect(option("something else")).toBeFocused();
    await page.keyboard.press("Home");
    await expect(option("a role")).toBeFocused();

    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    const trigger = page.getByRole("button", {
      name: "a freelance project, Change what this is about",
    });
    await expect(trigger).toBeFocused();
    await expect(page.locator('main a[href^="mailto:"]').first()).toHaveAttribute(
      "href",
      /subject=Freelance%20project/,
    );

    await page.keyboard.press("Enter");
    await expect(option("a freelance project")).toBeFocused();
  });

  test("the mail links work while the served html holds no address", async ({ page }) => {
    const address = /[\w.+-]+@[\w-]+\.[a-z]{2,}/i;
    for (const route of ["/", "/contact", "/privacy"]) {
      const html = await (await page.request.get(route)).text();
      expect(html, `${route} as served`).not.toMatch(address);
    }

    await page.goto("/contact");
    await expectRendered(page);
    const mail = page.locator('main a[href^="mailto:"]').first();
    const href = new URL((await mail.getAttribute("href")) ?? "");
    expect(href.pathname).toMatch(new RegExp(`^${address.source}$`, "i"));
    expect((await mail.innerText()).trim()).toBe(href.pathname);
    await expect(page.locator('footer a[href^="mailto:"]')).toHaveAttribute(
      "href",
      `mailto:${href.pathname}`,
    );
  });

  test("focus stays with the contact form through a send and the next one", async ({
    page,
  }) => {
    const posted = await contactApi(page, () => 200);
    await page.goto("/contact");
    await expectRendered(page);
    await settle(page);
    const name = page.locator('input[name="name"]');
    await fillContact(page);
    await page.locator('button[type="submit"]').focus();
    await page.keyboard.press("Enter");

    // The title takes focus, so a screen reader reads it, and Tab moves on to
    // the button for the next message.
    await expect(page.getByText("Sent.", { exact: true })).toBeFocused();
    await page.keyboard.press("Tab");
    const again = page.getByRole("button", { name: "Send another message" });
    await expect(again).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(name).toBeFocused();
    await expect(name).toHaveValue("");

    // A token carries one message, so the next one goes with a new token.
    await fillContact(page);
    await page.locator('button[type="submit"]').click();
    await expect(page.getByText("Sent.", { exact: true })).toBeFocused();
    expect(posted).toEqual(["t1", "t2"]);
  });

  test("a refused token is swapped for a new one without bothering the visitor", async ({
    page,
  }) => {
    const posted = await contactApi(page, (token) => (token === "t1" ? 403 : 200));
    await page.goto("/contact");
    await expectRendered(page);
    await settle(page);
    await fillContact(page);
    await page.locator('button[type="submit"]').click();
    await expect(page.getByText("Sent.", { exact: true })).toBeFocused();
    expect(posted).toEqual(["t1", "t2"]);
  });

  test("a filled trap says so once, and the next press sends", async ({ page }) => {
    let trapped = 0;
    await page.route("**/api/contact", (route) => {
      const json = (status: number, body: object) =>
        route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
      if (route.request().method() === "GET") return json(200, { token: "t", minAgeMs: 0, maxAgeMs: 21600000 });
      if (!route.request().postDataJSON()?.q7) return json(200, { ok: true });
      trapped += 1;
      return json(422, { error: "Not sent" });
    });
    await page.goto("/contact");
    await expectRendered(page);
    await settle(page);
    await fillContact(page);
    await page.locator('input[name="q7"]').evaluate((el: HTMLInputElement) => { el.value = "filled"; });
    await page.locator('button[type="submit"]').click();
    await expect(page.getByText("That didn't go through.", { exact: false }).first()).toBeVisible();
    await expect(page.locator('textarea[name="message"]')).toHaveValue("A short note.");
    await page.locator('button[type="submit"]').click();
    await expect(page.getByText("Sent.", { exact: true })).toBeFocused();
    expect(trapped).toBe(1);
  });

  test("a long message is refused whole, and typed text survives another page and Back", async ({ page }) => {
    const posted = await contactApi(page, () => 200);
    await page.goto("/contact");
    await expectRendered(page);
    await settle(page);
    await fillContact(page);
    const message = page.locator('textarea[name="message"]');
    await message.fill("x".repeat(5001));
    await expect(message).toHaveValue("x".repeat(5001));
    await page.locator('button[type="submit"]').click();
    await expect(message).toHaveAttribute("aria-invalid", "true");
    expect(posted).toEqual([]);
    await message.fill("Half a thought");
    await page.locator('a[href="/projects"]').first().evaluate((el: HTMLElement) => el.click());
    await expect(page).toHaveURL(/\/projects$/);
    await page.goBack();
    await expect(message).toHaveValue("Half a thought");
    await expect(page.locator('input[name="name"]')).toHaveValue("Ada");
  });

  test("a message changed after a lost answer goes with a new token", async ({ page }) => {
    // The first send is stored but its answer never arrives; a spent token stores nothing more.
    const stored: string[] = [];
    const spent = new Set<string>();
    let issued = 0;
    let posts = 0;
    await page.route("**/api/contact", (route) => {
      if (route.request().method() === "GET") {
        issued += 1;
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ token: `t${issued}`, minAgeMs: 0, maxAgeMs: 21600000 }),
        });
      }
      posts += 1;
      const { message, token } = route.request().postDataJSON();
      if (!spent.has(token)) {
        spent.add(token);
        stored.push(message);
      }
      if (posts === 1) return route.abort("connectionreset");
      return route.fulfill({ status: 200, contentType: "application/json", body: '{"ok":true}' });
    });
    await page.goto("/contact");
    await expectRendered(page);
    await settle(page);
    await fillContact(page);
    const submit = page.locator('button[type="submit"]');
    await submit.click();
    await expect(submit).toBeFocused();
    await page.locator('textarea[name="message"]').fill("A short note, corrected.");
    await submit.click();
    await expect(page.getByText("Sent.", { exact: true })).toBeFocused();
    expect(stored).toEqual(["A short note.", "A short note, corrected."]);
  });

  test("a message resent unchanged after a lost answer keeps its token", async ({ page }) => {
    let lost = false;
    const posted = await contactApi(page, () => 200);
    await page.route("**/api/contact", (route) => {
      if (route.request().method() === "POST" && !lost) {
        lost = true;
        return route.abort("connectionreset");
      }
      return route.fallback();
    });
    await page.goto("/contact");
    await expectRendered(page);
    await settle(page);
    await fillContact(page);
    const submit = page.locator('button[type="submit"]');
    await submit.click();
    await expect(submit).toBeFocused();
    await submit.click();
    await expect(page.getByText("Sent.", { exact: true })).toBeFocused();
    expect(posted).toEqual(["t1"]);
  });

  test("leaving the page while a message is sending does not let a waiting reload cut it off", async ({
    page,
  }) => {
    // A tab left open across a deploy: the German file is gone, so picking German asks for a reload.
    await page.route(/\/assets\/de-[\w-]+\.js$/, (route) =>
      route.fulfill({ status: 404, body: "" }),
    );
    const events: string[] = [];
    await page.route("**/api/contact", async (route) => {
      if (route.request().method() === "GET") {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ token: "t1", minAgeMs: 0, maxAgeMs: 21600000 }),
        });
      }
      await new Promise((resolve) => setTimeout(resolve, 3000));
      events.push("answered");
      return route.fulfill({ status: 200, contentType: "application/json", body: '{"ok":true}' });
    });
    await page.goto("/contact");
    await expectRendered(page);
    await settle(page);
    page.on("request", (request) => {
      if (request.isNavigationRequest() && request.frame() === page.mainFrame()) events.push("reload");
    });
    await fillContact(page);
    await page.locator("button:has(svg.lucide-languages):visible").first().click();
    await page.locator('[data-radix-popper-content-wrapper] button:has([lang="de"])').first().click();
    await page.keyboard.press("Escape");
    await page.locator('button[type="submit"]').click();
    await page.waitForTimeout(500);
    await page.locator('header a[href="/projects"]').first().click();
    await expect.poll(() => events.length, { timeout: 15_000 }).toBeGreaterThanOrEqual(2);
    expect(events.slice(0, 2)).toEqual(["answered", "reload"]);
  });

  for (const status of [502, 503]) {
    test(`a message nobody was told of says so, keeps the text and sends afresh (${status})`, async ({ page }) => {
      const posted = await contactApi(page, (token) => (token === "t1" ? status : 200));
      await page.goto("/contact");
      await expectRendered(page);
      await settle(page);
      await fillContact(page);
      const submit = page.locator('button[type="submit"]');
      await submit.click();
      await expect(
        page.getByText("That didn't go through. Try again, or write to me directly.").first(),
      ).toBeVisible();
      await expect(page.locator('main a[href^="mailto:"]').first()).toBeVisible();
      await expect(page.locator('textarea[name="message"]')).toHaveValue("A short note.");
      await submit.click();
      await expect(page.getByText("Sent.", { exact: true })).toBeFocused();
      expect(posted).toEqual(["t1", "t2"]);
    });
  }

  test("a full day says so and keeps the message", async ({ page }) => {
    await contactApi(page, () => 429);
    await page.goto("/contact");
    await expectRendered(page);
    await settle(page);
    await fillContact(page);
    const submit = page.locator('button[type="submit"]');
    await submit.click();
    await expect(
      page.getByText("The form is full for today, so write to me directly.").first(),
    ).toBeVisible();
    await expect(submit).toBeFocused();
    await expect(page.locator('textarea[name="message"]')).toHaveValue("A short note.");
  });
});

/**
 * Stands in for `/api/contact`: GET hands out the tokens t1, t2, and so on,
 * POST answers with the status `answer` picks for the token it carries.
 * Returns the tokens posted, in order.
 */
async function contactApi(page: Page, answer: (token: string) => number) {
  const posted: string[] = [];
  let issued = 0;
  await page.route("**/api/contact", (route) => {
    if (route.request().method() === "GET") {
      issued += 1;
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ token: `t${issued}`, minAgeMs: 0, maxAgeMs: 21600000 }),
      });
    }
    const token = String(route.request().postDataJSON()?.token);
    posted.push(token);
    const status = answer(token);
    return route.fulfill({
      status,
      contentType: "application/json",
      body: status === 200 ? '{"ok":true}' : '{"error":"refused"}',
    });
  });
  return posted;
}

async function fillContact(page: Page) {
  await page.locator('input[name="name"]').fill("Ada");
  await page.locator('input[name="email"]').fill("ada@example.org");
  await page.locator('textarea[name="message"]').fill("A short note.");
}

/** Opens a project page and brings one of its story demos into view. */
async function openDemo(page: Page, path: string, label: string) {
  await page.goto(path);
  await expectRendered(page);
  await settle(page);
  const demo = page.getByRole("figure", { name: label });
  await demo.scrollIntoViewIfNeeded();
  await expect(demo).toBeVisible();
  return demo;
}

const holdsFocus = (demo: Locator) =>
  demo.evaluate((el) => el.contains(document.activeElement));

/**
 * A demo button that a press removes or turns off must hand the focus to a
 * control in the same demo, or a keyboard user starts again from the top.
 */
test.describe("story demos by keyboard", () => {
  for (const width of [1440, 390]) {
    test.describe(`at ${width} px`, () => {
      test.use({ viewport: { width, height: width > 600 ? 900 : 844 } });

      test("Entropy's Draw keeps the focus through its run", async ({ page }) => {
        const demo = await openDemo(
          page,
          "/projects/entropy",
          "Random characters picked by modulo and by rejection sampling, side by side",
        );
        // It draws once by itself when it comes into view.
        const again = demo.getByRole("button", { name: "Draw again" });
        await expect(again).toBeVisible();
        await again.focus();
        await page.keyboard.press("Enter");
        await expect(again).toBeHidden();
        expect(await holdsFocus(demo)).toBe(true);
        await expect(again).toBeFocused();
      });

      test("Inkling's grades and Reset leave the focus on the card", async ({ page }) => {
        const demo = await openDemo(
          page,
          "/projects/inkling",
          "An Inkling flashcard scheduled by FSRS-6, review by review",
        );
        const card = demo.getByRole("button", { name: /^Proteins are built/ });
        const answer = demo.getByText("ribosomes", { exact: true });
        await card.focus();
        await page.keyboard.press("Space");
        await expect(answer).toBeVisible();

        await demo.getByRole("button", { name: /^Good/ }).focus();
        await page.keyboard.press("Enter");
        await expect(card).toBeFocused();
        await expect(answer).toBeHidden();

        // Space shows the next answer instead of scrolling the page.
        await scrollAtRest(page);
        const scrolled = await page.evaluate(() => window.scrollY);
        await page.keyboard.press("Space");
        await expect(answer).toBeVisible();
        await scrollAtRest(page);
        expect(await page.evaluate(() => window.scrollY)).toBe(scrolled);
        await page.keyboard.press("3");
        await expect(card).toBeFocused();

        const reset = demo.getByRole("button", { name: "Reset" });
        await reset.focus();
        await page.keyboard.press("Enter");
        await expect(reset).toBeHidden();
        await expect(card).toBeFocused();
      });

      test("Oxidize's Cancel hands the focus to Remove completely", async ({ page }) => {
        const demo = await openDemo(
          page,
          "/projects/oxidize",
          "Oxidize removing a program completely into a backup, and Undo restoring it",
        );
        const remove = demo.getByRole("button", { name: "Remove completely", exact: true });
        const cancel = demo.getByRole("button", { name: "Cancel", exact: true });
        await remove.focus();
        await page.keyboard.press("Enter");
        await expect(cancel).toBeVisible();
        await cancel.focus();
        await page.keyboard.press("Enter");
        await expect(cancel).toBeHidden();
        await expect(remove).toBeFocused();
      });

      test("Mochi's Start hands the keys to the desktop and Reset keeps its button", async ({
        page,
      }) => {
        const demo = await openDemo(
          page,
          "/projects/mochi",
          "Mochi tiling floating windows and moving focus between them",
        );
        await demo.getByRole("button", { name: "Start", exact: true }).focus();
        await page.keyboard.press("Enter");
        await expect(demo.getByRole("application")).toBeFocused();

        const status = demo.getByText(/has the focus\.$/).first();
        const before = await status.textContent();
        await page.keyboard.press("ArrowRight");
        await expect(status).not.toHaveText(before ?? "");

        await demo.getByRole("button", { name: "Reset", exact: true }).focus();
        await page.keyboard.press("Enter");
        await expect(demo.getByRole("button", { name: "Start", exact: true })).toBeFocused();
      });
    });
  }
});

test.describe("diagnostics", () => {
  test("/diag measures, stays out of search and sends nothing without an endpoint", async ({
    page,
  }) => {
    test.slow();
    const errors = watchErrors(page);
    const posts: string[] = [];
    page.on("request", (request) => {
      if (request.method() === "POST") posts.push(request.url());
    });
    const response = await page.goto("/diag");
    expect(response?.status()).toBe(200);
    expect(response?.headers()["x-robots-tag"]).toBe("noindex, nofollow");
    // The prerendered document says noindex before any script runs, and so
    // does every robots tag the app adds once it has.
    expect(await response?.text()).toMatch(/name="robots"\s+content="noindex, nofollow"/);
    await expectRendered(page);
    const robots = await page
      .locator('meta[name="robots"], meta[name="googlebot"]')
      .evaluateAll((tags) => tags.map((tag) => tag.getAttribute("content") ?? ""));
    expect(robots.length).toBeGreaterThan(0);
    for (const content of robots) expect(content).toMatch(/^noindex, nofollow/);

    // Locators reach into the panel's open shadow root.
    const panel = page.locator("[data-diag-panel]");
    await expect(panel).toBeAttached({ timeout: 10_000 });
    const send = panel.locator("button.primary");
    await expect(send).toBeVisible({ timeout: 40_000 });
    await expect(send).toBeFocused();
    expect(await seriousViolations(page), "axe, the panel's result").toEqual([]);
    await send.click();
    await expect(panel.locator('p[role="status"]')).toContainText(
      "No address for reports is set up",
    );
    await expect(send).toBeEnabled();
    expect(posts).toEqual([]);

    await page.keyboard.press("Escape");
    await expect(panel).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Open the panel again" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Open the panel again" })).toBeFocused();
    expect(errors).toEqual([]);
  });
});

test.describe("contributions calendar", () => {
  test("a failed refresh keeps the calendar on screen and the focus in it", async ({ page }) => {
    const days = Array.from({ length: 7 }, (_, i) => ({
      color: "#000",
      contributionCount: i,
      date: `2026-12-${20 + i}`,
      weekday: i,
    }));
    let calls = 0;
    await page.route("**/api/github-contributions**", (route) => {
      calls += 1;
      return calls === 1
        ? route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({ total: 21, weeks: [{ contributionDays: days }], recentCommits: [] }),
          })
        : route.fulfill({ status: 500, contentType: "application/json", body: '{"error":"upstream"}' });
    });
    await page.clock.install();
    await page.goto("/about");
    await expectRendered(page);
    const count = page.locator("h2", { hasText: "21" });
    await count.scrollIntoViewIfNeeded();
    await expect(count).toBeVisible();
    const day = page.locator("[data-cell]").first();
    await day.focus();
    // An hour later the data is stale and coming back to the tab refreshes it.
    await page.clock.fastForward("01:01:00");
    await page.evaluate(() => window.dispatchEvent(new Event("visibilitychange")));
    await expect.poll(() => calls).toBe(2);
    await page.clock.runFor(2000);
    await expect(count).toBeVisible();
    await expect(day).toBeFocused();
  });
});

test.describe("print", () => {
  test("a project page prints its whole story, not only the first screen", async ({ page }) => {
    await page.goto([...PROJECT_TITLES.keys()][0]);
    await expectRendered(page);
    await settle(page);
    // The story arrives in its own chunk; without it there is nothing below the fold to check.
    await expect(page.locator('main section[id^="story-"]').first()).toBeAttached();
    await page.emulateMedia({ media: "print" });
    // Text under a scroll reveal that never ran stays invisible on paper.
    const unseen = await page.evaluate(
      () =>
        [...document.querySelectorAll("main h1, main h2, main h3, main p")].filter((el) => {
          for (let e: Element | null = el; e; e = e.parentElement) {
            if (getComputedStyle(e).opacity === "0") return true;
          }
          return false;
        }).length,
    );
    expect(unseen).toBe(0);
  });
});

test.describe("print in the dark theme", () => {
  test("a project page prints dark text, not the night colours", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("theme", "dark"));
    await page.goto([...PROJECT_TITLES.keys()][0]);
    await expectRendered(page);
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);
    await page.emulateMedia({ media: "print" });
    const [r, g, b] = (
      await page.locator("main h1").first().evaluate((el) => getComputedStyle(el).color)
    )
      .match(/\d+/g)!
      .map(Number);
    expect((r + g + b) / 3).toBeLessThan(128);
  });
});
