// The reload a tab left open across a deploy runs, held back while the contact form holds an unsent message.

let holds = 0;
let waiting: (() => void) | null = null;

/** Holds a reload back until the returned function is called. */
export function holdReload(): () => void {
  holds += 1;
  let gone = false;
  return () => {
    if (gone) return;
    gone = true;
    holds -= 1;
    if (holds > 0 || !waiting) return;
    const run = waiting;
    waiting = null;
    run();
  };
}

/** Runs `reload` now, or once nothing holds it back. */
export function reloadWhenFree(reload: () => void): void {
  if (holds === 0) {
    reload();
    return;
  }
  waiting = reload;
}

/** Whether the contact form holds a reload back: while a message stands unsent and while the confirmation shows. */
export function holdsReload(
  unsent: boolean,
  status: "idle" | "sending" | "sent",
): boolean {
  return unsent || status === "sent";
}

/** Forgets every hold and any reload waiting on one. */
export function resetReloadHold(): void {
  holds = 0;
  waiting = null;
}
