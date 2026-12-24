import type { Language } from "@/config/languages";
import type { LocalizedContent } from "./types";

export const punds: Record<Language, LocalizedContent> = {
  en: {
    tagline: "My link hub, built as a shrine garden on an island above the clouds and rendered live in the browser.",
    description:
      "Shrine is my one-page link hub: a quiet shrine garden on an island above the clouds, rendered live in the browser with Three.js. Look around with the pointer, walk up to the rack and open one of the three wooden plaques.",
    tags: ["React", "TypeScript", "Three.js", "Accessibility"],
  },
  de: {
    tagline: "Mein Link-Hub, gebaut als Schreingarten auf einer Insel über den Wolken und live im Browser gerendert.",
    description:
      "Shrine ist mein einseitiger Link-Hub: ein stiller Schreingarten auf einer Insel über den Wolken, live im Browser mit Three.js gerendert. Mit dem Zeiger umsehen, zum Gestell gehen und eine der drei Holztafeln öffnen.",
    tags: ["React", "TypeScript", "Three.js", "Accessibility"],
  },
  fr: {
    tagline: "Mon hub de liens, construit comme un jardin de sanctuaire sur une île au-dessus des nuages et rendu en direct dans le navigateur.",
    description:
      "Shrine est mon hub de liens en une page : un jardin de sanctuaire paisible sur une île au-dessus des nuages, rendu en direct dans le navigateur avec Three.js. Regardez autour de vous avec le pointeur, approchez-vous du portant et ouvrez l'une des trois plaques de bois.",
    tags: ["React", "TypeScript", "Three.js", "Accessibility"],
  },
  zh: {
    tagline: "我的链接中枢，做成云海之上一座岛屿上的神社庭园，在浏览器里实时渲染。",
    description:
      "Shrine 是我的单页链接中枢：云海之上一座岛屿上安静的神社庭园，用 Three.js 在浏览器里实时渲染。用指针环顾四周，走到木架前，打开三块木牌中的一块。",
    tags: ["React", "TypeScript", "Three.js", "Accessibility"],
  },
};
