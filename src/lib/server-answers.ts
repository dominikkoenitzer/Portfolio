/** Whether the site can be reached. The browser can say online while the server is not, and a reload then swaps the page for the browser's error page. */
export async function serverAnswers(): Promise<boolean> {
  if (!navigator.onLine) return false;
  try {
    const res = await fetch(window.location.href, {
      cache: "no-store",
      method: "HEAD",
    });
    return res.status < 500;
  } catch {
    return false;
  }
}
