// @ts-expect-error The app tsconfig has no Node types; vitest runs this file in Node.
import { spawnSync } from "node:child_process";
// @ts-expect-error As above.
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
// @ts-expect-error As above.
import { tmpdir } from "node:os";
// @ts-expect-error As above.
import { join } from "node:path";
// @ts-expect-error As above.
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("../..", import.meta.url));
const script = join(root, "scripts/check-sitemap.ts");
const sitemap = readFileSync(join(root, "public/sitemap.xml"), "utf8");
const base = "https://portfolio-izanagi.vercel.app";

let dir = "";

/** Runs the check in a copy of the files it reads, with `xml` as the sitemap and without `leaveOut`. */
function check(xml: string, leaveOut = "") {
  dir = mkdtempSync(join(tmpdir(), "sitemap-"));
  for (const file of [
    "src/components/AnimatedRoutes.tsx",
    "src/constants/projects/index.ts",
    "public/cv/curriculum-vitae.html",
    "public/cv/lebenslauf.html",
  ].filter((f) => f !== leaveOut)) {
    mkdirSync(join(dir, file, ".."), { recursive: true });
    cpSync(join(root, file), join(dir, file));
  }
  writeFileSync(join(dir, "public/sitemap.xml"), xml);
  return spawnSync("bun", [script], { cwd: dir, encoding: "utf8" }).status;
}

afterEach(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
  dir = "";
});

describe("check-sitemap", () => {
  it("passes the sitemap in the repository", () => {
    expect(check(sitemap)).toBe(0);
  });

  it("fails a route listed with a trailing slash, which redirects", () => {
    expect(check(sitemap.replace(`<loc>${base}/about</loc>`, `<loc>${base}/about/</loc>`))).toBe(1);
  });

  it("fails an entry on another origin", () => {
    const extra = `<url><loc>http://portfolio-izanagi.vercel.app/about</loc></url>\n</urlset>`;
    expect(check(sitemap.replace("</urlset>", extra))).toBe(1);
  });

  it("fails a route missing from the sitemap", () => {
    expect(check(sitemap.replace(`<loc>${base}/about</loc>`, ""))).toBe(1);
  });

  it("fails a project missing from the sitemap", () => {
    expect(check(sitemap.replace(`<loc>${base}/projects/zephyr</loc>`, ""))).toBe(1);
  });

  it("fails a listed CV file that does not exist", () => {
    expect(check(sitemap, "public/cv/lebenslauf.html")).toBe(1);
  });
});
