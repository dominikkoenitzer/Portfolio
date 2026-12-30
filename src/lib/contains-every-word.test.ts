// The project list's filter on made-up cards, so it runs without the real catalogue.
import { describe, expect, it } from "vitest";

import { containsEveryWord, normalizeText } from "./search";

// Title, tagline, description, year, date label, then tags: the fields the list searches.
const cards: Record<string, string[]> = {
  quill: ["Quill", "A tiny note taker", "Keeps notes offline in the browser.", "2031", "Mar 2031", "React", "Vite"],
  crane: ["Crane", "Générateur de grues", "Un outil pour dessiner des grues.", "2032", "janv. 2032", "Rust", "WebGL"],
  lotus: ["Lotus", "网站维护工具", "一个用于网站维护的小工具。", "2030", "2030年5月", "TypeScript", "react"],
};
const kept = (query: string) =>
  Object.entries(cards)
    .filter(([, fields]) => containsEveryWord(fields, query))
    .map(([slug]) => slug);

const words = (fields: string[]) =>
  fields.flatMap((field, i) => field.split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1).map((w) => ({ w, i })));

describe("containsEveryWord", () => {
  it("keeps a card for two words from different fields, in either order, with any blanks between", () => {
    for (const [slug, fields] of Object.entries(cards)) {
      const all = words(fields);
      for (const a of all) {
        for (const b of all) {
          if (a.i === b.i) continue;
          for (const gap of [" ", "  ", "\t", " , "]) {
            const query = `${a.w}${gap}${b.w}`;
            expect(kept(query), query).toContain(slug);
          }
        }
      }
    }
  });

  it("keeps a card for the same words swapped inside one field", () => {
    expect(kept("taker note")).toEqual(["quill"]);
    expect(kept("offline notes keeps")).toEqual(["quill"]);
  });

  it("keeps a card for two blanks between words written side by side", () => {
    expect(kept("tiny  note")).toEqual(["quill"]);
    expect(kept("  tiny note  ")).toEqual(["quill"]);
  });

  it("drops a card that lacks one of the words", () => {
    expect(kept("quill rust")).toEqual([]);
    expect(kept("react rust")).toEqual([]);
    expect(kept("react 2031")).toEqual(["quill"]);
  });

  it("still finds every stretch of a card's text typed as it stands", () => {
    for (const [slug, fields] of Object.entries(cards)) {
      const text = fields.join(" ");
      for (let start = 0; start < text.length; start += 3) {
        for (const length of [2, 7, 15, 40]) {
          const query = text.slice(start, start + length);
          if (!query.trim()) continue;
          expect(kept(query), query).toContain(slug);
        }
      }
    }
  });

  it("folds accents on both sides", () => {
    expect(kept("generateur grues")).toEqual(["crane"]);
    expect(kept("GRUES Générateur")).toEqual(["crane"]);
    expect(kept("Crâne")).toEqual(["crane"]);
    expect(normalizeText("Générateur")).toBe("generateur");
  });

  it("finds Chinese words, alone, apart and run into Latin ones", () => {
    expect(kept("网站维护")).toEqual(["lotus"]);
    expect(kept("工具 网站")).toEqual(["lotus"]);
    expect(kept("react网站")).toEqual(["lotus"]);
    expect(kept("网站 vite")).toEqual([]);
  });

  it("looks for a query with no word in it as typed", () => {
    expect(kept("。")).toEqual(["lotus"]);
    expect(kept("!")).toEqual([]);
  });
});
