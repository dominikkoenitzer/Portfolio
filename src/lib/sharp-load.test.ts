// @ts-expect-error The app tsconfig has no Node types; vitest runs this file in Node.
import { spawnSync } from "node:child_process";
// @ts-expect-error As above.
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
// @ts-expect-error As above.
import { tmpdir } from "node:os";
// @ts-expect-error As above.
import { join } from "node:path";
// @ts-expect-error As above.
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("../..", import.meta.url));

/** A stand-in for sharp: every picture is 2000 px wide and every output is one byte. */
const sharpStandIn = (settle: string) => `const { writeFileSync } = require("node:fs");
const settle = ${settle};
module.exports = () => {
  const p = {
    metadata: () => settle(() => ({ width: 2000 })),
    toBuffer: () => settle(() => Buffer.from("x")),
    toFile: (file) => settle(() => (writeFileSync(file, "x"), {})),
  };
  for (const step of ["resize", "sharpen", "flatten", "jpeg", "avif", "webp", "removeAlpha", "raw"]) p[step] = () => p;
  return p;
};
`;
const WORKS = "(value) => Promise.resolve().then(value)";
// Like the wasm build bun finds in its global cache: the call never settles and the process stays up.
const STALLS = "() => new Promise(() => setInterval(() => {}, 1000))";

const PROJECTS = `export const PROJECT_CARD_WIDTH = 800;
export const PROJECT_MEDIUM_WIDTH = 1600;
export const pictureWidth = () => 2000;
export const cardImageSrc = (image) => image.replace(".jpg", "-card.jpg");
export const mediumImageSrc = (image) => image.replace(".jpg", "-1600.jpg");
export const avifImageSrc = (image) => image.replace(".jpg", ".avif");
export const mediumAvifSrc = (image) => image.replace(".jpg", "-1600.avif");
export const PORTFOLIO_PROJECTS = [{ slug: "a", image: "/projects/a.jpg", imageWidth: 2000 }];
`;

let dir = "";

const BARE = "node_modules/sharp";
const TEMP = "tmp/resvg/node_modules/sharp";

/**
 * Runs a copy of `script` under bun with each sharp in `copies` at its place, by default a stalling sharp on the
 * bare name and a working one in the temp folder.
 */
function start(
  script: string,
  args: string[],
  copies: Record<string, string> = { [BARE]: sharpStandIn(STALLS), [TEMP]: sharpStandIn(WORKS) },
) {
  dir = mkdtempSync(join(tmpdir(), "sharp-load-"));
  mkdirSync(join(dir, "scripts"));
  cpSync(join(root, "scripts", script), join(dir, "scripts", script));
  for (const [where, source] of Object.entries(copies)) {
    mkdirSync(join(dir, where), { recursive: true });
    writeFileSync(join(dir, where, "package.json"), '{ "name": "sharp", "main": "index.js" }');
    writeFileSync(join(dir, where, "index.js"), source);
  }
  mkdirSync(join(dir, "src/constants/projects"), { recursive: true });
  writeFileSync(join(dir, "src/constants/projects/index.ts"), PROJECTS);
  mkdirSync(join(dir, "public/projects"), { recursive: true });
  writeFileSync(join(dir, "public/projects/a.jpg"), "x");
  return spawnSync("bun", [join("scripts", script), ...args], {
    cwd: dir,
    encoding: "utf8",
    // Windows reads TEMP, the rest TMPDIR.
    // @ts-expect-error As above.
    env: { ...process.env, TMPDIR: join(dir, "tmp"), TEMP: join(dir, "tmp") },
    timeout: 10_000,
  });
}

const run = (script: string, ...args: string[]) => start(script, args).status;

afterEach(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
  dir = "";
});

describe("image scripts load sharp from the temp folder first", () => {
  it("gen-card-images finishes and writes the card copies", () => {
    expect(run("gen-card-images.ts")).toBe(0);
    for (const file of ["a-card.jpg", "a-card.avif", "a-1600.avif", "a-1600.jpg"]) {
      expect(existsSync(join(dir, "public/projects", file))).toBe(true);
    }
  }, 20_000);

  it("gen-story-stills finishes and writes every size", () => {
    expect(run("gen-story-stills.ts", "still=capture.png")).toBe(0);
    for (const width of [640, 960, 1280, 1920]) {
      for (const ext of ["avif", "webp", "jpg"]) {
        expect(existsSync(join(dir, "public/projects/e", `still-${width}.${ext}`))).toBe(true);
      }
    }
  }, 20_000);

  const SCRIPTS = [
    ["gen-card-images.ts", [], "public/projects/a-card.jpg"],
    ["gen-story-stills.ts", ["still=capture.png"], "public/projects/e/still-640.jpg"],
  ] as const;

  it.each(SCRIPTS)("%s falls back to the bare name when the temp folder holds no sharp", (script, args, output) => {
    expect(start(script, [...args], { [BARE]: sharpStandIn(WORKS) }).status).toBe(0);
    expect(existsSync(join(dir, output))).toBe(true);
  }, 20_000);

  it.each(SCRIPTS)("%s stops with the error of a broken sharp in the temp folder", (script, args) => {
    const result = start(script, [...args], {
      [BARE]: sharpStandIn(WORKS),
      [TEMP]: 'throw new Error("the sharp in the temp folder is broken");',
    });
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("the sharp in the temp folder is broken");
  }, 20_000);
});
