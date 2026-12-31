/**
 * The words and links of each page as plain HTML, for the served document.
 *
 * The app renders into an empty root, so without this a crawler's first read
 * of every route is the same document with another title: no text, and no link
 * to any other page. The prerender step puts this into the document's
 * <noscript>, where it shows to a reader without scripting and to a crawler
 * before it renders the page. It repeats what the page itself says, from the
 * same constants, in English like the rest of the served document.
 */
import { NAV_LINKS } from "../src/constants";
import type { PortfolioProject } from "../src/constants/projects";
import { SKILL_CATEGORIES, skillLabel } from "../src/constants/skills";
import { getTimeline, type TimelineEntry } from "../src/constants/timeline";
import { getServicesFaqs } from "../src/config/seo-data/services";
import { en } from "../src/lib/translations/en";
import type { Block, Story } from "../src/pages/story/types";
import { esc } from "./head-meta";

const h = (level: 1 | 2 | 3, text: string) => `<h${level}>${esc(text)}</h${level}>`;
const p = (text: string) => `<p>${esc(text)}</p>`;
const list = (items: string[]) => `<ul>${items.map((item) => `<li>${item}</li>`).join("")}</ul>`;
const link = (href: string, text: string) => `<a href="${esc(href)}">${esc(text)}</a>`;

const entry = (e: TimelineEntry): string[] => [
  h(3, `${e.role}, ${e.organization}`),
  p(`${e.period}, ${e.location}`),
  list(e.points.map(esc)),
];

const block = (b: Block): string => {
  if (typeof b === "string") return p(b);
  if ("points" in b) return list(b.points.map((point) => esc(`${point.term}: ${point.text}`)));
  if ("code" in b) return p(b.code.caption);
  if ("pair" in b) return p(b.caption);
  if ("still" in b) return b.still.caption ? p(b.still.caption) : "";
  // A live demo has no words of its own here.
  return "";
};

const projectText = (project: PortfolioProject, story?: Story): string[] => {
  const outside = [
    project.downloadUrl && link(project.downloadUrl, en.projectDetails.download),
    project.liveUrl && link(project.liveUrl, en.projectDetails.visitSite),
    project.repoUrl && link(project.repoUrl, en.projectDetails.sourceCode),
  ].filter((item): item is string => Boolean(item));
  return [
    h(1, project.title),
    p(story?.lead ?? project.tagline),
    outside.length > 0 ? list(outside) : "",
    ...(story ? story.opening.map(block) : [p(project.description)]),
    ...(story?.sections ?? []).flatMap((section) => [h(2, section.heading), ...section.blocks.map(block)]),
  ];
};

const PAGES: Record<string, (projects: PortfolioProject[]) => string[]> = {
  "/": () => [h(1, "Dominik Könitzer"), p(en.hero.title), p(en.hero.tagline)],
  "/about": () => {
    const t = en.about;
    return [
      h(1, t.heading),
      p(t.subheading),
      p(t.intro1Before + t.intro1Highlight + t.intro1After),
      p(t.intro2Before + t.intro2Highlight + t.intro2After),
      p(t.intro3Before + t.intro3Highlight + t.intro3After),
      list([
        esc(`${t.cards.educationTitle}: ${t.cards.educationSubtitle}`),
        esc(`${t.cards.languagesTitle}: ${t.cards.languagesSubtitle}`),
      ]),
    ];
  },
  "/experience": () => {
    const t = getTimeline("en");
    return [
      h(1, t.heading),
      p(t.subheading),
      h(2, t.experienceTitle),
      ...t.experience.flatMap(entry),
      h(2, t.educationTitle),
      ...t.education.flatMap(entry),
    ];
  },
  "/skills": () => [
    h(1, en.skills.heading),
    p(en.skills.subheading),
    ...SKILL_CATEGORIES.flatMap((category) => [
      h(2, en.skills.categories[category.key]),
      list(category.skills.map((skill) => esc(skillLabel(skill, en.skills.skillNames)))),
    ]),
  ],
  "/projects": (projects) => [
    h(1, en.projects.heading),
    p(en.projects.subheading),
    p(en.projects.disclosureBody),
    list(
      [...projects]
        .reverse()
        .map((project) => `${link(`/projects/${project.slug}`, project.title)}: ${esc(project.tagline)}`),
    ),
  ],
  "/services": () => [
    h(1, en.services.heading),
    p(en.services.intro),
    ...Object.values(en.services.items).flatMap((item) => [
      h(2, item.title),
      p(item.description),
      list(item.features.map(esc)),
    ]),
    p(en.services.vatNote),
    h(2, en.services.faqTitle),
    ...getServicesFaqs("en").flatMap((faq) => [h(3, faq.question), p(faq.answer)]),
  ],
  "/contact": () => [
    h(1, `${en.contact.headlineLine1} ${en.contact.headlineLine2}`),
    p(en.seo.contact.description),
  ],
  "/donate": () => [
    h(1, `${en.donate.headlineLine1} ${en.donate.headlineLine2}`),
    p(en.donate.intro),
    p(en.donate.paypalNote),
  ],
  "/privacy": () => {
    const s = en.privacy.sections;
    return [
      h(1, en.privacy.title),
      h(2, s.intro.heading),
      p(s.intro.body),
      p(`${s.intro.controllerLabel} ${s.intro.controllerValue}`),
      h(2, s.collection.heading),
      p(`${s.collection.hostingLabel} ${s.collection.hostingBody}`),
      p(`${s.collection.contactLabel} ${s.collection.contactBody}`),
      h(2, s.rights.heading),
      p(s.rights.body),
      h(2, s.impressum.heading),
      p(`${s.impressum.responsibleFor} ${s.impressum.name}, ${s.impressum.city}`),
    ];
  },
};

/** Every page of the site but the one it stands on, so one read of any page finds them all. */
export const siteLinks = (route: string, projects: PortfolioProject[]): string =>
  list(
    [
      ...NAV_LINKS.map((page) => [page.targetId, en.nav[page.name.toLowerCase() as "home"]]),
      ...projects.map((project) => [`/projects/${project.slug}`, project.title]),
      ["/privacy", en.footer.privacyPolicy],
      ["/cv/curriculum-vitae.html", "Curriculum Vitae"],
      ["/cv/lebenslauf.html", "Lebenslauf"],
    ]
      .filter(([href]) => href !== route)
      .map(([href, text]) => link(href, text)),
  );

/** The page's own words. Throws for a route it does not know, which stops the build. */
export const pageText = (route: string, projects: PortfolioProject[], story?: Story): string => {
  const project = projects.find((candidate) => route === `/projects/${candidate.slug}`);
  const lines = project ? projectText(project, story) : PAGES[route]?.(projects);
  if (!lines) throw new Error(`page-text: no text for ${route}. Add it to PAGES in scripts/page-text.ts.`);
  return lines.filter(Boolean).join("\n");
};
