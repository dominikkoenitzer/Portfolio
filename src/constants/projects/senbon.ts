import type { Language } from "@/config/languages";
import type { LocalizedContent } from "./types";

export const senbon: Record<Language, LocalizedContent> = {
  en: {
    tagline: "My markdown journal, kept out of search engines on purpose.",
    description:
      "Senbon is my markdown journal: plain files with four frontmatter keys, rendered into an unhurried reading page. It runs without a CMS or third-party trackers, and every response carries noindex.",
    tags: ["Next.js", "React 19", "Markdown", "Journal"],
  },
  de: {
    tagline: "Mein Markdown-Journal, mit Absicht aus allen Suchmaschinen herausgehalten.",
    description:
      "Senbon ist mein Markdown-Journal: einfache Dateien mit vier Frontmatter-Feldern, gerendert zu einer Leseseite ohne Eile. Es läuft ohne CMS und ohne Fremdtracker, und jede Antwort trägt noindex.",
    tags: ["Next.js", "React 19", "Markdown", "Journal"],
  },
  fr: {
    tagline: "Mon journal en markdown, tenu exprès à l'écart des moteurs de recherche.",
    description:
      "Senbon est mon journal en markdown : de simples fichiers avec quatre clés de frontmatter, rendus en une page de lecture sans hâte. Il tourne sans CMS ni traqueur tiers, et chaque réponse porte noindex.",
    tags: ["Next.js", "React 19", "Markdown", "Journal"],
  },
  zh: {
    tagline: "我的 markdown 日志，故意不让任何搜索引擎收录。",
    description:
      "Senbon 是我的 markdown 日志：普通文件，四个 frontmatter 字段，渲染成一页不催人的阅读页。它不用 CMS，也没有第三方追踪，每个响应都带着 noindex。",
    tags: ["Next.js", "React 19", "Markdown", "Journal"],
  },
};
