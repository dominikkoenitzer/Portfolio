import type { Language } from "@/config/languages";
import type { LocalizedContent } from "./types";

const en: LocalizedContent = {
  tagline: "Study notes whose to-dos and flashcards gather on one Today page.",
  description:
    "A desktop study app for notes, to-dos and flashcards, kept in one SQLite file on your own machine. A checkbox in a note shows up on Today, and a line with :: becomes a flashcard.",
  tags: ["Electron", "React", "TypeScript", "SQLite", "FSRS"],
};

const de: LocalizedContent = {
  tagline: "Lernnotizen, deren To-dos und Karteikarten sich auf einer Heute-Seite sammeln.",
  description:
    "Eine Lern-App für den Desktop mit Notizen, To-dos und Karteikarten, gespeichert in einer SQLite-Datei auf dem eigenen Rechner. Eine Checkbox in einer Notiz erscheint auf der Heute-Seite, eine Zeile mit :: wird zur Karteikarte.",
  tags: ["Electron", "React", "TypeScript", "SQLite", "FSRS"],
};

const fr: LocalizedContent = {
  tagline: "Des notes d'étude dont les tâches et les cartes se retrouvent sur une seule page.",
  description:
    "Une app d'étude pour le bureau, avec notes, tâches et cartes mémoire, conservées dans un seul fichier SQLite sur votre machine. Une case à cocher dans une note apparaît sur la page Aujourd'hui, et une ligne avec :: devient une carte.",
  tags: ["Electron", "React", "TypeScript", "SQLite", "FSRS"],
};

const zh: LocalizedContent = {
  tagline: "笔记里写下的待办和抽认卡，都汇集到同一个“今天”页面。",
  description:
    "一个桌面学习应用，包含笔记、待办和抽认卡，全部保存在你自己电脑上的一个 SQLite 文件里。笔记里的复选框会出现在“今天”页面上，带 :: 的一行会变成一张抽认卡。",
  tags: ["Electron", "React", "TypeScript", "SQLite", "FSRS"],
};

export const inkling: Record<Language, LocalizedContent> = { en, de, fr, zh };
