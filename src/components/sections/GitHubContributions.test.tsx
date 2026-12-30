import type { KeyboardEvent, ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";

import { callComponent, fakeKey, findElement } from "@/lib/fake-hooks";

const day = (week: number, weekday: number) => ({
  color: "",
  contributionCount: 1,
  date: `2020-01-${String(week * 7 + weekday + 5).padStart(2, "0")}`,
  weekday,
});
const WEEKS = [0, 1, 2].map((week) => ({ contributionDays: [0, 1, 2, 3, 4, 5, 6].map((d) => day(week, d)) }));

vi.mock("@tanstack/react-query", () => ({
  QueryClient: class {},
  QueryClientProvider: () => null,
  useQuery: () => ({ data: { total: 21, weeks: WEEKS } }),
}));
// The calendar's own state comes first: grid, focused day, lit, coarse pointer.
vi.mock("framer-motion", async (actual) => ({ ...(await actual<object>()), useReducedMotion: () => false }));
vi.mock("@/constants", () => ({ SITE_CONFIG: { github: "https://example.invalid/someone" } }));
vi.mock("@/lib/language-context", () => ({ useLanguage: () => ({ language: "en" }) }));
vi.mock("@/lib/locale", () => ({ DATE_FNS_LOCALE: { en: undefined }, LOCALE_TAG: { en: "en-US" } }));
vi.mock("@/lib/translations", () => ({
  translations: { en: { github: new Proxy({}, { get: (_, key) => String(key) }) } },
}));

const { GitHubContributions } = await import("./GitHubContributions");

// The calendar grid with focus on the middle week's Wednesday.
function press(key: string, held: Parameters<typeof fakeKey>[1] = {}) {
  const focused: string[] = [];
  const grid = {
    querySelector: (selector: string) => {
      const cell = /data-cell="(\d+):(\d+)"/.exec(selector);
      return cell ? { dataset: { cell: `${cell[1]}:${cell[2]}` }, focus: () => focused.push(`${cell[1]}:${cell[2]}`) } : null;
    },
  };
  const calendar = findElement(callComponent(GitHubContributions, {}).tree, (el) => (el.type as { name?: string }).name === "ContributionsCalendar");
  const render = (calendar as ReactElement).type as (props: unknown) => ReactElement;
  const { tree } = callComponent(render, {}, [grid, null, false, true]);
  const cells = findElement(tree, (el) => typeof el.props.onKeyDown === "function");
  const event = fakeKey(key, held, { target: { dataset: { cell: "1:3" } } });
  (cells?.props.onKeyDown as (e: KeyboardEvent<HTMLDivElement>) => void)(event as never);
  return { cancelled: event.defaultPrevented, focused };
}

describe("contributions grid keys", () => {
  it("moves a day or a week with a plain arrow", () => {
    expect(press("ArrowLeft")).toEqual({ cancelled: true, focused: ["0:3"] });
    expect(press("ArrowDown")).toEqual({ cancelled: true, focused: ["1:4"] });
  });

  it.each([
    ["Alt+ArrowLeft (Back)", "ArrowLeft", { altKey: true }],
    ["Alt+ArrowRight (Forward)", "ArrowRight", { altKey: true }],
    ["Meta+ArrowLeft (Back on a Mac)", "ArrowLeft", { metaKey: true }],
    ["Meta+ArrowDown (end of page on a Mac)", "ArrowDown", { metaKey: true }],
    ["Ctrl+ArrowUp", "ArrowUp", { ctrlKey: true }],
  ] as const)("leaves %s to the browser", (_name, key, held) => {
    expect(press(key, held)).toEqual({ cancelled: false, focused: [] });
  });
});
