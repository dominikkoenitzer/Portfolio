import type { Language } from "@/config/languages";
import type { LocalizedContent } from "./types";

export const spectrum: Record<Language, LocalizedContent> = {
  en: {
    tagline: "Nine color tools in one browser app, and your images never leave it.",
    description:
      "Spectrum is a client-side color toolkit: pull exact colors out of an image, build gradients and palettes, check WCAG contrast, and simulate color blindness. All in the browser, nothing uploaded.",
    tags: ["Next.js", "TypeScript", "Color", "Accessibility"],
  },
  de: {
    tagline: "Neun Farbwerkzeuge in einer Browser-App, und deine Bilder bleiben darin.",
    description:
      "Spectrum ist ein clientseitiges Farb-Toolkit: exakte Farben aus einem Bild ziehen, Gradienten und Paletten bauen, WCAG-Kontrast prüfen und Farbenblindheit simulieren. Alles im Browser, nichts wird hochgeladen.",
    tags: ["Next.js", "TypeScript", "Color", "Accessibility"],
  },
  fr: {
    tagline: "Neuf outils de couleur dans une seule app web, et vos images n'en sortent pas.",
    description:
      "Spectrum est une boîte à outils couleur côté client : prélever des couleurs exactes dans une image, composer des dégradés et des palettes, vérifier le contraste WCAG et simuler le daltonisme. Tout dans le navigateur, rien n'est envoyé.",
    tags: ["Next.js", "TypeScript", "Color", "Accessibility"],
  },
  zh: {
    tagline: "九个颜色工具放在同一个网页应用里，你的图片从不离开它。",
    description:
      "Spectrum 是一套纯客户端的颜色工具：从图片里取准确的颜色、做渐变与配色、检查 WCAG 对比度、模拟色盲。全在浏览器里跑，什么都不上传。",
    tags: ["Next.js", "TypeScript", "Color", "Accessibility"],
  },
};
