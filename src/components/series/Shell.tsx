import { useEffect, useRef, useState } from "react";
import Icon from "../Icon";
import { info, socials } from "../../lib/data";
import { useContent } from "../../lib/studioStore";
import { requestIntroReplay } from "../../lib/intro";
import { navigate, onLink } from "../../lib/router";
import { setProfile, useProfile, viewerProfiles, type ProfileId } from "./profile";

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

export function SeriesNavbar({ currentPath }: { currentPath: string }) {
  const [solid, setSolid] = useState(false);
  const [menu, setMenu] = useState(false);
  const [mobile, setMobile] = useState(false);
  const profile = useProfile();
  const content = useContent();
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onScroll = () => setSolid(window.scrollY > 40);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    setMenu(false);
    setMobile(false);
  }, [currentPath]);

  useEffect(() => {
    if (!menu) return;
    const close = (e: PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenu(false);
    };
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [menu]);

  const links = info.nav.filter((item) => item.header);
  const isActive = (href: string) => (href === "/" ? currentPath === "/" : currentPath === href || currentPath.startsWith(`${href}/`));
  const current = viewerProfiles.find((p) => p.id === profile) ?? viewerProfiles[0];

  const pick = (id: ProfileId) => {
    setProfile(id);
    setMenu(false);
    if (window.location.pathname !== "/") navigate("/");
  };

  return (
    <header className="site-header fixed inset-x-0 top-0 z-[60]">
      <div
        className={`gutter flex h-16 items-center justify-between gap-6 transition-[background,backdrop-filter] duration-500 md:h-[72px] ${
          solid || mobile ? "bg-ink/85 backdrop-blur-xl" : "bg-gradient-to-b from-black/80 to-transparent"
        }`}
      >
        <div className="flex items-center gap-8 lg:gap-10">
          <a href="/" onClick={onLink} className="flex items-baseline gap-2" aria-label={`${content.brand} home`}>
            <span className="font-display text-[28px] leading-none tracking-[0.04em] text-crimson">{content.brand}</span>
            <span className="text-[9px] font-bold tracking-[0.36em] text-mist">DEVELOPER PORTFOLIO</span>
          </a>
          <nav className="hidden items-center gap-6 lg:flex" aria-label="Primary">
            {links.map((item) => (
              <a
                key={item.id}
                href={item.href}
                onClick={onLink}
                aria-current={isActive(item.href) ? "page" : undefined}
                className={`relative py-1 text-[13px] font-medium transition ${isActive(item.href) ? "text-bone" : "text-mist hover:text-bone"}`}
              >
                {item.label}
                {isActive(item.href) && <span aria-hidden="true" className="absolute inset-x-0 -bottom-0.5 h-[2px] bg-crimson-2" />}
              </a>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-3">
          <a
            href="/contact"
            onClick={onLink}
            className="hidden rounded-full border border-white/15 px-4 py-1.5 text-xs font-semibold tracking-[0.14em] text-bone transition hover:border-crimson-2 hover:text-crimson-2 sm:block"
          >
            LET&apos;S BUILD
          </a>
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenu((value) => !value)}
              aria-haspopup="menu"
              aria-expanded={menu}
              aria-label={`Section priority: ${current.name}. Change preference`}
              className="flex items-center gap-2 rounded-md p-1"
            >
              <ProfileAvatar id={profile} size="sm" />
              <span aria-hidden="true" className={`text-[10px] text-mist transition-transform ${menu ? "rotate-180" : ""}`}>
                ▼
              </span>
            </button>
            {menu && (
              <div
                role="menu"
                className="absolute right-0 top-12 w-64 origin-top-right rounded-xl border border-white/10 bg-ink-2/95 p-2 shadow-2xl backdrop-blur-xl"
              >
                <p className="px-3 pb-2 pt-1 text-[10px] font-semibold tracking-[0.24em] text-smoke">VIEW PREFERENCES</p>
                {viewerProfiles.map((item) => (
                  <button
                    key={item.id}
                    role="menuitem"
                    type="button"
                    onClick={() => pick(item.id)}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition hover:bg-white/5 ${
                      item.id === profile ? "bg-white/[0.06]" : ""
                    }`}
                  >
                    <ProfileAvatar id={item.id} size="sm" />
                    <span>
                      <span className="block text-sm text-bone">{item.name}</span>
                      <span className="block text-[11px] text-smoke">{item.blurb}</span>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <button
            type="button"
            className="flex h-10 w-10 flex-col items-center justify-center gap-1.5 lg:hidden"
            aria-label={mobile ? "Close menu" : "Open menu"}
            aria-expanded={mobile}
            onClick={() => setMobile((value) => !value)}
          >
            <span className={`block h-0.5 w-5 bg-bone transition-transform ${mobile ? "translate-y-[4px] rotate-45" : ""}`} />
            <span className={`block h-0.5 w-5 bg-bone transition-transform ${mobile ? "-translate-y-[4px] -rotate-45" : ""}`} />
          </button>
        </div>
      </div>

      {mobile && (
        <nav aria-label="Mobile" className="gutter border-b border-white/5 bg-ink/95 pb-6 pt-2 backdrop-blur-xl lg:hidden">
          {links.map((item) => (
            <a
              key={item.id}
              href={item.href}
              onClick={onLink}
              className={`block py-2 font-display text-3xl tracking-wide ${isActive(item.href) ? "text-crimson-2" : "text-bone"}`}
            >
              {item.label}
            </a>
          ))}
        </nav>
      )}
    </header>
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
  ];
  const more: [string, string][] = [
    ["ProBoy-MD", "/proboy-md"],
    ["Bot documentation", "/proboy-md/docs"],
    ["Blog", "/blog"],
    ["Press", "/press"],
    ["Mentions", "/mentions"],
    ["Privacy", "/privacy"],
    ["Owner studio", "/admin"],
  ];
  const linkClass = "text-sm text-mist transition hover:text-bone";
  return (
    <footer className="mt-24 border-t border-white/10 bg-ink-2/60">
      <div className="gutter mx-auto grid max-w-[1440px] gap-10 py-16 lg:grid-cols-[minmax(0,1.5fr)_repeat(3,minmax(0,1fr))]">
        <div>
          <p className="font-display text-5xl leading-none text-crimson">{content.brand}</p>
          <p className="mt-1 text-[10px] font-bold tracking-[0.36em] text-mist">FULL-STACK DEVELOPER</p>
          <p className="mt-5 max-w-sm text-sm leading-relaxed text-mist">{content.heroDescription}</p>
          <p className="mt-5 text-xs text-smoke">{content.location}</p>
        </div>
        <div>
          <h2 className="text-[11px] font-bold uppercase tracking-[0.28em] text-smoke">Explore</h2>
          <ul className="mt-4 space-y-2.5">
            {explore.map(([label, href]) => (
              <li key={href}>
                <a href={href} onClick={onLink} className={linkClass}>
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h2 className="text-[11px] font-bold uppercase tracking-[0.28em] text-smoke">More</h2>
          <ul className="mt-4 space-y-2.5">
            {more.map(([label, href]) => (
              <li key={href}>
                <a href={href} onClick={onLink} className={linkClass}>
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h2 className="text-[11px] font-bold uppercase tracking-[0.28em] text-smoke">Connect</h2>
          <ul className="mt-4 space-y-2.5">
            {socials.map((social) => (
              <li key={social.id}>
                <a
                  href={social.url}
                  target={social.url.startsWith("http") ? "_blank" : undefined}
                  rel={social.url.startsWith("http") ? "noopener noreferrer" : undefined}
                  className={linkClass}
                >
                  {social.label}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="gutter mx-auto flex max-w-[1440px] flex-wrap justify-between gap-3 border-t border-white/5 py-6 text-xs text-smoke">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <p>© {year} {content.name} ({content.brand}). All rights reserved.</p>
          <button type="button" onClick={requestIntroReplay} className="text-[11px] font-semibold tracking-[0.14em] text-smoke underline decoration-white/15 underline-offset-4 transition hover:text-bone">
            Replay intro
          </button>
        </div>
        <p>Built with React, TypeScript and Vite.</p>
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
