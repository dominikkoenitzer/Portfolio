import type { Language } from "@/config/languages";
import type { LocalizedContent } from "./types";

export const flow: Record<Language, LocalizedContent> = {
  en: {
    tagline: "A macro recorder and auto-clicker for Windows, in one small exe.",
    description:
      "A Windows desktop app in C++17 that records mouse and keyboard macros, replays them on a high-resolution timer, and runs a high-speed auto-clicker. One statically linked exe, nothing to install.",
    tags: ["C++", "Win32", "GDI+", "Automation", "Low-latency"],
  },
  de: {
    tagline: "Makrorekorder und Autoklicker für Windows, in einer kleinen Exe.",
    description:
      "Eine Windows-Desktop-App in C++17, die Maus- und Tastaturmakros aufnimmt, sie mit einem hochauflösenden Timer abspielt und einen Hochgeschwindigkeits-Autoklicker mitbringt. Eine statisch gelinkte Exe, nichts zu installieren.",
    tags: ["C++", "Win32", "GDI+", "Automation", "Low-latency"],
  },
  fr: {
    tagline: "Un enregistreur de macros et un auto-clicker pour Windows, en un petit exe.",
    description:
      "Une application Windows en C++17 qui enregistre des macros souris et clavier, les rejoue sur un minuteur haute résolution, et embarque un auto-clicker à haute vitesse. Un exe lié statiquement, rien à installer.",
    tags: ["C++", "Win32", "GDI+", "Automation", "Low-latency"],
  },
  zh: {
    tagline: "Windows 上的宏录制器和连点器，装在一个小巧的 exe 里。",
    description:
      "一个用 C++17 写的 Windows 桌面程序：录制鼠标与键盘宏，用高精度计时器回放，另带一个高速连点器。静态链接的单个 exe，无需安装。",
    tags: ["C++", "Win32", "GDI+", "Automation", "Low-latency"],
  },
};
