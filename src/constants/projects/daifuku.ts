import type { Language } from "@/config/languages";
import type { LocalizedContent } from "./types";

const en: LocalizedContent = {
  tagline: "A grid of AI coding agents whose borders show which one needs you.",
  description:
    "A Windows tool, written in Rust, for running many AI coding agents at once. One key opens a fleet of terminals in a grid, and each terminal's border shows whether its agent is working, waiting for you, done or failed.",
  tags: ["Rust", "Win32", "Windows", "AI agents"],
};

const de: LocalizedContent = {
  tagline: "KI-Coding-Agenten im Raster, deren Rahmen zeigen, welcher dich gerade braucht.",
  description:
    "Ein Windows-Werkzeug in Rust, um viele KI-Coding-Agenten gleichzeitig laufen zu lassen. Eine Taste öffnet eine Flotte von Terminals in einem Raster, und der Rahmen jedes Terminals zeigt, ob sein Agent arbeitet, auf dich wartet, fertig ist oder gescheitert ist.",
  tags: ["Rust", "Win32", "Windows", "KI-Agenten"],
};

const fr: LocalizedContent = {
  tagline: "Une grille d'agents de code IA dont les bordures montrent lequel vous attend.",
  description:
    "Un outil Windows, écrit en Rust, pour faire tourner beaucoup d'agents de code IA à la fois. Une touche ouvre une flotte de terminaux en grille, et la bordure de chaque terminal montre si son agent travaille, vous attend, a fini ou a échoué.",
  tags: ["Rust", "Win32", "Windows", "Agents IA"],
};

const zh: LocalizedContent = {
  tagline: "排成网格的 AI 编程智能体，看边框就知道哪个在等你。",
  description:
    "一个用 Rust 写的 Windows 工具，用来同时运行许多 AI 编程智能体。一个快捷键就能把一组终端排成网格打开，每个终端的边框显示它的智能体是在工作、在等你、已完成还是失败了。",
  tags: ["Rust", "Win32", "Windows", "AI 智能体"],
};

export const daifuku: Record<Language, LocalizedContent> = { en, de, fr, zh };
