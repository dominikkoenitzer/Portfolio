import type { KeyboardEvent, ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";

import { callComponent, fakeKey, findElement } from "@/lib/fake-hooks";

const setSearchParams = vi.fn();
vi.mock("react-router-dom", () => ({
  Link: () => null,
  useLocation: () => ({ hash: "", key: "list", pathname: "/projects", search: "?type=web", state: null }),
  useSearchParams: () => [new URLSearchParams("type=web"), setSearchParams],
}));
vi.mock("@/constants/projects", () => ({
  getProjects: () => [
    { dateLabel: "", description: "", slug: "sample", stack: [], tagline: "", tags: [], title: "Sample", year: "2020" },
  ],
}));
vi.mock("@/lib/language-context", () => ({ useLanguage: () => ({ language: "en" }) }));
vi.mock("@/lib/translations", () => ({
  translations: { en: { projects: new Proxy({}, { get: (_, key) => String(key) }) } },
}));

const { ProjectsSection } = await import("./ProjectsSection");

// The filter radios of the list, as the section builds them, with focus on the checked one.
function press(key: string, held: Parameters<typeof fakeKey>[1] = {}) {
  setSearchParams.mockClear();
  const { tree } = callComponent(ProjectsSection, {});
  const control = findElement(tree, (el) => el.props.label === "filterLabel") as ReactElement<Record<string, unknown>>;
  const render = control.type as (props: unknown) => ReactElement;
  const { tree: group } = callComponent(render, control.props);
  const radios = findElement(group, (el) => el.props.role === "radiogroup");
  const event = fakeKey(key, held);
  (radios?.props.onKeyDown as (e: KeyboardEvent<HTMLDivElement>) => void)(event as never);
  return {
    cancelled: event.defaultPrevented,
    type: setSearchParams.mock.calls.map(([params]) => (params as URLSearchParams).get("type") ?? "all"),
  };
}

describe("ProjectsSection filter radios", () => {
  it("move the filter with a plain arrow, Home and End", () => {
    expect(press("ArrowLeft")).toEqual({ cancelled: true, type: ["all"] });
    expect(press("ArrowRight")).toEqual({ cancelled: true, type: ["desktop"] });
    expect(press("Home")).toEqual({ cancelled: true, type: ["all"] });
    expect(press("End")).toEqual({ cancelled: true, type: ["desktop"] });
  });

  it.each([
    ["Alt+ArrowLeft (Back)", "ArrowLeft", { altKey: true }],
    ["Alt+ArrowRight (Forward)", "ArrowRight", { altKey: true }],
    ["Alt+Home (home page)", "Home", { altKey: true }],
    ["Meta+ArrowLeft (Back on a Mac)", "ArrowLeft", { metaKey: true }],
    ["Meta+ArrowDown (end of page on a Mac)", "ArrowDown", { metaKey: true }],
    ["Ctrl+End (end of page)", "End", { ctrlKey: true }],
  ] as const)("leave %s to the browser", (_name, key, held) => {
    expect(press(key, held)).toEqual({ cancelled: false, type: [] });
  });
});
