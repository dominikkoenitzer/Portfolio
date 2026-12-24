import type { Language } from "@/config/languages";
import type { LocalizedContent } from "./types";

export const time: Record<Language, LocalizedContent> = {
  en: {
    tagline: "A web clock synced over NTP that stays right when your device is not.",
    description:
      "An NTP-synced web clock, usually accurate to within hundredths of a second, that puts the corrected time on one bare screen: the date, the ISO week, the timezone and its offset, and how far your own clock is off.",
    tags: ["Next.js", "TypeScript", "NTP", "Intl"],
  },
  de: {
    tagline: "Eine per NTP synchronisierte Web-Uhr, die stimmt, auch wenn dein Gerät falsch geht.",
    description:
      "Eine NTP-synchronisierte Web-Uhr, meist genau auf Hundertstelsekunden, die die korrigierte Zeit auf einen nackten Bildschirm stellt: das Datum, die ISO-Kalenderwoche, die Zeitzone und ihren Offset, und wie weit die eigene Uhr danebenliegt.",
    tags: ["Next.js", "TypeScript", "NTP", "Intl"],
  },
  fr: {
    tagline: "Une horloge web synchronisée par NTP, juste même quand votre appareil ne l'est pas.",
    description:
      "Une horloge web synchronisée par NTP, en général juste à quelques centièmes de seconde, qui pose l'heure corrigée sur un seul écran nu : la date, la semaine ISO, le fuseau et son décalage, et l'écart de votre propre horloge.",
    tags: ["Next.js", "TypeScript", "NTP", "Intl"],
  },
  zh: {
    tagline: "经 NTP 校准的网页时钟，就算你的设备走得不准，它也是对的。",
    description:
      "一个用 NTP 校准的网页时钟，误差通常在百分之几秒以内，并把校正后的时间放在一整块空屏上：日期、ISO 周数、时区和它的偏移量，以及你自己的时钟差了多少。",
    tags: ["Next.js", "TypeScript", "NTP", "Intl"],
  },
};
