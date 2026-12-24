import type { Language } from "@/config/languages";
import type { LocalizedContent } from "./types";

const en: LocalizedContent = {
  tagline: "Two-factor codes on Windows: Alt+P types the right one for the site.",
  description:
    "Psyche is a Windows app for two-factor codes. Press Alt+P on any 2FA prompt and it types the code for the site in front of you, from a vault that opens only for your Windows account.",
  tags: ["C#", ".NET 10", "WinUI 3", "Windows"],
};

const de: LocalizedContent = {
  tagline: "Zwei-Faktor-Codes unter Windows: Alt+P tippt den richtigen für die Seite ein.",
  description:
    "Psyche ist eine Windows-App für Zwei-Faktor-Codes. Ein Druck auf Alt+P bei jeder 2FA-Abfrage, und Psyche tippt den Code für die Seite vor dir ein, aus einem Tresor, der sich nur für dein Windows-Konto öffnet.",
  tags: ["C#", ".NET 10", "WinUI 3", "Windows"],
};

const fr: LocalizedContent = {
  tagline: "Les codes à deux facteurs sous Windows : Alt+P tape le bon pour le site.",
  description:
    "Psyche est une application Windows pour les codes à deux facteurs. Appuyez sur Alt+P sur n'importe quelle demande 2FA, et elle tape le code du site que vous avez devant vous, depuis un coffre qui ne s'ouvre que pour votre compte Windows.",
  tags: ["C#", ".NET 10", "WinUI 3", "Windows"],
};

const zh: LocalizedContent = {
  tagline: "Windows 上的两步验证码：按 Alt+P，就为当前网站输入对应的那一个。",
  description:
    "Psyche 是一个管理两步验证码的 Windows 应用。在任意 2FA 提示处按 Alt+P，它就会从一个只为你的 Windows 账户打开的保险库里，取出眼前这个网站的验证码并输入。",
  tags: ["C#", ".NET 10", "WinUI 3", "Windows"],
};

export const psyche: Record<Language, LocalizedContent> = { en, de, fr, zh };
