import type { ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";

import { callComponent, findElement } from "@/lib/fake-hooks";

// One week from Sunday 2026-03-01; the Sunday has three contributions.
let WEEKS = [
  {
    contributionDays: [3, 0, 1, 0, 0, 0, 0].map((count, weekday) => ({
      color: "",
      contributionCount: count,
      date: `2026-03-0${weekday + 1}`,
      weekday,
    })),
  },
];

vi.mock("@tanstack/react-query", () => ({
  QueryClient: class {},
  QueryClientProvider: () => null,
  useQuery: () => ({ data: { total: 4, get weeks() { return WEEKS; } } }),
}));
vi.mock("framer-motion", async (actual) => ({ ...(await actual<object>()), useReducedMotion: () => false }));
vi.mock("@/constants", () => ({ SITE_CONFIG: { github: "https://example.invalid/someone" } }));
vi.mock("@/lib/language-context", () => ({ useLanguage: () => ({ language: "de" }) }));
vi.mock("@/lib/locale", () => ({ DATE_FNS_LOCALE: { de: undefined }, LOCALE_TAG: { de: "de-CH" } }));
vi.mock("@/lib/translations", () => ({
  translations: {
    de: {
      github: new Proxy({ contribution: "Beitrag", contributions: "Beiträge" } as Record<string | symbol, string>, {
        get: (target, key) => target[key] ?? String(key),
      }),
    },
  },
}));

const { GitHubContributions } = await import("./GitHubContributions");

/** The calendar as a phone draws it: state is grid, focused day, lit, coarse pointer. */
function touchCalendar() {
  const calendar = findElement(
    callComponent(GitHubContributions, {}).tree,
    (el) => (el.type as { name?: string }).name === "ContributionsCalendar",
  );
  const render = (calendar as ReactElement).type as (props: unknown) => ReactElement;
  return callComponent(render, {}, [null, null, true, true]).tree;
}

describe("contributions calendar on a touch screen", () => {
  it("titles each day with the same localized words as the mouse calendar", () => {
    const tree = touchCalendar();
    for (const title of ["3 Beiträge, Sonntag, 1. März 2026", "0 Beiträge, Montag, 2. März 2026"]) {
      expect(findElement(tree, (el) => el.props.title === title)).toBeDefined();
    }
  });

  it("is one skipped picture for a screen reader, not 365 stops", () => {
    const tree = touchCalendar();
    const grid = findElement(tree, (el) => el.props["aria-hidden"] === true && typeof el.props.onKeyDown === "function");
    expect(grid).toBeDefined();
    expect(findElement(tree, (el) => el.props.role === "img")).toBeUndefined();
  });

  it("shows no raw ISO date and adds no tab stop", () => {
    const tree = touchCalendar();
    expect(findElement(tree, (el) => /2026-03-0\d/.test(String(el.props.title ?? "")))).toBeUndefined();
    expect(findElement(tree, (el) => el.type === "button" || el.props.tabIndex !== undefined)).toBeUndefined();
  });

  it("draws a day whose date is malformed instead of failing the calendar", () => {
    const kept = WEEKS;
    WEEKS = [{ contributionDays: [{ color: "", contributionCount: 2, date: "", weekday: 0 }] }];
    try {
      expect(() => touchCalendar()).not.toThrow();
    } finally {
      WEEKS = kept;
    }
  });
});
