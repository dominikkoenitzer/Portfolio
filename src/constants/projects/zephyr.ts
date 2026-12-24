import type { Language } from "@/config/languages";
import type { LocalizedContent } from "./types";

export const zephyr: Record<Language, LocalizedContent> = {
  en: {
    tagline: "A to-do list and a focus timer that work offline, no account needed.",
    description:
      "Zephyr is a local-first productivity PWA: a to-do list and a Pomodoro focus timer in one place. There is no login and no backend, and nothing you enter ever leaves your browser.",
    tags: ["React", "Vite", "Tailwind CSS", "Radix UI", "PWA"],
  },
  de: {
    tagline: "Eine To-do-Liste und ein Fokus-Timer, die offline laufen, ganz ohne Konto.",
    description:
      "Zephyr ist eine local-first Produktivitäts-PWA: eine To-do-Liste und ein Pomodoro-Timer an einem Ort. Es gibt kein Login und kein Backend, und nichts, was du eingibst, verlässt je deinen Browser.",
    tags: ["React", "Vite", "Tailwind CSS", "Radix UI", "PWA"],
  },
  fr: {
    tagline: "Une liste de tâches et un minuteur de focus qui marchent hors ligne, sans compte.",
    description:
      "Zephyr est une PWA de productivité local-first : une liste de tâches et un minuteur Pomodoro au même endroit. Il n'y a ni connexion ni backend, et rien de ce que vous saisissez ne quitte votre navigateur.",
    tags: ["React", "Vite", "Tailwind CSS", "Radix UI", "PWA"],
  },
  zh: {
    tagline: "待办清单加专注计时器，离线可用，不用注册账号。",
    description:
      "Zephyr 是一款本地优先的生产力 PWA：待办清单和番茄钟计时器集于一处。它不用登录，也没有后端，你输入的任何内容都不会离开你的浏览器。",
    tags: ["React", "Vite", "Tailwind CSS", "Radix UI", "PWA"],
  },
};
