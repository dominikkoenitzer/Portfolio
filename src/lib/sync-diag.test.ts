// @ts-expect-error The app tsconfig has no Node types; vitest runs this file in Node.
import { execFileSync, spawnSync } from "node:child_process";
// @ts-expect-error As above.
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
// @ts-expect-error As above.
import { tmpdir } from "node:os";
// @ts-expect-error As above.
import { join } from "node:path";
// @ts-expect-error As above.
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("../..", import.meta.url));

let dir = "";

/** A copy of the script and the vendored panel, so a test can change the copy. */
function copy() {
  dir = mkdtempSync(join(tmpdir(), "sync-diag-"));
  cpSync(join(root, "scripts/sync-diag.mjs"), join(dir, "scripts/sync-diag.mjs"));
  cpSync(join(root, "src/vendor/diag"), join(dir, "src/vendor/diag"), { recursive: true });
  return dir;
}

const check = () =>
  spawnSync("node", [join(dir, "scripts/sync-diag.mjs"), "--check"], { encoding: "utf8" })
    .status;

afterEach(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
  dir = "";
});

describe("sync-diag --check", () => {
  it("passes the vendored copy in the repository", () => {
    copy();
    expect(check()).toBe(0);
  });

  it("fails a script in the vendored folder that upstream.json does not list", () => {
    writeFileSync(join(copy(), "src/vendor/diag/extra.js"), "export const x = 1;\n");
    expect(check()).toBe(1);
  });

  it("passes after a sync in which upstream dropped a file", () => {
    copy();
    const upstream = join(dir, "upstream");
    const git = (...args: string[]) =>
      execFileSync("git", ["-C", upstream, "-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...args]);
    mkdirSync(join(upstream, "src/client"), { recursive: true });
    git("init", "-q");
    writeFileSync(join(upstream, "src/client/kept.js"), "export const a = 1;\n");
    writeFileSync(join(upstream, "src/client/dropped.js"), "export const b = 1;\n");
    git("add", "-A");
    git("commit", "-qm", "one");
    const sync = () =>
      spawnSync("node", [join(dir, "scripts/sync-diag.mjs"), upstream], { encoding: "utf8" }).status;
    expect(sync()).toBe(0);
    git("rm", "-q", "src/client/dropped.js");
    git("commit", "-qm", "two");
    expect(sync()).toBe(0);
    expect(existsSync(join(dir, "src/vendor/diag/dropped.js"))).toBe(false);
    expect(check()).toBe(0);
  });

  it("fails a vendored file changed by hand", () => {
    const file = join(copy(), "src/vendor/diag/report.js");
    writeFileSync(file, `${readFileSync(file, "utf8")}// local edit\n`);
    expect(check()).toBe(1);
  });
});
