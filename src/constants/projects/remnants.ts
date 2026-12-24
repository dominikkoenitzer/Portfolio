import type { Language } from "@/config/languages";
import type { LocalizedContent } from "./types";

export const remnants: Record<Language, LocalizedContent> = {
  en: {
    tagline: "A quiet build of the VS Code editor, with all AI and telemetry removed.",
    description:
      "Remnants is a code editor for Windows, macOS and Linux: my personal build of Code - OSS with Copilot, chat, agents, telemetry and the sign-in prompts cut out, and the editor, terminal, Git and debugger left fully intact.",
    tags: ["TypeScript", "Electron", "Privacy"],
  },
  de: {
    tagline: "Ein ruhiger Build des Editors VS Code, ohne jede KI und ohne Telemetrie.",
    description:
      "Remnants ist ein Code-Editor für Windows, macOS und Linux: mein persönlicher Build von Code - OSS, aus dem Copilot, Chat, Agenten, Telemetrie und die Sign-in-Aufforderungen herausgeschnitten sind, während Editor, Terminal, Git und Debugger vollständig erhalten bleiben.",
    tags: ["TypeScript", "Electron", "Privacy"],
  },
  fr: {
    tagline: "Un build calme de l'éditeur VS Code, sans IA ni télémétrie.",
    description:
      "Remnants est un éditeur de code pour Windows, macOS et Linux : mon build personnel de Code - OSS, avec Copilot, le chat, les agents, la télémétrie et les invites de connexion retirés, et l'éditeur, le terminal, Git et le débogueur laissés entièrement intacts.",
    tags: ["TypeScript", "Electron", "Privacy"],
  },
  zh: {
    tagline: "一个安静的 VS Code 编辑器构建版，去掉了所有 AI 和遥测。",
    description:
      "Remnants 是一个适用于 Windows、macOS 和 Linux 的代码编辑器：我自己的 Code - OSS 构建版本，剔掉了 Copilot、聊天面板、智能体、遥测和登录提示，而编辑器、终端、Git 和调试器完整保留。",
    tags: ["TypeScript", "Electron", "Privacy"],
  },
};
