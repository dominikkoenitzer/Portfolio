// @ts-expect-error The app tsconfig has no Node types; vitest runs this file in Node.
import { spawnSync } from "node:child_process";
// @ts-expect-error As above.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
// @ts-expect-error As above.
import { tmpdir } from "node:os";
// @ts-expect-error As above.
import { join } from "node:path";
// @ts-expect-error As above.
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("../..", import.meta.url));
const script = join(root, "scripts/validate-jsonld.ts");
const html = readFileSync(join(root, "index.html"), "utf8");

let dir = "";

/** Runs the check in a folder whose index.html is `page`. */
function check(page: string) {
  dir = mkdtempSync(join(tmpdir(), "jsonld-"));
  writeFileSync(join(dir, "index.html"), page);
  return spawnSync("bun", [script], { cwd: dir, encoding: "utf8" }).status;
}

afterEach(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
  dir = "";
});

describe("validate-jsonld", () => {
  it("passes the index.html in the repository", () => {
    expect(check(html)).toBe(0);
  });

  it("fails a block that is not JSON", () => {
    expect(check(html.replace('"@type": "WebSite",', '"@type": "WebSite",,'))).toBe(1);
  });

  it("fails a block without @type", () => {
    expect(check(html.replace('"@type": "WebSite",', ""))).toBe(1);
  });

  it("fails a block without @context", () => {
    const page = html.replace(
      '{\n      "@context": "https://schema.org",\n      "@type": "WebSite",',
      '{\n      "@type": "WebSite",',
    );
    expect(page).not.toBe(html);
    expect(check(page)).toBe(1);
  });

  it("fails a page with no structured data", () => {
    expect(check(html.replaceAll('type="application/ld+json"', 'type="text/plain"'))).toBe(1);
  });
});
