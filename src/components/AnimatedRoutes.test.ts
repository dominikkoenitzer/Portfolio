import { matchRoutes, type RouteObject } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { getProject, getProjects } from "@/constants/projects";
import routerSource from "./AnimatedRoutes.tsx?raw";

// The route table as the router reads it, taken from the source the way scripts/prerender.ts reads it.
// A route may span lines; JSX reads a bare caseSensitive as true and caseSensitive={false} as false.
const routes: RouteObject[] = [...routerSource.matchAll(/<Route\b([\s\S]*?)\/>\s*$/gm)].map(([, attrs]) => ({
  path: /\bpath="([^"]+)"/.exec(attrs)?.[1],
  caseSensitive: /\bcaseSensitive(?:=\{true\})?(?![=\w])/.test(attrs),
}));

const matchedPath = (pathname: string) => matchRoutes(routes, pathname)?.slice(-1)[0]?.route.path;

const pages = routes.map((route) => route.path ?? "").filter((path) => path !== "*" && !path.includes(":"));
const projectPaths = getProjects("en").map((project) => `/projects/${project.slug}`);

// Each case variant a visitor might type: the first segment capitalised, every segment capitalised, all capitals.
const variants = (path: string) =>
  [
    path.replace(/^\/([a-z])/, (_, letter: string) => `/${letter.toUpperCase()}`),
    path.replace(/\/([a-z])/g, (_, letter: string) => `/${letter.toUpperCase()}`),
    path.toUpperCase(),
  ].filter((variant) => variant !== path);

describe("route address case", () => {
  it("reads the route table", () => {
    expect(routes).toHaveLength(routerSource.match(/<Route\b/g)?.length ?? 0);
    expect(pages).toContain("/about");
    expect(routes.some((route) => route.path === "*")).toBe(true);
  });

  it.each(pages)("serves %s itself", (path) => {
    expect(matchedPath(path)).toBe(path);
  });

  it.each(projectPaths)("serves %s on the project route", (path) => {
    expect(matchedPath(path)).toBe("/projects/:projectSlug");
    expect(getProject(path.split("/")[2], "en")).toBeDefined();
  });

  it.each(pages.filter((path) => path !== "/"))("shows not found for a case variant of %s, as the host does", (path) => {
    for (const variant of variants(path)) {
      expect(matchedPath(variant), variant).toBe("*");
    }
  });

  it.each(projectPaths)("shows not found for a case variant of %s, as the host does", (path) => {
    for (const variant of variants(path)) {
      const found = matchedPath(variant);
      const slug = variant.split("/")[2];
      const project = found === "/projects/:projectSlug" ? getProject(slug, "en") : undefined;
      expect(project, variant).toBeUndefined();
    }
  });
});
