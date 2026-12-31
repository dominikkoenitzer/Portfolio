// @ts-expect-error The app tsconfig has no Node types; vitest runs this file in Node.
import { readFileSync } from "node:fs";
// @ts-expect-error As above.
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// Not "?raw": Vitest hands out every stylesheet empty.
const css: string = readFileSync(fileURLToPath(new URL("../index.css", import.meta.url)), "utf8");

type Hsl = [number, number, number];

function block(selector: string): string {
  const start = css.indexOf(`${selector} {`);
  return css.slice(start, css.indexOf("\n  }", start));
}

function token(source: string, name: string): Hsl {
  const m = source.match(new RegExp(`--${name}:\\s*([\\d.]+)\\s+([\\d.]+)%\\s+([\\d.]+)%;`));
  if (!m) throw new Error(`no --${name}`);
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

function luminance([h, s, l]: Hsl): number {
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
  const channel = (n: number) => {
    const k = (n + h / 30) % 12;
    const c = l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(8) + 0.0722 * channel(4);
}

function contrast(a: Hsl, b: Hsl): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe("error toast text", () => {
  it("clears AA on the dark theme's destructive fill", () => {
    const dark = block(".dark");
    expect(contrast(token(dark, "destructive-foreground"), token(dark, "destructive"))).toBeGreaterThanOrEqual(4.5);
  });
});
