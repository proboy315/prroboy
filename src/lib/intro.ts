// Short entrance identity card. It is presentation only: once per session, skippable,
// disabled for reduced-motion users, the studio preview and the admin workspace.
const SEEN_KEY = "pb_intro_seen_v1";
export const INTRO_EVENT = "pb:play-intro";

export function shouldAutoIntro(path: string): boolean {
  if (typeof window === "undefined") return false;
  if (path === "/" || path.startsWith("/admin")) return false;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return false;
  if (document.body?.dataset.studioMotion === "off") return false;
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.has("studio-preview") || params.has("nointro")) return false;
    if (sessionStorage.getItem(SEEN_KEY) === "1") return false;
  } catch {
    return false;
  }
  return true;
}

export function markIntroSeen() {
  try {
    sessionStorage.setItem(SEEN_KEY, "1");
  } catch {
    /* private mode: the intro may repeat, but the site still works */
  }
}

/** Used by the footer control; explicit user intent bypasses the once-per-session check. */
export function requestIntroReplay() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(INTRO_EVENT));
}
