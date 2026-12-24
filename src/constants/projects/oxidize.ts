import type { Language } from "@/config/languages";
import type { LocalizedContent } from "./types";

export const oxidize: Record<Language, LocalizedContent> = {
  en: {
    tagline:
      "A Windows uninstaller that also removes the leftovers, with an undo if you turn on backups.",
    description:
      "A thorough Windows uninstaller written in Rust: it closes what still runs from a program's folders, runs its uninstaller where one is needed, then finds and removes the registry keys, files, services, tasks, firewall rules and PATH entries it left behind. With backups turned on, each one is saved first. Ships as a scriptable CLI and a native egui GUI sharing one engine.",
    tags: ["Rust", "Windows", "CLI", "egui", "Systems"],
  },
  de: {
    tagline:
      "Ein Windows-Deinstallierer, der auch die Reste entfernt und sie mit eingeschaltetem Backup zurückholen kann.",
    description:
      "Ein gründlicher Windows-Deinstallierer in Rust: Er schliesst, was noch aus den Ordnern eines Programms läuft, führt dessen Uninstaller aus, wo einer nötig ist, und entfernt danach die Registry-Schlüssel, Dateien, Dienste, Aufgaben, Firewall-Regeln und PATH-Einträge, die es hinterlassen hat. Mit eingeschaltetem Backup wird jeder Fund zuerst gesichert. Kommt als skriptbare CLI und als native egui-GUI auf einer Engine.",
    tags: ["Rust", "Windows", "CLI", "egui", "Systems"],
  },
  fr: {
    tagline:
      "Un désinstalleur Windows qui retire aussi les restes, et peut les remettre en place si la sauvegarde est activée.",
    description:
      "Un désinstalleur Windows minutieux écrit en Rust : il ferme ce qui tourne encore depuis les dossiers du programme, lance son désinstalleur quand il en faut un, puis trouve et retire les clés de registre, fichiers, services, tâches, règles de pare-feu et entrées PATH laissés derrière. Avec la sauvegarde activée, chacun est d'abord sauvegardé. Livré en CLI scriptable et en GUI egui native, partageant un seul moteur.",
    tags: ["Rust", "Windows", "CLI", "egui", "Systems"],
  },
  zh: {
    tagline: "一个连残留也一并清掉的 Windows 卸载工具，开启备份后还可以撤销。",
    description:
      "一个用 Rust 写的彻底的 Windows 卸载工具：先关掉还在从程序文件夹里运行的进程，需要时再跑程序自带的卸载器，然后找出并清掉它留下的注册表项、文件、服务、计划任务、防火墙规则和 PATH 条目。开启备份后，每一项都会先备份。同时提供可脚本化的 CLI 和原生 egui 图形界面，共用同一个引擎。",
    tags: ["Rust", "Windows", "CLI", "egui", "Systems"],
  },
};
