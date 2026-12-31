import { describe, expect, it } from "vitest";

import { getProjects } from "@/constants/projects";
import type { Story } from "@/pages/story/types";

import { pageText, siteLinks } from "../../scripts/page-text";
import sitemap from "../../public/sitemap.xml?raw";

const stories = import.meta.glob<{ story: Story }>(
  ["../pages/story/stories/*.ts", "!../pages/story/stories/*.test.ts"],
  { eager: true },
);
const storyOf = (route: string) =>
  stories[`../pages/story/stories/${route.replace("/projects/", "")}.ts`]?.story;

const projects = getProjects("en");
const listed = [...sitemap.matchAll(/<loc>https:\/\/[^/<]+([^<]*)<\/loc>/g)].map((m) => m[1] || "/");
const routes = listed.filter((path) => !path.startsWith("/cv/"));
const hrefs = (html: string) => [...html.matchAll(/<a href="([^"]+)"/g)].map((m) => m[1]);
const words = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

describe("the text and links in the served document", () => {
  it("reads the sitemap", () => {
    expect(routes.length).toBeGreaterThan(20);
  });

  it.each(routes)("%s links to every other page in the sitemap", (route) => {
    expect(hrefs(siteLinks(route, projects)).sort()).toEqual(listed.filter((path) => path !== route).sort());
  });

  it("gives every page words of its own", () => {
    const texts = routes.map((route) => words(pageText(route, projects, storyOf(route))));
    expect(new Set(texts).size).toBe(routes.length);
    for (const [i, text] of texts.entries()) expect(text, routes[i]).not.toMatch(/undefined|\[object/);
  });

  it("tells a project's story in full", () => {
    for (const { slug } of projects) {
      const story = storyOf(`/projects/${slug}`);
      if (!story) continue;
      const html = pageText(`/projects/${slug}`, projects, story);
      expect(html.match(/<h2>/g), slug).toHaveLength(story.sections.length);
      expect(words(html).length, slug).toBeGreaterThan(1000);
    }
  });

  it("stops at a route it has no text for", () => {
    expect(() => pageText("/nowhere", projects)).toThrow("/nowhere");
  });
});
