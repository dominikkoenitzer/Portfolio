// @ts-expect-error The app tsconfig has no Node types; vitest runs this file in Node.
import { readFileSync } from "node:fs";
// @ts-expect-error As above.
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const read = (file: string) =>
  readFileSync(fileURLToPath(new URL(file, import.meta.url)), "utf8");

describe("the aurora's WebGL gate", () => {
  it("mounts the aurora only where its GLSL ES 3.00 shaders compile", () => {
    expect(read("./Aurora.tsx")).toContain("#version 300 es");
    const layout = read("../layout/PageLayout.tsx");
    expect(layout).not.toMatch(/setShowVeil\(canDrawWebGL\(\)\)/);
    expect(layout).toMatch(/setShowVeil\(canDrawWebGL2\(\)\)/);
  });
});
