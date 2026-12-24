import type { Language } from "@/config/languages";
import type { LocalizedContent } from "./types";

const en: LocalizedContent = {
  tagline: "Tiles your Windows desktop from the keyboard, and always gives it back.",
  description:
    "A tiling window manager for Windows, written in Rust. It tiles real windows, binds its own keys, and brings back every window it hid, even after a crash.",
  tags: ["Rust", "Win32", "Windows", "Systems"],
};

const de: LocalizedContent = {
  tagline: "Kachelt deinen Windows-Desktop per Tastatur und gibt ihn immer zurück.",
  description:
    "Ein Tiling-Fenstermanager für Windows, geschrieben in Rust. Er kachelt echte Fenster, belegt seine eigenen Tasten und holt jedes Fenster zurück, das er versteckt hat, auch nach einem Absturz.",
  tags: ["Rust", "Win32", "Windows", "Systems"],
};

const fr: LocalizedContent = {
  tagline: "Range votre bureau Windows en mosaïque au clavier, et vous le rend toujours.",
  description:
    "Un gestionnaire de fenêtres en mosaïque pour Windows, écrit en Rust. Il range de vraies fenêtres en mosaïque, gère ses propres raccourcis et fait revenir chaque fenêtre qu'il a cachée, même après un plantage.",
  tags: ["Rust", "Win32", "Windows", "Systems"],
};

const zh: LocalizedContent = {
  tagline: "用键盘把 Windows 桌面平铺整齐，用完总会把桌面还给你。",
  description:
    "一个用 Rust 写的 Windows 平铺窗口管理器。它平铺的是真实的窗口，自己绑定快捷键，并且会把它藏起的每个窗口都找回来，哪怕是在崩溃之后。",
  tags: ["Rust", "Win32", "Windows", "Systems"],
};

export const mochi: Record<Language, LocalizedContent> = { en, de, fr, zh };
