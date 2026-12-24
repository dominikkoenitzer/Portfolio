import type { Language } from "@/config/languages";
import type { LocalizedContent } from "./types";

export const portfolio: Record<Language, LocalizedContent> = {
  en: {
    tagline: "The site you are reading, in four languages and quick on every page.",
    description:
      "My personal portfolio: a fast React single-page app with hand-rolled i18n in four languages, JSON-LD structured data on every page, a real prerendered HTML file per route, and a WebGL background that stays off the critical path.",
    tags: ["React", "TypeScript", "Vite", "SEO"],
  },
  de: {
    tagline: "Die Website, die du gerade liest: vier Sprachen, jede Seite schnell geladen.",
    description:
      "Mein persönliches Portfolio: eine schnelle React-Single-Page-App mit selbst geschriebener i18n in vier Sprachen, JSON-LD auf jeder Seite, einer echten vorgerenderten HTML-Datei pro Route und einem WebGL-Hintergrund, der vom kritischen Pfad wegbleibt.",
    tags: ["React", "TypeScript", "Vite", "SEO"],
  },
  fr: {
    tagline: "Le site que vous lisez, en quatre langues et rapide sur chaque page.",
    description:
      "Mon portfolio personnel : une application React monopage rapide avec une i18n écrite à la main en quatre langues, des données structurées JSON-LD sur chaque page, un vrai fichier HTML prérendu par route, et un fond WebGL qui reste hors du chemin critique.",
    tags: ["React", "TypeScript", "Vite", "SEO"],
  },
  zh: {
    tagline: "你正在读的这个网站，四种语言，每一页都打开得很快。",
    description:
      "我的个人作品集：一个快速的 React 单页应用，四种语言的 i18n 由我自己写，每页都有 JSON-LD 结构化数据，每条路由都对应一个真实的预渲染 HTML 文件，还有一层不占关键路径的 WebGL 背景。",
    tags: ["React", "TypeScript", "Vite", "SEO"],
  },
};
