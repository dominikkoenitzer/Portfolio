import type { Language } from "@/config/languages";
import type { LocalizedContent } from "./types";

export const jester: Record<Language, LocalizedContent> = {
  en: {
    tagline: "A fast Windows notepad with tabs, find in files and PDF export.",
    description:
      "Jester is a fast native Windows notepad with tabbed editing, a line-number gutter, find in files and PDF export, all in one portable Jester.exe with no installer.",
    tags: ["C#", "WPF", ".NET 10", "Windows"],
  },
  de: {
    tagline: "Ein schneller Windows-Notizblock mit Tabs, Suche im Ordner und PDF-Export.",
    description:
      "Jester ist ein schneller, nativer Windows-Notizblock mit Tabs, Zeilennummern-Spalte, Suche über ganze Ordner und PDF-Export, alles in einer portablen Jester.exe ohne Installer.",
    tags: ["C#", "WPF", ".NET 10", "Windows"],
  },
  fr: {
    tagline: "Un bloc-notes Windows rapide, avec onglets, recherche dans un dossier et export PDF.",
    description:
      "Jester est un bloc-notes Windows natif et rapide, avec édition par onglets, une gouttière de numéros de ligne, la recherche dans un dossier et l'export PDF, le tout dans un seul Jester.exe portable, sans installateur.",
    tags: ["C#", "WPF", ".NET 10", "Windows"],
  },
  zh: {
    tagline: "一个快速的 Windows 记事本，带标签页、跨文件夹查找和 PDF 导出。",
    description:
      "Jester 是一个快速的原生 Windows 记事本，带标签页编辑、行号栏、跨文件夹查找和 PDF 导出，全部装在一个便携的 Jester.exe 里，不需要安装。",
    tags: ["C#", "WPF", ".NET 10", "Windows"],
  },
};
