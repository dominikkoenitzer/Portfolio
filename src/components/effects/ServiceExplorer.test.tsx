import type { ReactElement } from "react";
import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";

import { callComponent, findElement } from "@/lib/fake-hooks";

// One leaf straight ahead of the camera, so a press in the middle of the canvas lands on it.
const leaf = new THREE.Mesh(new THREE.SphereGeometry(1));
leaf.position.set(0, 0, -5);
leaf.userData.idx = 0;
leaf.updateMatrixWorld();

vi.mock("three", async (actual) => ({
  ...(await actual<object>()),
  WebGLRenderer: class {
    setPixelRatio() {}
    setClearColor() {}
    setSize() {}
    render() {}
    dispose() {}
    forceContextLoss() {}
  },
}));
vi.mock("@/components/effects/service-tree/build", async () => {
  const three = await import("three");
  return {
    buildSapling: () => ({
      treeGroup: new three.Group(),
      branches: [],
      nodeObjs: [{ key: "leaf-a", cat: "build", group: new three.Group(), growAt: -1, scale: 1 }],
      hitMeshes: [leaf],
      hubGlows: [],
      pulseObjs: [],
      posByKey: new Map(),
      points: new three.Group(),
      groundRingMat: { color: new three.Color() },
      particleMat: { color: new three.Color() },
    }),
  };
});
vi.mock("@/components/effects/service-tree/textures", () => ({ releaseSharedTextures: () => {} }));
vi.mock("@/lib/cursor-magnet", () => ({ setCursorMagnetRect: () => {} }));

const { default: ServiceExplorer } = await import("./ServiceExplorer");

afterEach(() => vi.unstubAllGlobals());

type Listener = (e: Partial<PointerEvent>) => void;

const target = () => {
  const listeners: Record<string, Listener[]> = {};
  return {
    listeners,
    addEventListener: (type: string, fn: Listener) => {
      (listeners[type] ??= []).push(fn);
    },
    removeEventListener: () => {},
    fire: (type: string, e: Partial<PointerEvent>) => {
      for (const fn of listeners[type] ?? []) fn(e);
    },
  };
};

// Mounts the tree on a 200 by 200 canvas with stand-ins for the browser.
function mount(selectedKey: string | null = null) {
  const onSelect = vi.fn();
  const win = { ...target(), devicePixelRatio: 1 };
  vi.stubGlobal("window", win);
  vi.stubGlobal("document", { hidden: false, addEventListener: () => {}, removeEventListener: () => {} });
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.stubGlobal("IntersectionObserver", class { observe() {} disconnect() {} });
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.stubGlobal("cancelAnimationFrame", () => {});
  vi.stubGlobal("MouseEvent", class {});
  const rect = { left: 0, top: 0, width: 200, height: 200 };
  const canvas = {
    ...target(),
    style: { cursor: "grab" },
    classList: { contains: () => false, toggle: () => {}, remove: () => {} },
    dispatchEvent: () => true,
    getBoundingClientRect: () => rect,
    setPointerCapture: () => {},
  };
  const container = { clientWidth: 200, clientHeight: 200, getBoundingClientRect: () => rect };
  const { tree, effects } = callComponent(ServiceExplorer, {
    nodes: [],
    activeCategory: "all",
    selectedKey,
    designTheme: "Bloom",
    onSelect,
  });
  const div = tree as ReactElement<{ ref: { current: unknown } }>;
  div.props.ref.current = container;
  const canvasEl = findElement(tree, (el) => el.type === "canvas") as ReactElement<{ ref: { current: unknown } }>;
  canvasEl.props.ref.current = canvas;
  for (const effect of effects) effect();
  return { canvas, onSelect, win };
}

const at = (x: number, y: number, pointerId = 7): Partial<PointerEvent> => ({
  clientX: x,
  clientY: y,
  pointerId,
  pointerType: "touch",
});

