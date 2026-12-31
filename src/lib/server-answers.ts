/** Whether the site can be reached. The browser can say online while the server is not, and a reload then swaps the page for the browser's error page. */
export async function serverAnswers(): Promise<boolean> {
  if (!navigator.onLine) return false;
  try {
    const res = await fetch(window.location.href, {
      cache: "no-store",
      method: "HEAD",
      signal: AbortSignal.timeout(5000),
    });
    if (res.status >= 500) return false;
    await fetchFailedFiles();
    return true;
  } catch {
    return false;
  }
}

/** Fetches the scripts that never arrived; it never fails. WebKit keeps a file that failed as failed, across a reload too, until something fetches it past the cache. */
export async function fetchFailedFiles(): Promise<void> {
  try {
    const entries = performance.getEntriesByType(
      "resource",
    ) as PerformanceResourceTiming[];
    const arrived = new Set(
      entries.filter((entry) => entry.decodedBodySize > 0).map((e) => e.name),
    );
    const links = document.querySelectorAll<HTMLLinkElement>(
      'link[rel="modulepreload"]',
    );
    const files = new Set([
      ...entries.map((entry) => entry.name),
      ...Array.from(links, (link) => link.href),
    ]);
    const missing = [...files].filter(
      (url) =>
        url.startsWith(`${window.location.origin}/assets/`) &&
        url.endsWith(".js") &&
        !arrived.has(url),
    );
    await Promise.allSettled(
      missing.map((url) =>
        fetch(url, { cache: "reload", signal: AbortSignal.timeout(5000) }),
      ),
    );
  } catch {
    // The reload is still worth offering.
  }
}
