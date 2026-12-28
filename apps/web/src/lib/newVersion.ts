import { useCallback, useEffect, useState } from 'react';

/** How often an open tab looks for a new version. */
const CHECK_EVERY = 30 * 60_000;
/** Coming back to the tab checks at once, but not more often than this. */
const CHECK_AGAIN_AFTER = 60_000;

/**
 * The site's own scripts and styles a page starts with. The build names them after their content,
 * so other names mean another version, and a release that didn't touch the website isn't one.
 */
export function pageVersion(doc: Document): string | null {
  const files = [
    ...doc.querySelectorAll('script[type="module"][src], link[rel="stylesheet"][href]'),
  ]
    .map((el) => new URL(el.getAttribute('src') ?? el.getAttribute('href')!, location.origin))
    .filter((url) => url.origin === location.origin)
    .map((url) => url.pathname);
  return files.length ? files.sort().join(' ') : null;
}

/** Loads the page again, which brings the newest version. Only ever when someone presses Refresh. */
export const refreshPage = () => window.location.reload();

/** Read as the page starts, before anything can add files of its own. */
const startedWith = pageVersion(document);

/** The version the server hands out now; null when it can't tell (offline, mid-deploy, a Wi-Fi sign-in page). */
async function servedVersion(): Promise<string | null> {
  try {
    const res = await fetch('/', { cache: 'no-cache' });
    if (!res.ok || res.redirected) return null;
    return pageVersion(new DOMParser().parseFromString(await res.text(), 'text/html'));
  } catch {
    return null;
  }
}

/**
 * The version waiting on the server while this tab runs an older one, else null. Dismissing it
 * keeps quiet until there is a newer one still.
 */
export function useNewVersion() {
  const [served, setServed] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState<string | null>(null);

  useEffect(() => {
    if (!startedWith) return;
    let stopped = false;
    let checkedAt = Date.now();
    const check = async () => {
      if (document.visibilityState === 'hidden' || Date.now() - checkedAt < CHECK_AGAIN_AFTER)
        return;
      checkedAt = Date.now();
      const version = await servedVersion();
      if (version && !stopped) setServed(version);
    };
    const timer = setInterval(() => void check(), CHECK_EVERY);
    const onReturn = () => void check();
    document.addEventListener('visibilitychange', onReturn);
    // Back from another window that didn't hide this one.
    window.addEventListener('focus', onReturn);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onReturn);
      window.removeEventListener('focus', onReturn);
    };
  }, []);

  const waiting = served !== startedWith && served !== dismissed ? served : null;
  const dismiss = useCallback(() => setDismissed(served), [served]);
  return { waiting, dismiss };
}
