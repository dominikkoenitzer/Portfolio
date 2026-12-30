import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/seo", () => ({ SEO: () => null }));
vi.mock("@/lib/language-context", () => ({ useLanguage: () => ({ language: "en" }) }));
vi.mock("@/lib/translations", () => ({
  translations: {
    en: {
      nav: { about: "About", contact: "Contact", projects: "Projects", services: "Services" },
      notFound: {
        body: "Body",
        cta: "Home",
        destinations: { about: "a", contact: "c", projects: "p", services: "s" },
        requested: "Requested:",
        suggestionsHeading: "Elsewhere",
        title: "Not found",
      },
    },
  },
}));

const { default: NotFound } = await import("./NotFound");

/** The requested address as the page shows it, for a path as the browser hands it over (percent-encoded). */
function shown(path: string): string {
  const html = renderToStaticMarkup(
    <MemoryRouter initialEntries={[path]}>
      <NotFound />
    </MemoryRouter>,
  );
  return /<code[^>]*>([^<]*)<\/code>/.exec(html)?.[1] ?? "";
}

describe("not-found page, the requested address", () => {
  it("shows a space and an accented letter as typed, not as escapes", () => {
    expect(shown("/price%20list")).toBe("/price list");
    expect(shown("/caf%C3%A9")).toBe("/café");
    expect(shown("/projects/caf%C3%A9-%E6%97%A5%E6%9C%AC")).toBe("/projects/café-日本");
  });

  it("shows a badly formed escape as typed, without an error", () => {
    expect(shown("/50%off")).toBe("/50%off");
    expect(shown("/a%E0%A4b%20c")).toBe("/a%E0%A4b c");
    expect(shown("/x%C3%A9%E0")).toBe("/xé%E0");
    expect(shown("/%2541")).toBe("/%2541");
  });

  it("keeps controls and invisible characters escaped", () => {
    expect(shown("/a%0Ab%7F")).toBe("/a%0Ab%7F");
    expect(shown("/%E2%80%AEtxt%E2%80%8B")).toBe("/%E2%80%AEtxt%E2%80%8B");
  });

  it("cuts a long address after decoding, between whole characters", () => {
    const head = `/${"a".repeat(78)}`;
    expect(shown(`${head}%C3%A9${"b".repeat(20)}`)).toBe(`${head}é…`);
    expect(shown(`${head}%F0%9F%98%80${"b".repeat(20)}`)).toBe(`${head}😀…`);
    expect(shown(`/${"a".repeat(79)}`)).toBe(`/${"a".repeat(79)}`);
    expect(shown(`${head}x%E0${"b".repeat(20)}`)).toBe(`${head}x…`);
    expect(shown(`${head}%E0${"b".repeat(20)}`)).toBe(`${head}%E0…`);
  });
});
