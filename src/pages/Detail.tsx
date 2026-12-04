import { useEffect } from "react";
import Icon from "../components/Icon";
import { Img } from "../components/Layout";
import { sendEvent } from "../lib/collector";
import { info } from "../lib/data";
import { getPublicProject } from "../lib/studioStore";
import { botAuditCommit, botRepo } from "../data/botSource";
import { onLink } from "../lib/router";
import { breadcrumbLd, projectLd, useSeo } from "../lib/seo";
import { Crumbs } from "../components/series/primitives";

const RELATED_SERVICE: Record<string, { label: string; href: string }> = {
  "proboy-md": { label: "WhatsApp Bot Development Service", href: "/services/whatsapp-bot-development" },
  "proboy-sim-database": { label: "React & Node.js Full-Stack Service", href: "/services/full-stack-web-development" },
  "proboy-encrypt-decrypt": { label: "Frontend & Web Crypto Engineering", href: "/services/frontend-development" },
  "proboy-js-obfuscator": { label: "Frontend & JS Engineering Service", href: "/services/frontend-development" },
};

const sideHeading = "text-[11px] font-bold uppercase tracking-[0.28em] text-smoke";

export function ProjectPage({ slug }: { slug: string }) {
  const p = getPublicProject(slug);
  const trail: [string, string][] = [
    ["Home", "/"],
    ["Projects", "/projects"],
    [p?.title || "Project", `/projects/${slug}`],
  ];

  useEffect(() => {
    if (p) void sendEvent("project_view", `/projects/${p.slug}`);
  }, [p?.slug]);

  useSeo({
    title: p ? `${p.title} | Shahan Ali (PROBOY)` : `Project not found — ${info.brand}`,
    description: p?.summary || "The requested project page could not be found.",
    path: `/projects/${slug}`,
    noindex: !p,
    jsonLd: p ? [breadcrumbLd(trail), projectLd(p)] : [],
  });

  if (!p) return <NotFound />;
  const relatedService = RELATED_SERVICE[p.slug];
  const inquiry = relatedService ? `/contact?service=${relatedService.href.split("/").at(-1)}` : "/contact";

  return (
    <article className="sr-page gutter mx-auto max-w-[1440px]">
      <Crumbs items={trail} />

      <header className="max-w-4xl">
        <p className="sr-kicker">{p.category}</p>
        <h1 className="sr-page-title mt-4 text-bone">{p.title}</h1>
        <p className="mt-5 max-w-3xl text-lg leading-relaxed text-bone/80">{p.summary}</p>
        <p className="mt-4 text-xs uppercase tracking-[0.2em] text-smoke">
          Role: Creator &amp; Lead Developer ({p.creator} / {info.brand}){p.year && ` · ${p.year}`}
        </p>

        <div className="mt-6 flex flex-wrap gap-3">
          {p.repo && (
            <a href={p.repo} target="_blank" rel="noopener noreferrer" className="sr-btn">
              <Icon name="github" className="h-4 w-4" /> Source on GitHub
            </a>
          )}
          {p.docs && (
            <a href={p.docs} onClick={onLink} className="sr-btn-ghost">
              {p.slug === "proboy-md" ? "Command directory and docs" : "Project documentation"}
            </a>
          )}
          {p.demo && p.slug !== "proboy-sim-database" && (
            <a
              href={p.demo}
              target={p.demo.startsWith("http") ? "_blank" : undefined}
              rel={p.demo.startsWith("http") ? "noopener noreferrer" : undefined}
              className="sr-btn-ghost"
            >
              {p.slug === "proboy-md" ? "Separate pairing site" : "Open browser utility"} <Icon name="external" className="h-4 w-4" />
            </a>
          )}
        </div>
      </header>

      <div className="mt-10 overflow-hidden rounded-2xl ring-1 ring-white/10">
        <Img src={p.image} alt={`${p.title} preview`} label={p.title} className="aspect-[16/9] w-full" />
      </div>

      <div className="mt-12 grid gap-10 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section className="sr-prose">
          <h2>Purpose &amp; Overview</h2>
          {p.description.map((d) => (
            <p key={d}>{d}</p>
          ))}

          {p.features.length > 0 && (
            <>
              <h2 className="mt-10">Key Capabilities</h2>
              <ul className="space-y-2">
                {p.features.map((f) => (
                  <li key={f} className="flex gap-3 text-sm leading-relaxed text-bone/80">
                    <span aria-hidden="true" className="mt-2 h-1 w-1 shrink-0 rounded-full bg-crimson-2" />
                    {f}
                  </li>
                ))}
              </ul>
            </>
          )}

          {p.slug === "proboy-md" && (
            <section id="gemini-integration" className="mt-10 scroll-mt-28" aria-labelledby="gemini-title">
              <h2 id="gemini-title" className="text-xl font-semibold tracking-normal text-bone">
                Gemini command: source and limitations
              </h2>
              <p>
                The command checks for a question, calls a configurable proxy, tries an alternate provider if the initial request
                fails, and handles an empty response. This is a source review of a proxy integration, not a successful live Google
                API test. Do not send private prompts to unverified services.
              </p>
              <div className="mt-4 flex flex-wrap gap-3">
                <a href={`${botRepo}/blob/${botAuditCommit}/commands/ai/Gemini.js`} target="_blank" rel="noopener noreferrer" className="sr-btn-ghost">
                  Pinned Gemini command source
                </a>
                <a href="/demos/synth-ai-studio" onClick={onLink} className="sr-btn-ghost">
                  Try the local prompt demo (simulation)
                </a>
                <a href="/contact?service=ai-integrations-automation" onClick={onLink} data-proof-contact className="sr-btn-ghost">
                  Discuss AI automation
                </a>
              </div>
            </section>
          )}

          <div className="sr-card mt-10 p-6">
            <h3>
              {p.slug === "proboy-encrypt-decrypt"
                ? "Security Model & Threat Assumptions"
                : p.slug === "proboy-js-obfuscator"
                ? "Protection Scope & Limitations"
                : "Scope & Operational Notes"}
            </h3>
            <p className="mt-3">
              {p.slug === "proboy-encrypt-decrypt"
                ? "Encryption (AES-256-GCM) and key derivation run locally in your browser via Web Crypto API. Confidentiality relies on device/browser integrity and passphrase strength. Image steganography conceals ciphertext inside PNG pixels and is not authentication on its own. This tool is not a penetration test or security certification."
                : p.slug === "proboy-js-obfuscator"
                ? "JavaScript obfuscation raises casual inspection effort and compresses identifier names, but client-side code can always be debugged in a browser. Obfuscation is never encryption, access control, or a replacement for keeping API keys on a server."
                : p.repo
                ? "Source code is publicly available on GitHub. Features built on Baileys use the unofficial WhatsApp Web multi-device protocol (separate from Meta's official WhatsApp Business Platform), and at checked commit c05d3225 index.js is absent from the repository root."
                : "Hosted as a browser-accessible utility on this domain. External dataset/API lookups depend on upstream endpoint availability."}
            </p>
          </div>
        </section>

        <aside className="space-y-6">
          <div className="sr-card p-6">
            <h2 className={sideHeading}>Technologies</h2>
            <ul className="mt-4 flex flex-wrap gap-1.5">
              {p.technologies.map((t) => (
                <li key={t} className="sr-chip">
                  {t}
                </li>
              ))}
            </ul>
          </div>
          <div className="sr-card p-6">
            <h2 className={sideHeading}>Navigation &amp; Services</h2>
            <div className="mt-4 flex flex-col gap-2.5">
              <a href="/projects" onClick={onLink} className="sr-btn-ghost justify-start">
                ← All Projects
              </a>
              {relatedService && (
                <a href={relatedService.href} onClick={onLink} className="sr-btn-ghost justify-start">
                  {relatedService.label} →
                </a>
              )}
              <a href={inquiry} onClick={onLink} data-proof-contact className="sr-btn">
                Request a similar build →
              </a>
            </div>
          </div>
        </aside>
      </div>

      {p.screenshots.length > 0 && (
        <section className="mt-16">
          <h2 className="font-display text-[clamp(2.2rem,4.6vw,3.6rem)] leading-[0.92] text-bone">Screenshots</h2>
          <ul className="mt-6 grid gap-6 md:grid-cols-2">
            {p.screenshots.map((s, i) => (
              <li key={s} className="overflow-hidden rounded-2xl ring-1 ring-white/10">
                <Img src={s} alt={`${p.title} screenshot ${i + 1}`} className="w-full" />
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}

export function ArchivedCamLink() {
  useSeo({
    path: "/projects/proboy-camlink",
    title: "ProBoy CamLink (Archived) | Shahan Ali",
    description: "Archive note for the former ProBoy CamLink device diagnostics project. It is not offered as a public tool or current service proof.",
    noindex: true,
  });
  return (
    <article className="sr-page gutter mx-auto max-w-3xl">
      <Crumbs items={[["Home", "/"], ["Projects", "/projects"], ["ProBoy CamLink", "/projects/proboy-camlink"]]} />
      <p className="sr-kicker">Project archive</p>
      <h1 className="sr-page-title mt-4 text-bone">ProBoy CamLink</h1>
      <p className="mt-5 text-lg leading-relaxed text-bone/80">
        This earlier device diagnostics prototype is archived. It is not a current service example and this page does not request
        camera access or collect device data.
      </p>
      <a href="/projects" onClick={onLink} className="sr-btn mt-8">
        Browse current projects
      </a>
    </article>
  );
}

export function NotFound({ path }: { path?: string }) {
  const currentPath = path || (typeof window !== "undefined" ? window.location.pathname : "/404");
  useSeo({
    title: `404 — Page Not Found | ${info.brand}`,
    description: "The requested page does not exist on Shahan Ali (PROBOY) Portfolio.",
    path: currentPath,
    noindex: true,
  });

  return (
    <section className="sr-page gutter mx-auto flex min-h-[70svh] max-w-3xl flex-col items-center justify-center text-center">
      <p aria-hidden="true" className="text-outline font-display text-[clamp(6rem,20vw,14rem)] leading-none">
        404
      </p>
      <h1 className="sr-page-title mt-2 text-bone">Page Not Found</h1>
      <p className="mt-5 max-w-xl text-base leading-relaxed text-mist">
        The URL you requested does not match an active page on {info.name} ({info.brand}). Explore the main sections below:
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <a href="/" onClick={onLink} className="sr-btn">
          Back to Home
        </a>
        <a href="/projects" onClick={onLink} className="sr-btn-ghost">
          View Projects
        </a>
        <a href="/contact" onClick={onLink} className="sr-btn-ghost">
          Contact
        </a>
      </div>
    </section>
  );
}
