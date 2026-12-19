import { useEffect, useRef, useState, type MouseEvent } from "react";
import Icon from "../Icon";
import { socials } from "../../lib/data";
import { HOME_NAV, HOME_SECTION_IDS, type HomeSectionId } from "../../lib/sections";
import { useContent } from "../../lib/studioStore";
import { requestIntroReplay } from "../../lib/intro";
import { onLink } from "../../lib/router";
import { viewerProfiles, type ProfileId } from "./profile";
import "../../styles/folio.css";

export function ProfileAvatar({ id, size = "md" }: { id: ProfileId; size?: "sm" | "md" }) {
  const profile = viewerProfiles.find((p) => p.id === id) ?? viewerProfiles[0];
  const sizeClass = size === "sm" ? "h-8 w-8" : "h-24 w-24 sm:h-32 sm:w-32";
  const iconClass = size === "sm" ? "h-4 w-4" : "h-10 w-10 sm:h-12 sm:w-12";
  return (
    <span
      aria-hidden="true"
      className={`grid place-items-center rounded-md text-white ring-1 ring-white/15 ${sizeClass}`}
      style={{ background: `linear-gradient(145deg, ${profile.color}, #0e0e13 150%)` }}
    >
      <Icon name={profile.icon} className={iconClass} />
    </span>
  );
}

const DESKTOP_MENU = "(min-width: 980px)";

