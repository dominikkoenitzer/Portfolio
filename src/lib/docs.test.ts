// @ts-expect-error The app tsconfig has no Node types; vitest runs this file in Node.
import { existsSync, readdirSync, readFileSync } from "node:fs";
// @ts-expect-error As above.
import { join } from "node:path";
// @ts-expect-error As above.
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("../..", import.meta.url));
const read = (file: string) => readFileSync(join(root, file), "utf8");

const scripts: Record<string, string> = JSON.parse(read("package.json")).scripts;
const docs = ["README.md", "CONTRIBUTING.md", ".github/PULL_REQUEST_TEMPLATE.md"];

/** The `bun run` steps of the verify job, the gates every run of CI must pass. */
const verifySteps = () => {
  const ci = read(".github/workflows/ci.yml");
  const job = ci.slice(ci.indexOf("\n  verify:"), ci.indexOf("\n  build:"));
  return [...job.matchAll(/run: bun run (\S+)/g)].map((m) => m[1]);
};

/** The events under `on:` in ci.yml, with the words a document uses for each. */
const TRIGGER_WORDS: Record<string, string> = {
  push: "push to `main`",
  pull_request: "PR",
  schedule: "on a schedule",
  workflow_dispatch: "by hand",
};
const triggers = () => {
  const ci = read(".github/workflows/ci.yml");
  const on = ci.slice(ci.indexOf("\non:\n"), ci.search(/\n(?!on:)\w[\w-]*:/));
  return [...on.matchAll(/^ {2}(\w+):/gm)].map((m) => m[1]);
};

/** The names in the LOCAL_API_ROUTES list of vite.config.ts. */
const localApiRoutes = () => {
  const list = read("vite.config.ts").match(/const LOCAL_API_ROUTES = \[([\s\S]*?)\] as const;/)?.[1];
  return [...(list ?? "").matchAll(/"([^"]+)"/g)].map((m) => m[1]);
};

describe("the documents and the code", () => {
  it.each(docs)("%s only names scripts package.json has", (file) => {
    const named = [...read(file).matchAll(/bun run ([\w:-]+)/g)].map((m) => m[1]);
    expect(named.length).toBeGreaterThan(0);
    for (const name of named) expect(Object.keys(scripts)).toContain(name);
  });

  it.each(docs)("%s gives the port the dev and preview scripts use", (file) => {
    const port = scripts.dev.match(/--port (\d+)/)?.[1];
    expect(scripts.preview).toContain(`--port ${port}`);
    for (const m of read(file).matchAll(/port \**(\d+)|localhost:(\d+)/g)) {
      expect(m[1] ?? m[2]).toBe(port);
    }
  });

  it("every path in the README's project structure exists", () => {
    const readme = read("README.md");
    const table = readme.slice(readme.indexOf("## Project structure"), readme.indexOf("## Contributing"));
    const paths = [...table.matchAll(/^\| `([^`]+)` \|/gm)].map((m) => m[1]);
    expect(paths.length).toBeGreaterThan(0);
    for (const path of paths) expect(existsSync(join(root, path)), path).toBe(true);
  });

  it.each(["README.md", "CONTRIBUTING.md"])("%s names every gate the verify job runs", (file) => {
    const doc = read(file);
    const steps = verifySteps();
    expect(steps.length).toBeGreaterThan(0);
    for (const step of steps) expect(doc.includes(`\`${step}\``) || doc.includes(`\`bun run ${step}\``), step).toBe(true);
  });

  it.each(["README.md", "CONTRIBUTING.md"])("%s names every event that starts CI", (file) => {
    const sentence = read(file)
      .replace(/\n> ?/g, "\n")
      .split(/\n\s*\n/)
      .find((p) => p.includes("CI runs"))
      ?.replace(/\s+/g, " ");
    expect(sentence).toBeDefined();
    const events = triggers();
    expect(events.length).toBeGreaterThan(0);
    for (const event of events) expect(TRIGGER_WORDS[event], `no words for ${event}`).toBeDefined();
    for (const [event, words] of Object.entries(TRIGGER_WORDS)) {
      expect(sentence?.includes(words), event).toBe(events.includes(event));
    }
    expect(read(".github/workflows/ci.yml")).toMatch(/push:\n\s+branches: \[main\]/);
  });

  it(".env.example lists every variable the API functions read", () => {
    const example = read(".env.example");
    const api = readdirSync(join(root, "api"), { recursive: true })
      .filter((f: string) => f.endsWith(".js"))
      .map((f: string) => read(join("api", f)))
      .join("\n");
    const names = new Set([...api.matchAll(/process\.env\.(\w+)/g)].map((m) => m[1]));
    names.delete("VERCEL_ENV");
    expect(names.size).toBeGreaterThan(0);
    for (const name of names) expect(example, name).toMatch(new RegExp(`^${name}=`, "m"));
  });
});

describe("the configuration still matches the code", () => {
  it("names a Tailwind config in components.json only if that file is there", () => {
    const config = JSON.parse(read("components.json")).tailwind?.config as string;
    if (!config) return;
    expect(existsSync(join(root, config)), `components.json names ${config}`).toBe(true);
  });

  it("serves every handler in api/ from the local dev and preview server", () => {
    const handlers = readdirSync(join(root, "api"))
      .filter((name: string) => name.endsWith(".js") && !name.startsWith("_"))
      .map((name: string) => name.replace(/\.js$/, ""));
    expect([...handlers].sort()).toEqual([...localApiRoutes()].sort());
  });
});
