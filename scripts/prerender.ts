/**
 * Emits a real HTML file per route after `vite build`.
 *
 * The app is a client-rendered SPA, so every URL used to serve the same
 * `index.html`, meaning every route advertised the *home page's* title,
 * description, canonical and OG image. Google runs JS and coped, but link
 * unfurlers (LinkedIn, Slack, WhatsApp, Discord, iMessage) do not: sharing
 * /projects/oxidize previewed as the homepage.
 *
 * This writes dist/<route>/index.html for each route with that route's own
 * metadata patched into the head. The root element is left exactly as Vite emitted
 * it, with the page's words and links in a <noscript> beside it, so React
 * still mounts normally: there is no hydration mismatch to reason
 * about, and no SSR-safety requirement on any component.
 *
 * Run: bun scripts/prerender.ts   (wired into `bun run build`)
 */
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

import { SITE_CONFIG } from "../src/constants";
import {
  avifImageSrc,
  cardImageSrc,
  getProjects,
  mediumAvifSrc,
  mediumImageSrc,
  PROJECT_CARD_SIZES,
  PROJECT_MEDIUM_WIDTH,
  pictureWidth,
  projectCardAvifSrcSet,
} from "../src/constants/projects";
import {
  getProjectSeoDescription,
  getProjectSeoTitle,
  getServicesFaqs,
} from "../src/config/seo-data";
import {
  createBreadcrumbSchema,
  createFAQSchema,
  createProfilePageSchema,
  createSoftwareApplicationSchema,
  createSoftwareSourceCodeSchema,
  getDefaultCitations,
} from "../src/lib/seo-utils";
import { translations } from "../src/lib/translations";
import type { Story } from "../src/pages/story/types";
import {
  esc,
  NOT_FOUND_DESCRIPTION,
  notFoundHead,
  notFoundTitle,
  setMeta,
  UNLISTED_ROUTES,
  unlistedHead,
} from "./head-meta";
import { pageText, siteLinks } from "./page-text";

const DIST = join(process.cwd(), "dist");
const seo = translations.en.seo;

interface Page {
  route: string;
  title: string;
  description: string;
  keywords: string;
  image: string;
  /** og:type. Must match what the page passes to `<SEO type>`, or the head
   *  ends up with a prerendered `website` arguing with a Helmet `article`. */
  ogType: "website" | "article";
  /**
   * Route-specific JSON-LD, on top of the three site-wide graphs already in the
   * shell (Person, WebSite, ProfessionalService).
   */
  jsonLd: object[];
}

const STATIC: Array<[route: string, key: keyof typeof seo, image: string]> = [
  ["/", "home", "/og-image.png"],
  ["/about", "about", "/og/about.png"],
  ["/experience", "experience", "/og/experience.png"],
  ["/skills", "skills", "/og/skills.png"],
  ["/projects", "projects", "/og/projects.png"],
  ["/services", "services", "/og/services.png"],
  ["/contact", "contact", "/og/contact.png"],
  ["/donate", "donate", "/og/donate.png"],
  ["/privacy", "privacy", "/og-image.png"],
];

const citations = getDefaultCitations();

/**
 * The page-specific structured data worth baking into the static document.
 *
 * Everything a page passes to `<SEO>` is emitted by Helmet, i.e. only after
 * React has run. Google renders JS and sees it; the crawlers that do not
 * (Bingbot's non-render pass, LinkedIn, Slack, and every AI crawler) see the
 * head of this file and nothing else, because the root they receive is
 * empty. So the highest-value graphs are emitted here too.
 *
 * Both copies come from the same helpers the pages call, so the static tag and
 * the Helmet-appended one are the same object rather than two disagreeing ones.
 * Same trade-off the robots/canonical pair already makes.
 */