/** Marks the section currently crossing the reading line. Runs only on the home page. */
function useScrollSpy(enabled: boolean): HomeSectionId | "hero" {
  const [active, setActive] = useState<HomeSectionId | "hero">("hero");
  const signature = HOME_SECTION_IDS.join("|");

  useEffect(() => {
    if (!enabled) {
      setActive("hero");
      return;
    }
    const ids = signature.split("|");
    let frame = 0;
    const update = () => {
      frame = 0;
      const line = Math.min(window.innerHeight * 0.34, 260);
      let next: HomeSectionId | "hero" = "hero";
      for (const id of ids) {
        const element = document.getElementById(id);
        if (element && element.getBoundingClientRect().top <= line) next = id as HomeSectionId;
      }
      setActive((previous) => (previous === next ? previous : next));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [enabled, signature]);

  return active;
}

export function SeriesNavbar({ currentPath }: { currentPath: string }) {
  const [solid, setSolid] = useState(false);
  const [tucked, setTucked] = useState(true);
  const [mobile, setMobile] = useState(false);
  const content = useContent();
  const isHome = currentPath === "/";
  const active = useScrollSpy(isHome);
  const burgerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLElement>(null);

  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      setSolid(y > 80);
      if (Math.abs(y - last) > 6 || y < 80) {
        setTucked(y < 80 || y > last);
        last = y;
      }
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // A new page starts with the menu closed.
  useEffect(() => {
    setMobile(false);
  }, [currentPath]);

  // The mobile menu covers the page: lock page scroll, make the content behind it inert,
  // move focus into the panel and close it on Escape or when the desktop layout returns.
  useEffect(() => {
    if (!mobile) return;
    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    const main = document.getElementById("main");
    const media = window.matchMedia(DESKTOP_MENU);
    root.style.overflow = "hidden";
    main?.setAttribute("inert", "");
    menuRef.current?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobile(false);
        burgerRef.current?.focus();
      }
    };
    const onBreakpoint = (event: MediaQueryListEvent) => {
      if (event.matches) setMobile(false);
    };
    window.addEventListener("keydown", onKey);
    media.addEventListener?.("change", onBreakpoint);
    return () => {
      root.style.overflow = previousOverflow;
      main?.removeAttribute("inert");
      window.removeEventListener("keydown", onKey);
      media.removeEventListener?.("change", onBreakpoint);
    };
  }, [mobile]);

  const opaque = solid || mobile || !isHome;

  // Same-page hash links are handled here so the scroll lock is released before scrolling.
  // Cross-page links, query changes and new-tab clicks keep the normal onLink behaviour.
  const handleMenuClick = (event: MouseEvent<HTMLAnchorElement>) => {
    const anchor = event.currentTarget;
    const url = new URL(anchor.href, window.location.href);
    const samePage =
      url.origin === window.location.origin &&
      url.pathname === window.location.pathname &&
      url.search === window.location.search;
    setMobile(false);
    if (samePage && url.hash) {
      event.preventDefault();
      document.documentElement.style.overflow = "";
      const target = document.getElementById(decodeURIComponent(url.hash.slice(1)));
      const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      if (target) {
        requestAnimationFrame(() => target.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" }));
      }
      if (window.location.hash !== url.hash) {
        window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
      }
      return;
    }
    onLink(event);
  };

  return (
    <>
      <header data-tucked={isHome && !mobile && tucked && solid ? "true" : undefined} className={`site-header pf-header${opaque ? " is-solid" : ""}`}>
        <div className="pf-head">
          <a href="/" onClick={onLink} className="pf-brand" aria-label={`${content.brand} — home`}>
            <svg width="40" height="40" viewBox="0 0 42 42" fill="currentColor" aria-hidden="true"><path d="M3 35 13 7h17c14 0 10 21-4 21h-8l3-8h5c4 0 6-6 2-6H18l-8 21Z"/><path d="M12 35h10l-3 5H9Z" fill="#ff591b"/></svg>
            <span className="pf-brand-word">
              {content.brand === "PROBOY" ? "ProBoy" : content.brand}
              <i aria-hidden="true">.</i>
            </span>
            <span className="pf-brand-sub">Full-stack developer</span>
          </a>

          <nav className="pf-nav" aria-label="Primary">
            {HOME_NAV.filter(item => !["friends", "proboy-md"].includes(item.section)).map((item) => {
              const current = isHome && active === item.section;
              return (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={onLink}
                  className="pf-navlink"
                  data-active={current ? "true" : undefined}
                  aria-current={current ? "location" : undefined}
                >
                  {item.label}
                </a>
              );
            })}
          </nav>

          <div className="pf-head-actions">
            <a href="/#contact" onClick={onLink} className="pf-head-cta">
              Let&apos;s Talk <Icon name="arrow" />
            </a>
            <button
              ref={burgerRef}
              type="button"
              className="pf-burger"
              aria-label={mobile ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={mobile}
              aria-controls="pf-mobile-nav"
              onClick={() => setMobile((value) => !value)}
            >
              <span aria-hidden="true" />
              <span aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {isHome && !mobile && <nav aria-label="Quick links" className={`quick-dock${tucked ? " tucked" : ""}`}>
        {HOME_NAV.filter(item => ["hero","projects","demos"].includes(item.section)).map(item => <a key={item.href} href={item.href} onClick={onLink}>{item.label}</a>)}
        <a href="/#contact" onClick={onLink}>Contact</a>
      </nav>}
      {mobile && (
        <nav id="pf-mobile-nav" ref={menuRef} className="pf-menu" aria-label="Mobile" tabIndex={-1}>
          <ul className="pf-menu-list">
            {HOME_NAV.map((item, index) => (
              <li key={item.href} className="pf-menu-item">
                <a
                  href={item.href}
                  onClick={handleMenuClick}
                  aria-current={isHome && active === item.section ? "location" : undefined}
                >
                  <span className="pf-menu-num" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
          <div className="pf-menu-foot">
            <a href={`mailto:${content.email}`} className="pf-menu-mail">{content.email}</a>
            <p className="pf-menu-note">{content.location}</p>
          </div>
        </nav>
      )}
    </>
  );
}

export function SeriesFooter() {
  const content = useContent();
  const year = new Date().getFullYear();
  const explore: [string, string][] = [
    ["Home", "/"],
    ["About", "/about"],
    ["Services", "/services"],
    ["Projects", "/projects"],
    ["Demos", "/demos"],
    ["Friends", "/friends"],
  ];
  const more: [string, string][] = [
    ["ProBoy-MD", "/proboy-md"],
    ["Bot documentation", "/proboy-md/docs"],
    ["Blog", "/blog"],
    ["Press", "/press"],
    ["Mentions", "/mentions"],
    ["Privacy", "/privacy"],
    ["Owner console", "/admin"],
  ];

  return (
    <footer className="site-footer pf-footer mt-24">
      <div className="pf-foot-wrap">
        <div className="pf-foot-top">
          <div>
            <a href="/" onClick={onLink} className="pf-foot-word" aria-label={`${content.brand} — back to home`}>
              {content.brand}
              <i aria-hidden="true">.</i>
            </a>
            <p className="pf-foot-tag">{content.heroDescription}</p>
            <a href={`mailto:${content.email}`} className="pf-foot-mail">{content.email}</a>
            <p className="pf-foot-loc">{content.location}</p>
          </div>

          <div className="pf-foot-cols">
            <div>
              <h2 className="pf-foot-h">Explore</h2>
              <ul className="pf-foot-list">
                {explore.map(([label, href]) => (
                  <li key={href}>
                    <a href={href} onClick={onLink}>{label}</a>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h2 className="pf-foot-h">More</h2>
              <ul className="pf-foot-list">
                {more.map(([label, href]) => (
                  <li key={href}>
                    <a href={href} onClick={onLink}>{label}</a>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h2 className="pf-foot-h">Connect</h2>
              <ul className="pf-foot-list">
                {socials.map((social) => (
                  <li key={social.id}>
                    <a
                      href={social.url}
                      target={social.url.startsWith("http") ? "_blank" : undefined}
                      rel={social.url.startsWith("http") ? "noopener noreferrer" : undefined}
                    >
                      {social.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        <div className="pf-foot-bottom">
          <p>© {year} {content.name} ({content.brand}). All rights reserved.</p>
          <div className="pf-foot-utils">
            <button type="button" onClick={requestIntroReplay} className="pf-foot-replay">Replay intro</button>
            <p>Built with React, TypeScript and Vite.</p>
          </div>
        </div>
      </div>
    </footer>
  );
}

export function BackToTop() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const onScroll = () => setShow(window.scrollY > 600);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  if (!show) return null;
  return (
    <button
      type="button"
      aria-label="Back to top"
      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      className="fixed bottom-6 right-6 z-50 grid h-11 w-11 place-items-center rounded-full border border-white/20 bg-ink-2/90 text-bone backdrop-blur transition hover:border-crimson-2 hover:text-crimson-2"
    >
      <span aria-hidden="true">↑</span>
    </button>
  );
}
