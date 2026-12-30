import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { PortfolioProject } from "@/constants/projects";

// The boundary only matters when the strip throws; it needs the translations, which this test does not.
vi.mock("@/components/ErrorBoundary", () => ({ ErrorBoundary: ({ children }: { children: unknown }) => children }));

const { ProjectTechLoop } = await import("./tech-stack");

// A made-up project whose stack has marks and sites.
const project = { title: "Demo", stack: ["C++", "WPF", "Windows"], tags: [] } as unknown as PortfolioProject;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("ProjectTechLoop wrapper", () => {
  // Tabbing to a link past the edge made the browser scroll a hidden-overflow
  // box, and nothing scrolled it back: the strip stayed offset under its fade.
  it("clips the moving strip without being a box the browser can scroll", () => {
    vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });
    const html = renderToStaticMarkup(createElement(ProjectTechLoop, { project }));
    const wrapper = html.match(/<div class="([^"]*)"><div aria-label="Demo tech stack"/)?.[1] ?? "";
    expect(wrapper).toContain("overflow-clip");
    expect(wrapper).not.toContain("overflow-hidden");
  });
});