const staticSchemas = (route: string, pageName?: string): object[] => {
  const url = `${SITE_CONFIG.url}${route}`;
  const graphs: object[] = [];

  // Breadcrumbs are how a nested route gets a trail instead of a bare URL in
  // the result. Returns null on "/", which has no trail to show.
  const breadcrumb = createBreadcrumbSchema(url, pageName);
  if (breadcrumb) graphs.push(breadcrumb);

  // Services is the one page that renders the FAQ, so it is the one page allowed
  // to claim it. English, because that is what
  // this document says and what Googlebot resolves to.
  // The About page is his profile page; Google reads it as such only when the
  // ProfilePage graph is in the served document.
  if (route === "/about") graphs.push(createProfilePageSchema());

  if (route === "/services") {
    const faq = createFAQSchema(getServicesFaqs("en"), citations);
    if (faq) graphs.push(faq);
  }

  return graphs;
};

const pages: Page[] = STATIC.map(([route, key, image]) => {
  const entry = seo[key] as {
    title: string;
    description: string;
    keywords: string;
  };
  return {
    route,
    title: entry.title,
    description: entry.description,
    keywords: entry.keywords,
    image,
    ogType: "website",
    jsonLd: staticSchemas(route),
  };
});

// Title, description and keywords are exactly what ProjectDetails passes to
// <SEO>, so a reader of the served document and of the rendered page get the
// same text. getProjectSeoTitle is language-neutral for that reason; the
// description is the English one, which is what Googlebot resolves to.
for (const p of getProjects("en")) {
  pages.push({
    route: `/projects/${p.slug}`,
    title: getProjectSeoTitle(p.slug, p.title),
    description: getProjectSeoDescription(p).slice(0, 300),
    keywords: `${p.title} ${seo.projectDetailsKeywordsSuffix}, ${p.tags.join(", ")}, Dominik Könitzer, Dominik Koenitzer`,
    image: `/og/projects/${p.slug}.png`,
    // ProjectDetails passes type="article" to <SEO>.
    ogType: "article",
    jsonLd: [
      // The crumb carries the title, as ProjectDetails passes it to <SEO>.
      ...staticSchemas(`/projects/${p.slug}`, p.title),
      createSoftwareSourceCodeSchema(p),
      // Same rule as ProjectDetails: a project that runs only locally is
      // described by its source, not offered as an application.
      ...(p.liveUrl || p.downloadUrl ? [createSoftwareApplicationSchema(p)] : []),
    ],
  });
}

/*
 * The catalogue card serves a downscaled copy of each screenshot as its first
 * `srcset` candidate (`scripts/gen-card-images.ts`). Nothing at build time
 * imports those files, so a project added without running the generator would
 * ship a candidate that 404s for every 1x visitor, and the card would show the
 * browser's broken-image box. Check the files are there while there is still a
 * build to fail.
 */
const missingCards = getProjects("en")
  .filter((p) => p.image && !p.imageIcon)
  .flatMap((p) => [
    cardImageSrc(p.image as string),
    // The two AVIF candidates the card offers ahead of the JPEGs.
    avifImageSrc(cardImageSrc(p.image as string)),
    mediumAvifSrc(p.image as string, p.imageWidth),
    // The 1600px middle copy of every wider picture, which the card and the
    // reading column offer before the full capture.
    ...[p.image as string, ...(p.gallery ?? [])]
      .filter((picture) => pictureWidth(picture) > PROJECT_MEDIUM_WIDTH)
      .map(mediumImageSrc),
  ])
  .filter((card) => !existsSync(join(process.cwd(), "public", card)));

if (missingCards.length > 0) {
  console.error(
    `prerender: no catalogue copy for ${missingCards.join(", ")}\n` +
      "  Run `bun scripts/gen-card-images.ts`.",
  );
  process.exit(1);
}

/** The project the catalogue opens on: newest is the default sort. */
const firstCard = getProjects("en").at(-1);

// A route that reaches the router but not this list ships with no file behind
// it, and Vercel answers 404 for a path with no file. That is invisible in dev
// (the dev server has no prerender step) and invisible in the browser (the app
// boots from 404.html and client-routes to the right page anyway), so fail the
// build instead of letting the route rot as a 404 to every crawler.
const routerSrc = await readFile(
  join(process.cwd(), "src", "components", "AnimatedRoutes.tsx"),
  "utf8",
);
const covered = new Set([
  ...pages.map((p) => p.route),
  ...Object.keys(UNLISTED_ROUTES),
]);
const uncovered = [...routerSrc.matchAll(/path="([^"]+)"/g)]
  .map((m) => m[1])
  .filter((p) => p !== "*" && !p.includes(":") && !covered.has(p));

