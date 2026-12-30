import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { beforeAll, describe, expect, it } from "vitest";
import { getProjects } from "@/constants/projects";
import { LanguageContext } from "@/lib/language-context";
import { normalizeText } from "@/lib/search";
import { loadTranslation } from "@/lib/translations";
import { ProjectsSection } from "./ProjectsSection";

const LANGUAGES = ["en", "de", "fr", "zh"] as const;
type Lang = (typeof LANGUAGES)[number];

function shownSlugs(language: Lang, query: string): string[] {
  const html = renderToStaticMarkup(
    <MemoryRouter initialEntries={[`/projects?q=${encodeURIComponent(query)}`]}>
      <LanguageContext.Provider
        value={{
          detectedLanguage: language,
          detectedLanguageCode: language,
          followBrowserLanguage: () => {},
          language,
          setLanguage: () => {},
        }}
      >
        <ProjectsSection />
      </LanguageContext.Provider>
    </MemoryRouter>,
  );
  return [...new Set([...html.matchAll(/href="\/projects\/([a-z0-9-]+)/g)].map((m) => m[1]))];
}

// Every word of a project's own tagline that carries a diacritic, typed without it.
const accentedWords = (language: Lang) =>
  getProjects(language).flatMap((project) =>
    project.tagline
      .split(/[^\p{L}\p{M}]+/u)
      .filter((word) => word && normalizeText(word) !== word.toLowerCase())
      .map((word) => ({ slug: project.slug, word, folded: normalizeText(word) })),
  );

describe("ProjectsSection filter", () => {
  beforeAll(async () => {
    await Promise.all(LANGUAGES.map((language) => loadTranslation(language)));
  });

  it("finds the Entropy card for generateur in French", () => {
    expect(shownSlugs("fr", "generateur")).toContain("entropy");
  });

  it.each(LANGUAGES)("finds each tagline word typed without its accents in %s", (language) => {
    for (const { slug, folded } of accentedWords(language)) {
      expect(shownSlugs(language, folded), folded).toContain(slug);
    }
  });

  it.each(LANGUAGES)("finds unaccented text from an accented query in %s", (language) => {
    expect(shownSlugs(language, "Éntrôpy")).toContain("entropy");
  });

  it.each(LANGUAGES)("still finds a plain query in %s", (language) => {
    const project = getProjects(language)[0];
    expect(shownSlugs(language, project.tagline)).toContain(project.slug);
  });
});
