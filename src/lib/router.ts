// Client-side routing for the single-page build.
// Internal links are intercepted and rendered in place (no full reload); anything that is not an app
// route — files such as /bot/ids.json or /encrypt&decrypt.html — keeps normal browser navigation.
import { useSyncExternalStore, type MouseEvent } from "react";

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  window.addEventListener("popstate", fn);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("popstate", fn);
  };
};
const snapshot = () => window.location.pathname + window.location.search;

const APP_ROUTE = /^\/(?:about|services|projects|proboy-md|press|mentions|blog|contact|demos|privacy|admin)(?:\/[^.]*)?$/;
export const isAppRoute = (pathname: string) => pathname === "/" || APP_ROUTE.test(pathname);

/** Current location (path + query) as a reactive value. */
export function useLocation() {
  return useSyncExternalStore(subscribe, snapshot, () => "/");
}

/** Programmatic navigation between app routes. */
export function navigate(to: string, options: { replace?: boolean } = {}) {
  const url = new URL(to, window.location.href);
  if (url.origin !== window.location.origin || !isAppRoute(url.pathname)) {
    window.location.assign(url.href);
    return;
  }
  if (url.pathname + url.search + url.hash === window.location.pathname + window.location.search + window.location.hash) return;
  if (options.replace) window.history.replaceState({}, "", url);
  else window.history.pushState({}, "", url);
  emit();
}

/** onClick handler for internal links: app routes render in place, everything else loads normally. */
export function onLink(e: MouseEvent<HTMLAnchorElement>) {
  const anchor = e.currentTarget;
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey ||
    anchor.target || anchor.hasAttribute("download")) return;
  const target = new URL(anchor.href);
  if (target.origin !== location.origin || !isAppRoute(target.pathname)) return;
  if (target.pathname === location.pathname && target.search === location.search) {
    if (!target.hash && !location.hash) {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    }
    return;
  }
  e.preventDefault();
  navigate(target.pathname + target.search + target.hash);
}
