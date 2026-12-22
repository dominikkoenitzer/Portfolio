import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

/**
 * Browser gate over the built site: every route in Chromium, Firefox and
 * WebKit, served from `dist` by scripts/serve-dist.mjs with the production
 * headers. Install the browsers once with `npx playwright install`, run
 * `bun run build`, then `bun run test:e2e`.
 *
 * Visual baselines are rendered on the Linux runner only (see
 * e2e/visual.spec.ts); on any other system that spec is skipped.
 */

const PORT = Number(process.env.E2E_PORT ?? 4317);
const BASE_URL = `http://127.0.0.1:${PORT}`;

// On a Windows PC where a plain headless Chromium walks into a Windows
// credential prompt, E2E_CHROME points at an installed build that starts with
// these flags instead. CI and every other machine use Playwright's own
// Chromium.
const LOCAL_CHROME = process.env.E2E_CHROME;
const chromiumLaunch =
  process.platform === "win32" && LOCAL_CHROME && existsSync(LOCAL_CHROME)
    ? {
        executablePath: LOCAL_CHROME,
        args: [
          "--password-store=basic",
          "--use-mock-keychain",
          "--auth-server-allowlist=_none_",
          "--auth-negotiate-delegate-allowlist=_none_",
          "--disable-features=PasswordManagerOnboarding,BiometricAuthenticationForFilling,BiometricAuthenticationInSettings",
          "--use-angle=swiftshader",
          "--enable-unsafe-swiftshader",
          "--no-sandbox",
          "--block-new-web-contents",
        ],
      }
    : {
        // Software WebGL on GPU-less runners, and text drawn the same way on
        // every run so the snapshots compare glyph for glyph.
        args: [
          "--use-angle=swiftshader",
          "--enable-unsafe-swiftshader",
          "--font-render-hinting=none",
          "--disable-lcd-text",
        ],
      };

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  expect: {
    timeout: 10_000,
    toHaveScreenshot: { maxDiffPixelRatio: 0.002, animations: "disabled" },
  },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // A retry shows whether a failure repeats; a test that only passes on its
  // retry still fails the run.
  retries: process.env.CI ? 1 : 0,
  failOnFlakyTests: !!process.env.CI,
  workers: process.env.CI ? 2 : 3,
  reporter: process.env.CI
    ? [["list"], ["html", { open: "never" }], ["github"]]
    : [["list"]],
  snapshotPathTemplate:
    "{testDir}/__screenshots__/{projectName}/{arg}{-snapshotSuffix}{ext}",
  use: {
    baseURL: BASE_URL,
    trace: process.env.CI ? "retain-on-failure" : "off",
    screenshot: "off",
    colorScheme: "light",
    locale: "en-GB",
    timezoneId: "Europe/Zurich",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 900 },
        launchOptions: chromiumLaunch,
      },
    },
    {
      name: "firefox",
      use: {
        ...devices["Desktop Firefox"],
        viewport: { width: 1440, height: 900 },
        // The site sends Cross-Origin-Opener-Policy: same-origin, so a fresh
        // page's first navigation (from about:blank) swaps the browsing
        // context into a new process. Now and then the driver loses that
        // navigation's commit event and page.goto waits until the test times
        // out, although the page loaded. Without the swap the event always
        // arrives; the opener policy itself has nothing to show in these tests.
        launchOptions: {
          firefoxUserPrefs: {
            "browser.tabs.remote.useCrossOriginOpenerPolicy": false,
          },
        },
      },
    },
    {
      name: "webkit",
      use: {
        ...devices["Desktop Safari"],
        viewport: { width: 1440, height: 900 },
      },
    },
  ],
  webServer: {
    command: `node scripts/serve-dist.mjs --port ${PORT}`,
    url: `${BASE_URL}/`,
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