describe("ServiceExplorer under a finger", () => {
  it("leaves a mostly vertical swipe and a pinch to the page", () => {
    const { tree } = callComponent(ServiceExplorer, {
      nodes: [],
      activeCategory: "all",
      selectedKey: null,
      designTheme: "Bloom",
      onSelect: () => {},
    });
    const canvas = findElement(tree, (el) => el.type === "canvas");
    const classes = String(canvas?.props.className).split(" ");
    expect(classes).not.toContain("touch-none");
    expect(classes).toContain("touch-pan-y");
    expect(classes).toContain("touch-pinch-zoom");
  });

  it("still selects a leaf on a tap", () => {
    const { canvas, onSelect, win } = mount();
    canvas.fire("pointerdown", at(100, 100));
    win.fire("pointerup", at(100, 100));
    expect(onSelect).toHaveBeenCalledWith("leaf-a");
  });

  it("ends the drag when the browser takes the touch for a scroll", () => {
    const { canvas, win } = mount();
    canvas.fire("pointerdown", at(100, 100));
    win.fire("pointermove", at(100, 98));
    win.fire("pointercancel", at(100, 98));
    // The next move over the canvas is a hover, not a drag.
    win.fire("pointermove", at(150, 150, 8));
    expect(canvas.style.cursor).toBe("grab");
  });

  it("selects nothing with a touch the browser cancelled", () => {
    const { canvas, onSelect, win } = mount();
    canvas.fire("pointerdown", at(100, 100));
    win.fire("pointercancel", at(100, 100));
    // A later tap elsewhere on the page that lifts on the same spot.
    win.fire("pointerup", at(101, 101, 8));
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("keeps an open card open after a cancelled swipe on empty space", () => {
    const { canvas, onSelect, win } = mount("leaf-a");
    canvas.fire("pointerdown", at(10, 10));
    win.fire("pointercancel", at(10, 10));
    win.fire("pointerup", at(10, 10, 8));
    win.fire("pointercancel", at(10, 10, 8));
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("lets go of the leaf under a touch the browser takes for a scroll", () => {
    const { canvas, win } = mount();
    let lit = false;
    Object.assign(canvas.classList, {
      contains: () => lit,
      toggle: (_: string, on: boolean) => {
        lit = on;
      },
    });
    canvas.fire("pointerdown", at(100, 100));
    expect(lit).toBe(true);
    win.fire("pointercancel", at(100, 98));
    expect(lit).toBe(false);
    expect(canvas.style.cursor).toBe("grab");
  });

  it("lets a second finger come and go without ending the first one's tap", () => {
    const { canvas, onSelect, win } = mount();
    canvas.fire("pointerdown", at(100, 100, 7));
    win.fire("pointercancel", at(400, 400, 8));
    win.fire("pointerup", at(100, 100, 7));
    expect(onSelect).toHaveBeenCalledWith("leaf-a");
    onSelect.mockClear();
    canvas.fire("pointerdown", at(100, 100, 9));
    win.fire("pointerup", at(400, 400, 10));
    win.fire("pointerup", at(100, 100, 9));
    expect(onSelect).toHaveBeenCalledWith("leaf-a");
  });

  it("drags and clicks with a mouse as before", () => {
    const { canvas, onSelect, win } = mount("leaf-a");
    const mouse = (x: number, y: number) => ({ ...at(x, y, 1), pointerType: "mouse" });
    canvas.fire("pointerdown", mouse(10, 10));
    win.fire("pointermove", mouse(60, 10));
    expect(canvas.style.cursor).toBe("grabbing");
    win.fire("pointerup", mouse(60, 10));
    expect(onSelect).not.toHaveBeenCalled();
    canvas.fire("pointerdown", mouse(10, 10));
    win.fire("pointerup", mouse(11, 10));
    expect(onSelect).toHaveBeenCalledWith(null);
    canvas.fire("pointerdown", mouse(100, 100));
    win.fire("pointerup", mouse(100, 100));
    expect(onSelect).toHaveBeenLastCalledWith("leaf-a");
  });
});
