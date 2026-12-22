// @ts-expect-error The app tsconfig has no Node types; vitest runs this file in Node.
import { spawnSync } from "node:child_process";
// @ts-expect-error As above.
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
// @ts-expect-error As above.
import { tmpdir } from "node:os";
// @ts-expect-error As above.
import { join } from "node:path";
// @ts-expect-error As above.
import { env } from "node:process";
import { afterEach, describe, expect, it } from "vitest";

const root = decodeURIComponent(new URL("../..", import.meta.url).pathname);

let dir = "";

/** Stand-ins for resvg and sharp whose every card is the word `from`. */
function fakes(modules: string, from: string) {
  mkdirSync(join(modules, "@resvg/resvg-js"), { recursive: true });
  writeFileSync(
    join(modules, "@resvg/resvg-js/index.js"),
    "exports.Resvg = class { render() { return { asPng: () => Buffer.alloc(0) }; } };\n",
  );
  mkdirSync(join(modules, "sharp"), { recursive: true });
  writeFileSync(
    join(modules, "sharp/index.js"),
    `module.exports = () => ({ png() { return this; }, toBuffer: async () => Buffer.from(${JSON.stringify(from)}) });\n`,
  );
}

/**
 * Runs a copy of the script under bun with its own temp folder and the fonts
 * already there. `inTemp` and `beside` put fake modules in the temp folder and
 * in a node_modules next to the copy, where the bare name finds them. Returns
 * the home card, which says which of the two was loaded.
 */
function run({ inTemp, beside }: { inTemp: boolean; beside: boolean }) {
  dir = mkdtempSync(join(tmpdir(), "gen-og-"));
  const temp = join(dir, "tmp");
  mkdirSync(join(temp, "og-fonts"), { recursive: true });
  for (const font of ["KaiseiDecol-Bold", "Geist-Regular", "Geist-Medium", "Geist-SemiBold"]) {
    writeFileSync(join(temp, "og-fonts", `${font}.ttf`), "");
  }
  if (inTemp) fakes(join(temp, "resvg/node_modules"), "temp");
  if (beside) fakes(join(dir, "node_modules"), "bare");
  cpSync(join(root, "scripts/gen-og.ts"), join(dir, "scripts/gen-og.ts"));
  const { status } = spawnSync("bun", ["scripts/gen-og.ts"], {
    cwd: dir,
    env: { ...env, TMPDIR: temp },
    encoding: "utf8",
  });
  expect(status).toBe(0);
  return readFileSync(join(dir, "public/og-image.png"), "utf8");
}

afterEach(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
  dir = "";
});

describe("gen-og", () => {
  // Under bun a bare name with no node_modules resolves from bun's global
  // cache, where sharp is a wasm build that never finishes a card.
  it("loads the modules in the temp folder before the bare name", () => {
    expect(run({ inTemp: true, beside: true })).toBe("temp");
  });

  it("loads the modules by bare name when the temp folder has none", () => {
    expect(run({ inTemp: false, beside: true })).toBe("bare");
  });
});
