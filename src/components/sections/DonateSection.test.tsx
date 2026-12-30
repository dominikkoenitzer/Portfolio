import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { beforeAll, describe, expect, it } from "vitest";
import { LanguageContext } from "@/lib/language-context";
import { loadTranslation } from "@/lib/translations";
import { DonateSection } from "./DonateSection";

const LANGUAGES = ["en", "de", "fr", "zh"] as const;

function links(language: (typeof LANGUAGES)[number]) {
  const html = renderToStaticMarkup(
    <MemoryRouter>
      <LanguageContext.Provider
        value={{
          detectedLanguage: language,
          detectedLanguageCode: language,
          followBrowserLanguage: () => {},
          language,
          setLanguage: () => {},
        }}
      >
        <DonateSection />
      </LanguageContext.Provider>
    </MemoryRouter>,
  );
  return [...html.matchAll(/href="https:\/\/www\.paypal\.com\/paypalme\/[^/"]+([^"]*)"/g)].map(
    (match) => match[1],
  );
}

describe("DonateSection amounts", () => {
  beforeAll(async () => {
    await Promise.all(LANGUAGES.map((language) => loadTranslation(language)));
  });

  // A bare number opens in the account's own default currency.
  it.each(LANGUAGES)("names the currency in each fixed amount's link in %s", (language) => {
    expect(links(language)).toEqual(["/5CHF", "/15CHF", "/30CHF", ""]);
  });
});
