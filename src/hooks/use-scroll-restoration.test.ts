import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// A minimal React: hooks keep their slot across renders, effects run after each
// render when their deps changed, layout effects first. Enough to drive the hook
// through a navigation and back without a DOM.
type Cleanup = void | (() => void);
const react = vi.hoisted(() => {
  const slots: unknown[] = [];
  let at = 0;
  let queue: { layout: boolean; run: () => void }[] = [];
  const same = (a?: unknown[], b?: unknown[]) =>
    !!a && !!b && a.length === b.length && a.every((v, i) => Object.is(v, b[i]));
  const effect = (layout: boolean) => (fn: () => Cleanup, deps?: unknown[]) => {
    const i = at++;
    const prev = slots[i] as { deps?: unknown[]; cleanup?: Cleanup } | undefined;
    if (prev && same(prev.deps, deps)) return;
    queue.push({
      layout,
      run: () => {
        if (typeof prev?.cleanup === "function") prev.cleanup();
        slots[i] = { deps, cleanup: fn() };
      },
    });
  };
  return {
    reset: () => {
      slots.length = 0;
    },
    render<T>(hook: () => T): T {
      at = 0;
      queue = [];
      const out = hook();
      const pending = queue;
      for (const e of pending.filter((e) => e.layout)) e.run();
      for (const e of pending.filter((e) => !e.layout)) e.run();
      return out;
    },
    useRef: <T>(value: T) => {
      const i = at++;
      if (!(i in slots)) slots[i] = { current: value };
      return slots[i] as { current: T };
    },
    useCallback: <T>(fn: T, deps: unknown[]) => {
      const i = at++;
      const prev = slots[i] as { fn: T; deps: unknown[] } | undefined;
      if (prev && same(prev.deps, deps)) return prev.fn;
      slots[i] = { fn, deps };
      return fn;
    },
    useEffect: effect(false),
    useLayoutEffect: effect(true),
  };
});

const route = vi.hoisted(() => ({
  location: { pathname: "/projects", search: "", hash: "", key: "list", state: null },
  action: "POP",
}));

vi.mock("react", () => ({
  useCallback: react.useCallback,
  useEffect: react.useEffect,
  useLayoutEffect: react.useLayoutEffect,
  useRef: react.useRef,
}));
vi.mock("lenis/react", () => ({ useLenis: () => undefined }));
vi.mock("react-router-dom", () => ({
  useLocation: () => route.location,
  useNavigationType: () => route.action,
}));

const { useScrollRestoration } = await import("./use-scroll-restoration");

type Link = {
  href: string;
  focus: ReturnType<typeof vi.fn>;
  getAttribute: (name: string) => string | null;
  closest: (selector: string) => Link | null;
};

let clicks: ((event: object) => void)[] = [];
let links: Link[] = [];
const body = { style: { position: "", top: "" } };
const doc = {
  activeElement: body as unknown,
  body,
  documentElement: { scrollHeight: 6000 },
  addEventListener: (type: string, fn: (event: object) => void) => {
    if (type === "click") clicks.push(fn);
  },
  removeEventListener: (type: string, fn: (event: object) => void) => {
    clicks = clicks.filter((f) => f !== fn);
  },
  querySelectorAll: () => links,
};

function link(href: string): Link {
  const made: Link = {
    href,
    focus: vi.fn(() => {
      doc.activeElement = made;
    }),
    getAttribute: (name) => (name === "href" ? href : null),
    closest: () => made,
  };
  return made;
}

const render = () => react.render(() => useScrollRestoration());

function go(pathname: string, key: string, action: "PUSH" | "POP") {
  route.location = { pathname, search: "", hash: "", key, state: null };
  route.action = action;
  // The outgoing page and the element that held focus leave the document.
  doc.activeElement = body;
  const { onExitComplete, onRouteReady } = render();
  onExitComplete();
  onRouteReady(pathname);
}

/** A card far down the list, its two links to the project, and the hook at the list. */
function atTheList() {
  links = [link("/projects/first"), link("/projects/far"), link("/projects/far")];
  route.location = { pathname: "/projects", search: "", hash: "", key: "list", state: null };
  route.action = "POP";
  render();
  return links[2];
}

function follow(target: Link, detail: number) {
  doc.activeElement = detail === 0 ? target : body;
  for (const click of clicks) click({ detail, target });
  go("/projects/far", "detail", "PUSH");
}

beforeEach(() => {
  react.reset();
  clicks = [];
  doc.activeElement = body;
  vi.stubGlobal("document", doc);
  vi.stubGlobal("window", {
    scrollY: 0,
    innerHeight: 800,
    scrollTo: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
  });
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.stubGlobal("cancelAnimationFrame", () => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("scroll restoration and the keyboard place", () => {
  it("puts focus back on the link a keyboard visitor followed, without scrolling", () => {
    const used = atTheList();
    follow(used, 0);
    go("/projects", "list", "POP");
    expect(used.focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(links[1].focus).not.toHaveBeenCalled();
  });

  it("moves no focus after a mouse click", () => {
    const used = atTheList();
    follow(used, 1);
    go("/projects", "list", "POP");
    expect(links.every((l) => l.focus.mock.calls.length === 0)).toBe(true);
  });

  it("moves no focus after a mouse click that focused the link, as most browsers do", () => {
    const used = atTheList();
    doc.activeElement = used;
    for (const click of clicks) click({ detail: 1, target: used });
    go("/projects/far", "detail", "PUSH");
    go("/projects", "list", "POP");
    expect(links.every((l) => l.focus.mock.calls.length === 0)).toBe(true);
  });

  it("forgets the keyboard place when the list is next left by a mouse click", () => {
    const used = atTheList();
    follow(used, 0);
    go("/projects", "list", "POP");
    used.focus.mockClear();
    follow(links[0], 1);
    go("/projects", "list", "POP");
    expect(links.every((l) => l.focus.mock.calls.length === 0)).toBe(true);
  });

  it("does not take focus from where the visitor already moved it", () => {
    const used = atTheList();
    follow(used, 0);
    route.location = { pathname: "/projects", search: "", hash: "", key: "list", state: null };
    route.action = "POP";
    doc.activeElement = links[0];
    const { onRouteReady } = render();
    onRouteReady("/projects");
    expect(used.focus).not.toHaveBeenCalled();
  });

  it("puts focus back again after forward and back", () => {
    const used = atTheList();
    follow(used, 0);
    go("/projects", "list", "POP");
    go("/projects/far", "detail", "POP");
    used.focus.mockClear();
    go("/projects", "list", "POP");
    expect(used.focus).toHaveBeenCalledWith({ preventScroll: true });
  });

  it("moves no focus once the list's offset is no longer remembered", () => {
    const used = atTheList();
    follow(used, 0);
    for (let i = 0; i < 60; i += 1) go(`/projects/p${i}`, `entry-${i}`, "PUSH");
    go("/projects", "list", "POP");
    expect(used.focus).not.toHaveBeenCalled();
  });

  it("does not move focus on a new visit to the list", () => {
    const used = atTheList();
    follow(used, 0);
    go("/projects", "again", "PUSH");
    expect(links.every((l) => l.focus.mock.calls.length === 0)).toBe(true);
  });
});
