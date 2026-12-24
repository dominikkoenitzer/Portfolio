import { expect, test } from "@playwright/test";

/** Stands in for a counter script: takes the page's filter from the queue and reports the address through it. */
const counter = (name: "va" | "si", endpoint: string) => `(() => {
  let filter = (event) => event;
  const count = () => {
    const event = filter({ type: 'pageview', url: location.href });
    if (event) fetch('${endpoint}', { method: 'POST', body: event.url });
  };
  const take = (kind, value) => { if (kind === 'beforeSend') filter = value; };
  (window.${name}q || []).forEach(([kind, value]) => take(kind, value));
  window.${name} = take;
  count();
  const push = history.pushState.bind(history);
  history.pushState = (...args) => { push(...args); count(); };
})();`;

for (const [name, queue, folder] of [
  ["page counter", "va", "insights"],
  ["speed counter", "si", "speed-insights"],
] as const) {
  test(`the ${name} never gets the search text`, async ({ page, baseURL }) => {
    const sent: { url: string | null; from: string }[] = [];
    await page.route(`**/_vercel/${folder}/**`, (route) => {
      const request = route.request();
      if (request.method() === "POST") {
        sent.push({ url: request.postData(), from: request.headers().referer ?? "" });
        return route.fulfill({ status: 204 });
      }
      return route.fulfill({ contentType: "text/javascript", body: counter(queue, `/_vercel/${folder}/view`) });
    });

    await page.goto("/projects?q=zephyr");
    await expect(page.getByRole("textbox")).toHaveValue("zephyr");
    await expect.poll(() => sent.length).toBe(1);
    await page.locator('main a[href="/projects/zephyr"]').first().click();
    await expect(page).toHaveURL(/\/projects\/zephyr$/);
    await expect.poll(() => sent.length).toBe(2);

    expect(sent.map(({ url }) => url)).toEqual([`${baseURL}/projects`, `${baseURL}/projects/zephyr`]);
    expect(sent.filter(({ from }) => from.includes("?"))).toEqual([]);
  });
}
