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
// @ts-expect-error As above.
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("../..", import.meta.url));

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

type Setup = { inTemp: boolean | "broken"; beside: boolean };

/** Runs a copy of the script under bun with its own temp folder, the fonts there and fakes where `setup` puts them. */
function start({ inTemp, beside }: Setup) {
  dir = mkdtempSync(join(tmpdir(), "gen-og-"));
  const temp = join(dir, "tmp");
  mkdirSync(join(temp, "og-fonts"), { recursive: true });
  for (const font of ["KaiseiDecol-Bold", "Geist-Regular", "Geist-Medium", "Geist-SemiBold"]) {
    writeFileSync(join(temp, "og-fonts", `${font}.ttf`), "");
  }
  if (inTemp) fakes(join(temp, "resvg/node_modules"), "temp");
  if (inTemp === "broken") {
    writeFileSync(
      join(temp, "resvg/node_modules/@resvg/resvg-js/index.js"),
      'throw new Error("the resvg in the temp folder is broken");\n',
    );
  }
  if (beside) fakes(join(dir, "node_modules"), "bare");
  cpSync(join(root, "scripts/gen-og.ts"), join(dir, "scripts/gen-og.ts"));
  return spawnSync("bun", ["scripts/gen-og.ts"], {
    cwd: dir,
    // Windows reads TEMP, the rest TMPDIR.
    env: { ...env, TMPDIR: temp, TEMP: temp },
    encoding: "utf8",
  });
}

/** Returns the home card, which says whether the temp folder or the bare name was loaded. */
function run(setup: Setup) {
  expect(start(setup).status).toBe(0);
  return readFileSync(join(dir, "public/og-image.png"), "utf8");
}

afterEach(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
  dir = "";
});

describe("gen-og", () => {
  // Under bun a bare name with no node_modules resolves from bun's global cache, where sharp never finishes a card.
  it("loads the modules in the temp folder before the bare name", () => {
    expect(run({ inTemp: true, beside: true })).toBe("temp");
  });

  it("loads the modules by bare name when the temp folder has none", () => {
    expect(run({ inTemp: false, beside: true })).toBe("bare");
  });

  it("stops with the error of a broken module in the temp folder", () => {
    const result = start({ inTemp: "broken", beside: true });
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("the resvg in the temp folder is broken");
  });
});
