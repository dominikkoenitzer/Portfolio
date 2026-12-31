import { BackupDemo, PathDemo, UninstallDemo } from "../demos/oxidize";
import type { Story } from "../types";

/** Oxidize, written as a case study around its live demos. */
export const story: Story = {
  lead: "A Windows uninstaller that also removes what programs leave behind, and backs up every piece first if you ask it to.",
  hero: {
    name: "oxidize-overview",
    dark: "oxidize-overview-dark",
    width: 2880,
    height: 1800,
    alt: "The Oxidize window: a list of made-up programs with their sizes, Quillmark selected, and its details and footprint on the right",
  },
  opening: [
    "Uninstalling a program on Windows removes the program. What it wrote around itself usually stays: registry keys, folders in AppData, scheduled tasks, PATH entries. Some of it keeps acting, like a task that still points at an exe that is gone.",
    "Finding that is easy. Being sure it is junk, and being able to take it back when you were wrong, is the job. So Oxidize shows what it found before it removes anything, and with backups turned on it can put every piece back.",
    { Demo: UninstallDemo },
  ],
  sections: [
    {
      id: "matching",
      heading: "Knowing what belongs to whom",
      blocks: [
        "Most of the work went into the scanner, and most of that was taking matches away. I listed every High match for every program on a machine, read the whole list, and turned each wrong one into a rule.",
        {
          points: [
            { term: "Two proofs", text: "The program's name and a second proof, such as lying in its install folder, make High. Only High goes unless you ask." },
            { term: "Name alone", text: "Medium. A match on part of the name is Low." },
            { term: "One word", text: "Counts as a program's name only if the name is that one word, four letters or more." },
            { term: "Shared folder", text: "A folder with another program installed inside it is left alone." },
            { term: "Vendor folder", text: "Searched for the program's own folders, and listed whole only when nothing else of that vendor is installed." },
            { term: "Your own files", text: "A program folder that may hold some is kept unless you ask, and the file is named." },
          ],
        },
      ],
    },
    {
      id: "backups",
      heading: "With a backup, everything comes back",
      blocks: [
        "A removal is permanent unless you turn on a backup, with --backup or Back up before deleting in the window. Then each registry key is exported before it is deleted, and the export is checked, not trusted. Files are moved into a backup that keeps their paths, and a manifest records every step so a restore can replay it backwards.",
        { Demo: BackupDemo },
        "I proved the round trip on a fake program with everything a real one leaves. Removed and restored twice, every file came back with the same SHA-256 and every registry value with its original type.",
      ],
    },
    {
      id: "waiting",
      heading: "An exit code is only a hint",
      blocks: [
        "Plenty of uninstallers copy themselves to the temp folder, start the copy and exit at once with a zero. So Oxidize waits for evidence: it keeps waiting while anything of the uninstaller still runs, and only then looks whether the program's uninstall entry is gone. The first version matched processes by name and could wait for a launcher that never ends.",
        {
          code: {
            file: "src/uninstall/wait.rs",
            text: `let start = Instant::now();
// A list that cannot be read tells nothing, so the wait goes on.
while alive() != Some(false) {
    if start.elapsed() >= max {
        return Done::Running;
    }
    std::thread::sleep(pause);
}
if registered() {
    Done::Registered
} else {
    Done::Gone
}`,
            caption: "Gone means that nothing of the uninstaller runs and its entry has left the registry.",
          },
        },
      ],
    },
    {
      id: "protected",
      heading: "Protected folders, however they are spelled",
      blocks: [
        "The worst bug I found was a string comparison. Oxidize refused C:\\Windows, yet C:/Windows, C:\\Windows. and the short name C:\\PROGRA~1 walked past the check, and a few fake registry entries got it to offer 15.8 GB of Program Files at High.",
        "Now every path is resolved the way Windows resolves it before it is compared, and Windows' own folders, Program Files, drive roots and profile roots are refused outright.",
        { Demo: PathDemo },
      ],
    },
    {
      id: "now",
      heading: "Where it stands",
      blocks: [
        "Oxidize is a command line and a window over one engine, and every command has a dry run that leaves the machine unchanged. Clean up clears temp files, crash dumps and caches for good, around folders it never touches, and it says so first.",
        {
          still: {
            name: "oxidize-cleanup",
            dark: "oxidize-cleanup-dark",
            width: 2880,
            height: 1800,
            alt: "The Clean up view of Oxidize, listing categories of files it can clear with what each would free",
            caption: "Clean up shows what each category frees and whether it can be undone, before it touches anything.",
          },
        },
        "Every program I uninstall now goes through it.",
      ],
    },
  ],
};
