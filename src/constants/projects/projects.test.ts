import { describe, expect, it } from "vitest";

import { SUPPORTED_LANGUAGE_CODES } from "@/config/languages";
import {
  cardImageSrc,
  getProject,
  getProjects,
  PORTFOLIO_PROJECTS,
  projectCardAvifSrcSet,
  projectCardSrcSet,
} from "./index";
import { CASE_STUDIES } from "./case-studies";
import { PROJECT_STACKS } from "./stacks";
import { SKILL_CATEGORIES } from "@/constants/skills";
import {
  getProjectSeoDescription,
  getProjectSeoTitle,
} from "@/config/seo-data/projects";
import llmsFull from "../../../public/llms-full.txt?raw";
import llms from "../../../public/llms.txt?raw";
import prerender from "../../../scripts/prerender.ts?raw";

/**
 * The project list is hand-maintained data that feeds the cards, the detail
 * routes, the sitemap and the JSON-LD. A wrong slug or a missing localized
 * module is a 404 or an untranslated page rather than a build failure, so the
 * invariants the module comments promise are asserted here.
 */

const projects = PORTFOLIO_PROJECTS;

describe("the project list", () => {
  it("is not empty", () => {
    expect(projects.length).toBeGreaterThan(0);
  });

  it("has a unique slug per project", () => {
    const slugs = projects.map((project) => project.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it("uses URL-safe slugs", () => {
    for (const project of projects) {
      expect(project.slug, project.title).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    }
  });

  it("numbers priority 1-based with no gaps or repeats", () => {
    const priorities = projects.map((project) => project.priority).sort((a, b) => a - b);
    expect(priorities).toEqual(projects.map((_, index) => index + 1));
  });

  it("dates every project as ISO year-month", () => {
    for (const project of projects) {
      expect(project.date, project.slug).toMatch(/^\d{4}-(?:0[1-9]|1[0-2])$/);
    }
  });

  it("is ordered oldest first, as the module comment promises", () => {
    const dates = projects.map((project) => project.date);
    expect(dates).toEqual([...dates].sort());
  });

  it("derives year from date", () => {
    for (const project of projects) {
      expect(project.year, project.slug).toBe(project.date.slice(0, 4));
    }
  });

  it("renders a non-empty date label", () => {
    for (const project of projects) {
      expect(project.dateLabel, project.slug).not.toBe("");
      expect(project.dateLabel, project.slug).toContain(project.year);
    }
  });

  it("points repoUrl at a real repository", () => {
    for (const project of projects) {
      expect(project.repoUrl, project.slug).toMatch(
        /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/,
      );
    }
  });

  // A project may run only locally (no live site, no binary), but whatever
  // it does link to has to be a real URL.
  it("links a live site and a download only by absolute URL", () => {
    for (const project of projects) {
      for (const target of [
        project.liveUrl,
        project.downloadUrl,
        project.downloadPage,
      ]) {
        if (target === undefined) continue;
        expect(() => new URL(target), project.slug).not.toThrow();
      }
    }
  });

  // The Web/Desktop label and filter read the platform, never the download.
  it("names a platform for every project, and a download is a desktop app", () => {
    for (const project of projects) {
      expect(["web", "desktop"], project.slug).toContain(project.platform);
      if (project.downloadUrl) expect(project.platform, project.slug).toBe("desktop");
    }
    expect(projects.find((p) => p.slug === "psyche")?.platform).toBe("desktop");
  });

  // Every download goes through the app's own release page, never a file.
  it("sends every download to its app's release page", () => {
    for (const project of projects) {
      expect(Boolean(project.downloadPage), project.slug).toBe(
        Boolean(project.downloadUrl),
      );
      if (project.downloadPage) {
        expect(project.downloadPage, project.slug).toMatch(
          /^https:\/\/github\.com\/dominikkoenitzer\/[A-Za-z]+\/releases\/latest$/,
        );
        expect(project.downloadUrl, project.slug).toBe(project.downloadPage);
      }
    }
  });

  it("uses absolute public paths for images", () => {
    for (const project of projects) {
      if (project.image) expect(project.image, project.slug).toMatch(/^\/.+\.\w+$/);
      for (const shot of project.gallery ?? []) {
        expect(shot, project.slug).toMatch(/^\/.+\.\w+$/);
      }
    }
  });

  /**
   * The catalogue card advertises the small copy as a `srcset` candidate, so
   * the derived name has to stay a real .jpg path next to the original. That
   * the file behind it exists is checked by the prerender step, which is the
   * only place that can see `public/`.
   */
  it("derives a catalogue copy for every screenshot", () => {
    for (const project of projects) {
      if (!project.image || project.imageIcon) continue;
      const card = cardImageSrc(project.image);
      expect(card, project.slug).toMatch(/^\/projects\/[\w-]+-card\.jpg$/);
      expect(card, project.slug).not.toBe(project.image);
    }
  });

  // Every AVIF width must also be a JPEG width, or the browser picks a different size from the two lists.
  it("offers an AVIF twin for the card and middle candidates", () => {
    for (const project of projects) {
      if (!project.image || project.imageIcon) continue;
      const avif = projectCardAvifSrcSet(project.image, project.imageWidth);
      const widths = avif.split(", ").map((entry) => entry.split(" ")[1]);
      expect(widths, project.slug).toEqual(["800w", "1600w"]);
      for (const entry of avif.split(", ")) {
        expect(entry, project.slug).toMatch(/^\/projects\/[\w-]+\.avif \d+w$/);
      }
      const jpeg = projectCardSrcSet(project.image, project.imageWidth);
      for (const width of widths) expect(jpeg, project.slug).toContain(` ${width}`);
    }
  });

  it("declares an intrinsic width for every screenshot", () => {
    for (const project of projects) {
      expect(project.imageWidth, project.slug).toBeGreaterThanOrEqual(1600);
    }
  });

  it("fills the copy every card and page head renders", () => {
    for (const project of projects) {
      for (const field of ["title", "tagline", "description"] as const) {
        expect(project[field]?.trim(), `${project.slug}.${field}`).toBeTruthy();
      }
      expect(project.tags.length, `${project.slug}.tags`).toBeGreaterThan(0);
    }
  });

  // Every section needs a heading and text; an empty one renders a numbered
  // heading over nothing.
  it("gives every project a complete case study", () => {
    for (const code of SUPPORTED_LANGUAGE_CODES) {
      for (const project of getProjects(code)) {
        const at = `${project.slug} ${code}`;
        const study = CASE_STUDIES[project.slug][code];
        expect(study.overview.trim(), at).toBeTruthy();
        expect(study.roleSummary.trim(), at).toBeTruthy();
        expect(study.sections.length, at).toBeGreaterThan(0);
        for (const section of study.sections) {
          expect(section.heading.trim(), at).toBeTruthy();
          expect(section.body.length, `${at} ${section.heading}`).toBeGreaterThan(0);
          for (const paragraph of section.body) {
            expect(paragraph.trim(), `${at} ${section.heading}`).toBeTruthy();
          }
          if (section.code) {
            expect(section.code.text.trim(), at).toBeTruthy();
            expect(section.code.caption.trim(), at).toBeTruthy();
          }
        }
      }
    }
  });

  // Every picture gets a caption and every section figure points at a picture
  // that exists: a figure index past the end would render nothing, silently.
  it("captions every picture a rewritten case study shows", () => {
    for (const code of SUPPORTED_LANGUAGE_CODES) {
      for (const project of getProjects(code)) {
        const at = `${project.slug} ${code}`;
        const pictures =
          (project.image && !project.imageIcon ? 1 : 0) +
          (project.gallery?.length ?? 0);
        const study = CASE_STUDIES[project.slug][code];
        expect(study.captions.length, at).toBe(pictures);
        for (const caption of study.captions) {
          expect(caption.trim(), at).toBeTruthy();
        }
        for (const section of study.sections) {
          if (section.figure === undefined) continue;
          expect(section.figure, `${at} ${section.heading}`).toBeGreaterThanOrEqual(0);
          expect(section.figure, `${at} ${section.heading}`).toBeLessThan(pictures);
        }
      }
    }
  });

  // A figure shares its picture's layoutId with the lightbox, so the viewer
  // grows out of it and flies back into it. Two figures with one picture share
  // that id too: closing the viewer then flew the hero shot into the copy
  // further down and left the hero's frame empty (Psyche, 8 October).
  it("shows every picture in one figure only", () => {
    for (const code of SUPPORTED_LANGUAGE_CODES) {
      for (const project of getProjects(code)) {
        const shown = project.image && !project.imageIcon ? [0] : [];
        for (const section of CASE_STUDIES[project.slug][code].sections) {
          if (section.figure === undefined) continue;
          expect(shown, `${project.slug} ${code} ${section.heading}`).not.toContain(section.figure);
          shown.push(section.figure);
        }
      }
    }
  });

  it("has a case study for every project and none without one", () => {
    expect(Object.keys(CASE_STUDIES).sort()).toEqual(projects.map((p) => p.slug).sort());
  });

  // They weighed 110 kB compressed and came with every page that lists projects.
  it("lets no shipped module import the case studies", () => {
    const sources = import.meta.glob<string>("/src/**/*.{ts,tsx}", { eager: true, import: "default", query: "?raw" });
    const importers = Object.entries(sources)
      .filter(([path, text]) => !path.includes(".test.") && !path.includes("/case-studies/") && /(?:from|import\()\s*["'][^"'\n]*case-studies/.test(text))
      .map(([path]) => path);
    expect(Object.keys(sources).length).toBeGreaterThan(100);
    expect(importers).toEqual([]);
  });

  it("keeps the catalogue to the copy the cards show", () => {
    const fields = Object.keys(getProject("entropy", "en") ?? {});
    for (const long of ["overview", "sections", "captions", "stats"]) expect(fields).not.toContain(long);
  });

  it("ends a project no earlier than it started", () => {
    for (const project of projects) {
      if (!project.ended) continue;
      expect(project.ended, project.slug).toMatch(/^\d{4}-(?:0[1-9]|1[0-2])$/);
      expect(project.ended >= project.date, project.slug).toBe(true);
    }
  });

  // Without an entry the page falls back to the bare name ("Mochi"), which
  // four projects shipped with unnoticed. The site appends a 19-character
  // suffix, and Google cuts a title at roughly 60.
  it("gives every project a search title that says what it is", () => {
    for (const project of projects) {
      const title = getProjectSeoTitle(project.slug, project.title);
      expect(title, project.slug).not.toBe(project.title);
      expect(title.startsWith(`${project.title}, `), project.slug).toBe(true);
      expect(title.length, project.slug).toBeLessThanOrEqual(40);
    }
  });

  // Google shows about 155 characters of a description and cuts the rest,
  // which left every project snippet ending mid-sentence.
  it("gives every project a search snippet Google shows in full", () => {
    for (const project of projects) {
      const snippet = getProjectSeoDescription(project);
      expect(snippet, project.slug).not.toBe(project.description);
      expect(snippet.length, project.slug).toBeLessThanOrEqual(155);
    }
  });
});

/**
 * The Portfolio case study counts the documents the prerender step writes:
 * every page in its STATIC list plus one per project. Both the stat and the
 * sentence that explains it went stale when projects were added, so the
 * number is recomputed here from the same two sources.
 */
describe("the Portfolio case study", () => {
  const staticBlock = prerender.match(/const STATIC\b[^=]*=\s*\[([\s\S]*?)\n\];/);
  const staticPages = [...(staticBlock?.[1] ?? "").matchAll(/^\s*\["\//gm)].length;
  const routes = String(staticPages + projects.length);

  it("reads the static pages from the prerender script", () => {
    expect(staticPages).toBeGreaterThan(0);
  });

  it.each(SUPPORTED_LANGUAGE_CODES)("counts the prerendered routes in %s", (code) => {
    const portfolio = CASE_STUDIES.portfolio[code];
    // The third stat is the route count in every language.
    expect(portfolio.stats?.[2]?.value).toBe(routes);
    const sentence = portfolio.sections
      .flatMap((section) => section.body)
      .find((paragraph) => paragraph.includes("404.html"));
    expect(sentence?.match(/\d+/)?.[0]).toBe(routes);
  });
});

describe("project stacks", () => {
  const skills = new Set(SKILL_CATEGORIES.flatMap((category) => category.skills));

  it("lists a stack for every project", () => {
    for (const project of projects) {
      expect(project.stack.length, project.slug).toBeGreaterThan(0);
    }
  });

  // /skills links a chip to /projects?tech=<name> by exact name, so a stack
  // entry that is not a chip would be counted nowhere and filtered to nothing.
  it("names only skills that /skills shows", () => {
    for (const project of projects) {
      for (const skill of project.stack) {
        expect(skills.has(skill), `${project.slug}: ${skill}`).toBe(true);
      }
    }
  });

  it("has no stack for a project that is not in the catalogue", () => {
    const slugs = new Set(projects.map((project) => project.slug));
    for (const slug of Object.keys(PROJECT_STACKS)) {
      expect(slugs.has(slug), slug).toBe(true);
    }
  });
});

describe("getProjects", () => {
  it.each(SUPPORTED_LANGUAGE_CODES)("returns every project in %s", (code) => {
    expect(getProjects(code).map((project) => project.slug)).toEqual(
      projects.map((project) => project.slug),
    );
  });

  it.each(SUPPORTED_LANGUAGE_CODES)("localizes the date label in %s", (code) => {
    for (const project of getProjects(code)) {
      expect(project.dateLabel, `${project.slug} ${code}`).toContain(project.year);
    }
  });

  it("renders at least one language differently from English", () => {
    // Guards against every language silently resolving to the en content.
    const english = getProjects("en").map((project) => project.tagline).join("|");
    const german = getProjects("de").map((project) => project.tagline).join("|");
    expect(german).not.toBe(english);
  });
});

describe("facts about the apps", () => {
  const pages = (slug: string) =>
    SUPPORTED_LANGUAGE_CODES.map((code) => {
      const study = CASE_STUDIES[slug][code];
      return { code, text: JSON.stringify({ ...getProject(slug, code), ...study }), stats: study.stats ?? [] };
    });
  const values = (slug: string) => pages(slug).map(({ stats }) => stats.map((stat) => stat.value));

  it("says an Oxidize removal is permanent unless a backup is turned on", () => {
    for (const { code, text } of pages("oxidize")) {
      expect(text, code).not.toContain("--no-backup");
      expect(text, code).toContain("--backup");
      expect(text, code).not.toMatch(/By default no leftover|Standardmässig wird kein Rest|Par défaut, aucun reste|默认情况下，没有经过校验/);
    }
    expect(getProjectSeoDescription(getProject("oxidize", "en")!)).toMatch(/for good, with a backup only when you turn it on/);
    expect(llms).not.toContain("backing each one up first");
    expect(llmsFull).not.toContain("By default no leftover");
  });

  it("counts Oxidize's commands and tests", () => {
    for (const stats of values("oxidize")) expect(stats).toEqual(expect.arrayContaining(["10", "1282"]));
    expect(llmsFull).toContain("10 commands, 1282 tests");
  });

  it("gives Flow's size and test count", () => {
    for (const stats of values("flow")) {
      expect(stats).toContain("186");
      expect(stats.some((value) => /^3[.,]7 M[Bo]$/.test(value))).toBe(true);
    }
    expect(llmsFull).toContain("3.7 MB static exe, 186 tests");
  });

  it("says when Entropy locks, where it offers a login and what it types", () => {
    for (const { code, text } of pages("entropy")) {
      expect(text, code).not.toMatch(/59 (tests|Tests|个)|832/);
      expect(text, code).toMatch(/main window|Hauptfenster|fenêtre principale|主窗口/);
      expect(text, code).toMatch(/a service Entropy knows|eines Dienstes angeboten, den Entropy kennt|un service qu'Entropy connaît|Entropy 认识的同一服务/);
      expect(text, code).toMatch(/the username alone|nur den Benutzernamen|nom d'utilisateur seul|只输入用户名/);
    }
    expect(llmsFull).not.toMatch(/832 xUnit|those sites and their subdomains, never/);
    expect(llmsFull).toContain("unless the main window is open");
  });

  it("quotes Time's and Zephyr's code as it stands and counts their tests", () => {
    for (const { code, text } of pages("time")) {
      expect(text, code).toContain("pickBestSample<T extends SyncSample>");
      expect(text, code).toMatch(/107 (tests|Tests|个)/);
    }
    for (const { code, text } of pages("zephyr")) {
      expect(text, code).toContain("return days <= 1 ? count : 0;");
      expect(text, code).not.toMatch(/bare weekdays last|zuletzt blosse Wochentage|jours de semaine seuls en dernier|单独的星期几最后/);
      expect(text, code).not.toMatch(/every write|jeder Schreibvorgang|chaque écriture|每次写入/);
    }
    for (const stats of values("zephyr")) expect(stats).toContain("882");
  });

  it("names Jester's fallback font and calls its temporary file no more than that", () => {
    for (const { code, text } of pages("jester")) {
      expect(text, code).toContain("Consolas");
      expect(text, code).not.toMatch(/hidden temporary|versteckte temporäre|temporaire caché|隐藏临时/);
    }
  });

  it("says Daifuku runs elevated only when the config asks for it", () => {
    for (const { code, text } of pages("daifuku")) {
      expect(text, code).toContain("Claude Code");
      expect(text, code).toContain("Codex");
      expect(text, code).toContain('\\"elevated\\": true');
      expect(text, code).not.toMatch(/has to run elevated|muss mit erhöhten Rechten laufen|doit tourner avec des droits élevés|必须以提升的权限运行/);
    }
  });

  it("shows Jester's save with the guard for the only copy", () => {
    for (const { code, text } of pages("jester")) {
      expect(text, code).toContain("onlyCopy");
      expect(text, code).not.toContain("201");
    }
    for (const stats of values("jester")) expect(stats).toContain("1012");
    expect(llmsFull).toContain("1012 tests");
  });

  it("counts nine Spectrum tools", () => {
    for (const { code, text, stats } of pages("spectrum")) {
      expect(stats.map((stat) => stat.value), code).toContain("9");
      expect(text, code).toContain("788");
      expect(text, code).not.toMatch(/\b(126|270)\b/);
    }
    expect(llmsFull).toContain("9 tools in one app");
  });

  it("does not promise Time's accuracy without a margin", () => {
    const usual = { en: "usually", de: "meist", fr: "en général", zh: "通常" };
    for (const { code, text } of pages("time")) expect(text, code).toContain(usual[code]);
    expect(getProjectSeoDescription(getProject("time", "en")!)).toContain("usually accurate");
    expect(llms).toContain("usually accurate");
  });

  it("names the upstream commit Remnants is compared with now", () => {
    for (const { code, text } of pages("remnants")) {
      expect(text, code).toContain("04c0d99f");
      expect(text, code).not.toContain("93cfdd48");
    }
  });
});

describe("getProject", () => {
  it("finds a project by slug", () => {
    const slug = projects[0].slug;
    expect(getProject(slug, "en")?.slug).toBe(slug);
  });

  it("returns undefined for an unknown slug", () => {
    // The detail route reads this to decide between a page and a 404.
    expect(getProject("no-such-project", "en")).toBeUndefined();
  });

  it("agrees with the list for every slug", () => {
    for (const project of projects) {
      expect(getProject(project.slug, "en")).toEqual(project);
    }
  });
});