if (uncovered.length > 0) {
  console.error(
    `prerender: routed but not prerendered: ${uncovered.join(", ")}\n` +
      "  Add each one to the STATIC list in scripts/prerender.ts.",
  );
  process.exit(1);
}

/**
 * JSON-LD goes inside a <script>, where HTML escaping does not apply but a
 * literal `</script>` in any string value would end the block early. Only the
 * `</` sequence can do that, and `<\/` is the same character in JSON.
 */
const escJsonLd = (data: object): string =>
  JSON.stringify(data).replace(/<\//g, "<\\/");

/**
 * The no-JavaScript fallback: the page's own words and a link to every other
 * page, inside <noscript> beside the empty root React renders into. It is what
 * a reader without scripting sees, and all the text and links a crawler gets
 * before it renders the page, or ever if it runs no scripts.
 */
const noscriptBlock = (body: string): string =>
  `    <noscript>
      <div class="no-js">
${body}
      </div>
    </noscript>`;

/** Insert the fallback straight after the mount point React owns. */
const withNoscript = (html: string, body: string): string =>
  // A function, so that a "$" in the text is not read as a pattern.
  html.replace(
    /<div id="root"><\/div>/i,
    () => `<div id="root"></div>\n${noscriptBlock(body)}`,
  );

const NEEDS_SCRIPT =
  "<p>Pictures, live demos and the contact form need JavaScript, which is switched off in your browser.</p>";

/** For a document that stands for no listed page: its title, one sentence and the way out. */
const shortText = (title: string, description: string): string =>
  [
    `<p><strong>${esc(title)}</strong></p>`,
    `<p>${esc(description)}</p>`,
    siteLinks("", projects),
  ].join("\n");

const projects = getProjects("en");

const storyOf = async (route: string): Promise<Story | undefined> => {
  const slug = /^\/projects\/(.+)$/.exec(route)?.[1];
  const file = join(process.cwd(), "src", "pages", "story", "stories", `${slug}.ts`);
  if (!slug || !existsSync(file)) return undefined;
  return ((await import(pathToFileURL(file).href)) as { story: Story }).story;
};

const shell = await readFile(join(DIST, "index.html"), "utf8");

let written = 0;
for (const page of pages) {
  const url = `${SITE_CONFIG.url}${page.route === "/" ? "/" : page.route}`;
  // Same rule as <SEO>: the home page leads with the name.
  const fullTitle =
    page.route === "/"
      ? `${SITE_CONFIG.name}: ${page.title}`
      : `${page.title} | ${SITE_CONFIG.name}`;
  const img = `${SITE_CONFIG.url}${page.image}`;

  let html = shell;
  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${esc(fullTitle)}</title>`);

  for (const [k, v] of [
    ["description", page.description],
    ["keywords", page.keywords],
    ["title", fullTitle],
    ["og:title", fullTitle],
    ["og:type", page.ogType],
    ["og:description", page.description],
    ["og:url", url],
    ["og:image", img],
    ["og:image:secure_url", img],
    // <SEO> names the card by the page title; the shell's home alt stayed on
    // every other route's own card until the page ran.
    ["og:image:alt", fullTitle],
    ["twitter:title", fullTitle],
    ["twitter:description", page.description],
    ["twitter:url", url],
    ["twitter:image", img],
    ["twitter:image:alt", fullTitle],
    // Dublin Core is nearly dead as a ranking signal, but the shell's copy
    // names the home URL, so every other route shipped a DC.identifier that
    // disagreed with its own canonical.
    ["DC.identifier", url],
  ] as const) {
    html = setMeta(html, k, v);
  }

  // A per-route file can finally carry a correct canonical. A static one in
  // index.html could not: it would have claimed the home URL on every route,
  // which is exactly the "multiple conflicting canonical URLs" warning noted
  // in index.html.
  html = html.replace(
    /<\/head>/i,
    `  <link rel="canonical" href="${esc(url)}">\n  </head>`,
  );

  if (page.jsonLd.length > 0) {
    const blocks = page.jsonLd
      .map(
        (data) =>
          `  <script type="application/ld+json" data-route>${escJsonLd(data)}</script>`,
      )
      .join("\n");
    html = html.replace(/<\/head>/i, `${blocks}\n  </head>`);
  }

  // Home paints no page title, only the hero in Geist, so the title face's
  // preload there fetched 36 kB nothing used and earned a console warning.
  if (page.route === "/") {
    html = html.replace(
      /\s*<link rel="preload" as="font"[^>]*kaisei-decol[^>]*>/i,
      "",
    );
  }

  // The avatar is the LCP element on /about but lives in a lazy route chunk,
  // so the browser would only discover it after React renders the page. A
  // preload in the head starts that fetch alongside the entry script instead.
  if (page.route === "/about") {
    html = html.replace(
      /<\/head>/i,
      `  <link rel="preload" as="image" href="/dominik-koenitzer.jpg" fetchpriority="high">\n  </head>`,
    );
  }

  // Same trick on the catalogue, where the first card's screenshot is the LCP
  // element. It has to carry the card's own srcset and sizes: a bare href
  // would preload the full-size file and the card would then pick the small
  // one, paying for both. The list opens on the newest project because that is
  // the default sort, and the base array runs oldest first.
  // It names the AVIF set and type the card offers first, so a browser without AVIF skips it.
  if (page.route === "/projects" && firstCard?.image) {
    const srcset = esc(
      projectCardAvifSrcSet(firstCard.image, firstCard.imageWidth),
    );
    html = html.replace(
      /<\/head>/i,
      `  <link rel="preload" as="image" type="image/avif" ` +
        `href="${esc(mediumAvifSrc(firstCard.image, firstCard.imageWidth))}" ` +
        `imagesrcset="${srcset}" imagesizes="${esc(PROJECT_CARD_SIZES)}" ` +
        `fetchpriority="high">\n  </head>`,
    );
  }

  html = withNoscript(
    html,
    [
      pageText(page.route, projects, await storyOf(page.route)),
      NEEDS_SCRIPT,
      siteLinks(page.route, projects),
    ].join("\n"),
  );

  if (!html.includes("<noscript>")) {
    console.error(
      `prerender: no mount point found in the shell, so ${page.route} shipped\n` +
        "  without its no-JS fallback. Did index.html's <div id=\"root\"> change?",
    );
    process.exit(1);
  }

  const out =
    page.route === "/"
      ? join(DIST, "index.html")
      : join(DIST, page.route.slice(1), "index.html");
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, html);
  written++;
}

/*
 * Vercel serves a 404.html from the output directory for any path that matches
 * no other file, and does it with a real 404 status. Every route of this site
 * is a real file (written above), so there is deliberately no catch-all rewrite
 * in vercel.json: one would have to answer 200 and turn every junk URL into a
 * soft 404. This document is the same shell, so the app still boots and
 * client-routes normally, it just tells crawlers the truth before any
 * JavaScript runs: noindex in all three bot tags, and no canonical or og:url
 * claiming some other page.
 */
const notFound = withNoscript(
  notFoundHead(shell, SITE_CONFIG.name),
  shortText(notFoundTitle(SITE_CONFIG.name), NOT_FOUND_DESCRIPTION),
);
await writeFile(join(DIST, "404.html"), notFound);

// The unlisted pages get a file of their own, so they answer 200 rather than
// booting from 404.html, with the same noindex head the 404 page carries.
for (const [route, page] of Object.entries(UNLISTED_ROUTES)) {
  const title = `${page.title} | ${SITE_CONFIG.name}`;
  const out = join(DIST, route.slice(1), "index.html");
  await mkdir(dirname(out), { recursive: true });
  await writeFile(
    out,
    withNoscript(unlistedHead(shell, title, page.description), shortText(title, page.description)),
  );
  written++;
}

console.log(`prerender: wrote ${written} route documents and 404.html into dist/`);
