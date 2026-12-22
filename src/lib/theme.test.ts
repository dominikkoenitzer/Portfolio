import { afterEach, describe, expect, it } from "vitest";

import { setTheme } from "./theme";

// @ts-expect-error -- the app tsconfig carries no Node types; vitest runs this file in Node.
const node = process as {
  on: (event: string, listener: (reason: unknown) => void) => void;
  off: (event: string, listener: (reason: unknown) => void) => void;
};

type Transition = {
  ready: Promise<void>;
  finished: Promise<void>;
  updateCallbackDone: Promise<void>;
};

const held: string[] = [];
const globals = globalThis as Record<string, unknown>;

/** A page whose view transition ends the way `end` says, with the theme off. */
function page(end: (update: () => void) => Transition) {
  const classes = new Set<string>();
  globals.document = {
    documentElement: {
      classList: {
        contains: (name: string) => classes.has(name),
        toggle: (name: string, on: boolean) => {
          if (on) classes.add(name);
          else classes.delete(name);
        },
      },
      style: {} as { colorScheme?: string },
    },
    querySelector: () => null,
    startViewTransition: (update: () => void) => end(update),
  };
  globals.window = { matchMedia: () => ({ matches: false }) };
  globals.localStorage = {
    getItem: () => null,
    setItem: (_key: string, value: string) => held.push(value),
  };
  return classes;
}

/** Every rejection left without a handler while `run` and its promises settle. */
async function unhandled(run: () => void) {
  const seen: unknown[] = [];
  const watch = (reason: unknown) => seen.push(reason);
  node.on("unhandledRejection", watch);
  try {
    run();
    for (let turn = 0; turn < 3; turn += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  } finally {
    node.off("unhandledRejection", watch);
  }
  return seen;
}

afterEach(() => {
  held.length = 0;
  delete globals.document;
  delete globals.window;
  delete globals.localStorage;
});

describe("a theme switch the browser cuts short", () => {
  it("leaves no rejection without a handler", async () => {
    const aborted = () => ({
      ready: Promise.reject(
        new Error("Transition was aborted because the document was hidden"),
      ),
      finished: Promise.resolve(),
      updateCallbackDone: Promise.resolve(),
    });
    page((update) => {
      update();
      return aborted();
    });
    expect(await unhandled(() => setTheme("dark"))).toEqual([]);
  });

  it("leaves no rejection without a handler when the update itself failed", async () => {
    page((update) => {
      update();
      return {
        ready: Promise.resolve(),
        finished: Promise.reject(new Error("the update callback threw")),
        updateCallbackDone: Promise.resolve(),
      };
    });
    expect(await unhandled(() => setTheme("dark"))).toEqual([]);
  });

  it("still switches the theme and stores the choice", async () => {
    const classes = page((update) => {
      update();
      return {
        ready: Promise.reject(new Error("Transition was aborted")),
        finished: Promise.resolve(),
        updateCallbackDone: Promise.resolve(),
      };
    });
    await unhandled(() => setTheme("dark"));
    expect(classes.has("dark")).toBe(true);
    expect(held).toEqual(["dark"]);
  });
});
