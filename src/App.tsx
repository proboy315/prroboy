import { useEffect, useState, useSyncExternalStore, type ReactElement } from "react";
import { Analytics } from "@vercel/analytics/react";
import { info } from "./lib/data";
import { replayBrokenImageErrors } from "./lib/imageFallback";
import { applyStudioPatches, applyStudioToDom } from "./lib/studioStore";
import { playPageTransition } from "./lib/effects";
import { CursorGlow } from "./components/series/Intro";
import { analyticsAllowed, getConsent, sendPageView, subscribeConsent } from "./lib/collector";
import { isPreviewMode, useSiteConfig } from "./lib/siteConfig";
import { AnnouncementPill, MaintenanceOverlay, PreviewBadge, PrivacyNotice, ScrollProgress } from "./components/SiteShell";
import { BackToTop, SeriesFooter, SeriesNavbar } from "./components/series/Shell";
import "./styles/studio-cover.css";
import { ProfileGate } from "./components/series/Gate";
import { useGate } from "./components/series/profile";

function OptionalAnalytics() {
  const [mounted, setMounted] = useState(false);
  const cfg = useSiteConfig();
  useSyncExternalStore(subscribeConsent, getConsent, () => "unset");
  const allowed = analyticsAllowed(cfg);

  useEffect(() => {
    setMounted(true);
    if (!allowed) return;

    const gaId = (import.meta.env.VITE_GA_MEASUREMENT_ID as string | undefined) || info.analytics?.gaMeasurementId || "";
    if (gaId && !document.getElementById("ga4-script")) {
      const s = document.createElement("script");
      s.id = "ga4-script";
      s.async = true;
      s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`;
      document.head.appendChild(s);

      const inline = document.createElement("script");
      inline.id = "ga4-inline";
      inline.textContent = `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config',${JSON.stringify(gaId)});`;
      document.head.appendChild(inline);
    }

    const clarityId =
      (import.meta.env.VITE_CLARITY_PROJECT_ID as string | undefined) || info.analytics?.clarityProjectId || "";
    if (clarityId && !document.getElementById("clarity-script")) {
      const inline = document.createElement("script");
      inline.id = "clarity-script";
      inline.textContent = `(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);})(window,document,"clarity","script",${JSON.stringify(clarityId)});`;
      document.head.appendChild(inline);
    }
  }, [allowed]);

  if (!mounted || !allowed) return null;
  return info.analytics?.vercelAnalytics !== false ? <Analytics /> : null;
}

export default function App({ path, page }: { path: string; page: ReactElement }) {
  const gate = useGate();
  const isAdmin = path === "/admin" || path.startsWith("/admin/");
  useEffect(() => {
    applyStudioToDom();
    const patchTimer = window.setTimeout(() => applyStudioPatches(), 80);
    const enterTimer = window.setTimeout(() => playPageTransition(), 40);
    return () => {
      window.clearTimeout(patchTimer);
      window.clearTimeout(enterTimer);
    };
  }, [path]);

  useEffect(() => {
    const sweep = () => replayBrokenImageErrors();
    sweep();
    const timer = window.setTimeout(sweep, 1200);
    window.addEventListener("load", sweep);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("load", sweep);
    };
  }, [path]);

  useEffect(() => {
    if (!("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver(
      (es) =>
        es.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("in");
            io.unobserve(e.target);
          }
        }),
      { threshold: 0.06, rootMargin: "0px 0px -6% 0px" }
    );
    const observe = (node: Element) => {
      const revealSelector = ".sr-reveal:not(.in), .reveal:not(.in), .sr-slide-in:not(.in), .sr-zoom-in:not(.in), .sr-stagger:not(.in)";
      if (node.matches(revealSelector)) io.observe(node);
      node.querySelectorAll(revealSelector).forEach((element) => io.observe(element));
    };
    const main = document.getElementById("main");
    if (main) observe(main);

    // Only animate content entering after the initial paint. Keep SSR and deep links visible.
    const chapters = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const el = entry.target;
        if (!entry.isIntersecting) {
          el.classList.remove("folio-enter");
          el.classList.add("folio-ready");
        } else if (el.classList.contains("folio-ready")) {
          el.classList.replace("folio-ready", "folio-enter");
          if (!el.classList.contains("pf-section")) chapters.unobserve(el);
        }
      }
    });
    if (main?.hasAttribute("data-folio")) {
      main.querySelectorAll(
        ".pf-section, .pf-friend-li, #friends-grid-heading + ul > li, " +
        ":is(.sr-page, .reading-shell, .pmd) section:not(section section, .pmd-hero), .reading-list > article"
      ).forEach((section) => chapters.observe(section));
    }
    const changes = new MutationObserver((records) =>
      records.forEach((record) =>
        record.addedNodes.forEach((node) => {
          if (node instanceof Element) observe(node);
        })
      )
    );
    if (main) changes.observe(main, { childList: true, subtree: true });
    return () => {
      chapters.disconnect();
      changes.disconnect();
      io.disconnect();
    };
  }, [path, gate]);

  useEffect(() => {
    if (path !== "/404") void sendPageView(path);
  }, [path]);

  const siteCfg = useSiteConfig();
  const maintenance = siteCfg.maintenance.enabled && !isPreviewMode() && !isAdmin;

  if (isAdmin) {
    return (
      <div data-proboy-route={path} className="min-h-screen bg-[#06080d] text-white overflow-x-clip relative">
        {page}
      </div>
    );
  }

  return (
    <div data-proboy-route={path} className="min-h-screen bg-ink text-bone overflow-x-clip relative">
      <div className="grain" aria-hidden />
      <div inert={gate || maintenance}>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[70] focus:rounded focus:bg-crimson focus:px-4 focus:py-2 focus:text-white"
        >
          Skip to content
        </a>
        <SeriesNavbar currentPath={path} />
        <main id="main" tabIndex={-1} className="relative z-10" data-folio={path.startsWith("/demos") ? undefined : ""}>
          {page}
        </main>
        <SeriesFooter />
        <BackToTop />
      </div>
      <ScrollProgress />
      <AnnouncementPill />
      <PrivacyNotice />
      <PreviewBadge />
      <MaintenanceOverlay path={path} />
      {gate && <ProfileGate />}
      <CursorGlow />
      <OptionalAnalytics />
    </div>
  );
}
