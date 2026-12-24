import type { Language } from "@/config/languages";
import type { LocalizedContent } from "./types";

export const entropy: Record<Language, LocalizedContent> = {
  en: {
    tagline: "A password generator that tells you honestly how long a password lasts.",
    description:
      "A password generator and analyzer that runs entirely in the browser: randomness from Web Crypto, a strength estimator I wrote myself, and crack times for five attacker models. Nothing is sent anywhere. Its Windows app, a local password manager on the same engine, types logins with Alt+E.",
    tags: ["Next.js", "TypeScript", "C#", "Web Crypto", "Security"],
  },
  de: {
    tagline: "Ein Passwortgenerator, der dir ehrlich sagt, wie lange ein Passwort hält.",
    description:
      "Ein Passwortgenerator und -analysator, der komplett im Browser läuft: Zufall aus Web Crypto, eine selbst geschriebene Stärkeschätzung und Knackzeiten für fünf Angreifermodelle. Nichts wird irgendwohin gesendet. Die Windows-App, ein lokaler Passwortmanager auf derselben Engine, tippt Logins mit Alt+E ein.",
    tags: ["Next.js", "TypeScript", "C#", "Web Crypto", "Security"],
  },
  fr: {
    tagline: "Un générateur de mots de passe qui dit franchement combien de temps il tiendra.",
    description:
      "Un générateur et analyseur de mots de passe qui tourne entièrement dans le navigateur : aléa issu de Web Crypto, un estimateur de robustesse que j'ai écrit moi-même, et des temps de cassage pour cinq modèles d'attaquant. Rien n'est envoyé nulle part. Son app Windows, un gestionnaire de mots de passe local sur le même moteur, tape les identifiants avec Alt+E.",
    tags: ["Next.js", "TypeScript", "C#", "Web Crypto", "Security"],
  },
  zh: {
    tagline: "一个密码生成器，老实告诉你一个密码能撑多久。",
    description:
      "一个完全在浏览器里跑的密码生成与分析工具：随机数来自 Web Crypto，强度估算由我自己写，破解时间按五种攻击者模型给出。什么都不会被发出去。它的 Windows 应用是基于同一引擎的本地密码管理器，按 Alt+E 就能输入登录信息。",
    tags: ["Next.js", "TypeScript", "C#", "Web Crypto", "Security"],
  },
};
