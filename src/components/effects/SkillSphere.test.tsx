import type { ReactElement } from "react";
import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";

import { callComponent, findElement } from "@/lib/fake-hooks";

type Listener = (e: Partial<PointerEvent>) => void;
const listeners: Record<string, Listener[]> = {};
const canvas = {
  addEventListener: (type: string, fn: Listener) => {
    (listeners[type] ??= []).push(fn);
  },
  removeEventListener: () => {},
};
const fire = (type: string, e: Partial<PointerEvent> = {}) => {
  for (const fn of listeners[type] ?? []) fn(e);
};
const frames: (() => void)[] = [];

vi.mock("three", async (actual) => {
  const three = await actual<typeof import("three")>();
  return { ...three, TextureLoader: class { load = () => new three.Texture(); } };
});
vi.mock("@react-three/fiber", () => ({
  Canvas: () => null,
  useThree: (select: (state: unknown) => unknown) => select({ gl: { domElement: canvas } }),
  useFrame: (fn: () => void) => {
    frames.push(fn);
  },
}));

const { default: SkillSphere } = await import("./SkillSphere");

afterEach(() => {
  for (const key of Object.keys(listeners)) delete listeners[key];
  frames.length = 0;
});

// Mounts the logo cloud inside the sphere and returns its group as the frame loop turns it.
function cloud() {
  const { tree } = callComponent(SkillSphere, {});
  const inner = findElement(tree, (el) => typeof el.type === "function" && el.type.name === "Cloud");
  const { tree: group, effects } = callComponent(inner?.type as () => ReactElement, {});
  const g = new THREE.Group();
  (group as ReactElement<{ ref: { current: unknown } }>).props.ref.current = g;
  for (const effect of effects) effect();
  const tick = (n: number) => {
    let before = g.rotation.x;
    let step = 0;
    for (let i = 0; i < n; i++) {
      for (const frame of frames) frame();
      step = g.rotation.x - before;
      before = g.rotation.x;
    }
    return step;
  };
  return { tick };
}

describe("SkillSphere under a finger", () => {
  it("leaves a mostly vertical swipe and a pinch to the page", () => {
    const { tree } = callComponent(SkillSphere, {});
    const wrapper = findElement(tree, (el) => el.props["aria-hidden"] === "true");
    const classes = String(wrapper?.props.className).split(" ");
    expect(classes).not.toContain("touch-none");
    expect(classes).toContain("touch-pan-y");
    expect(classes).toContain("touch-pinch-zoom");
  });

  it("lets go of a touch the browser takes for a scroll and goes back to its slow turn", () => {
    const { tick } = cloud();
    fire("pointerdown", { clientX: 100, clientY: 300 });
    fire("pointermove", { clientX: 100, clientY: 270 });
    expect(tick(1)).toBeCloseTo(-0.15);
    // Chromium sends pointerleave right after pointercancel.
    fire("pointercancel");
    fire("pointerleave");
    expect(tick(300)).toBeCloseTo(0.0008, 3);
  });

  it("follows a mouse drag as before", () => {
    const { tick } = cloud();
    fire("pointerdown", { clientX: 100, clientY: 100 });
    fire("pointermove", { clientX: 100, clientY: 120 });
    expect(tick(30)).toBeCloseTo(0.1);
    fire("pointerup");
    expect(tick(300)).toBeCloseTo(0.0008, 3);
  });
});
