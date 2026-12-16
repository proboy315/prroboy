import { useMemo, useState } from "react";
import Icon from "../components/Icon";
import { Img } from "../components/Layout";
import { demos, info, site } from "../lib/data";
import { usePublicProjects } from "../lib/studioStore";
import { onLink } from "../lib/router";
import { breadcrumbLd, faqLd, personLd, useSeo } from "../lib/seo";
import { Crumbs, EpisodeCard, Rail } from "../components/series/primitives";

export const projectFaq = [
  {
    id: "what-has-shahan-ali-built",
    q: "What has Shahan Ali built?",
    a: "Shahan Ali (PROBOY) has built four documented projects: ProBoy-MD, an open-source Node.js WhatsApp bot; ProBoy Encrypt & Decrypt, a browser-based encryption tool; ProBoy JS Obfuscator, a client-side code transformer; and the legacy ProBoy-SiM_Database concept page. This portfolio is also a full-stack case study.",
  },
  {
    id: "are-the-demos-client-projects",
    q: "Are the interactive demos client projects?",
    a: "No. The demos are sample interfaces with fictional data. Shahan Ali built them to show layout, state handling and interaction design. They are not client stores, shipped products or proof of commercial deployments.",
  },
  {
    id: "how-can-i-verify-the-work",
    q: "How can I verify Shahan Ali's project work?",
    a: "Open each project page for its source link, working route and technical notes. ProBoy-MD links to its public GitHub repository, and the portfolio source is public. The press kit and mentions register list the facts approved for citation.",
  },
];

export default function ProjectsPage() {
  const projects = usePublicProjects();
  const [cat, setCat] = useState("All");
  const categories = useMemo(() => ["All", ...new Set(projects.map((p) => p.category))], [projects]);
  const filtered = projects.filter((p) => cat === "All" || p.category === cat);
  const trail: [string, string][] = [
    ["Home", "/"],
    ["Projects", "/projects"],
  ];

  useSeo({
    title: `Projects | Shahan Ali (PROBOY)`,
    description: `Explore Shahan Ali's real projects: ProBoy-MD, web tools and browser utilities. See what each build does and try the separate interactive demos.`,
    path: "/projects",
    jsonLd: [
      breadcrumbLd(trail),
      personLd(),
      faqLd(projectFaq, "/projects"),
      {
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        name: `Projects by ${info.name} (${info.brand})`,
        url: `${site}/projects`,
        mainEntity: {
          "@type": "ItemList",
          itemListElement: projects.map((p, i) => ({
            "@type": "ListItem",
            position: i + 1,
            name: p.title,
            description: p.summary,
            url: `${site}/projects/${p.slug}`,
          })),
        },
      },
    ],
  });

  return (
    <article className="sr-page gutter mx-auto max-w-[1440px]">
      <Crumbs items={trail} />

      <header className="sr-reveal max-w-4xl">
        <p className="sr-kicker">Portfolio &amp; Engineering</p>
        <h1 className="sr-page-title mt-4 text-bone">REAL PROJECTS BY {info.name.toUpperCase()}</h1>
        <p className="mt-5 max-w-2xl text-lg leading-relaxed text-bone/80">
          Source and project notes by {info.name} ({info.brand}), covering this portfolio, ProBoy-MD and browser utilities.
          Demonstrations with sample data are listed separately.
        </p>
      </header>

      <section id="portfolio-architecture" className="sr-card mt-12 scroll-mt-28 p-6 sm:p-8" aria-labelledby="portfolio-architecture-title">
        <p className="sr-kicker">Full-stack case study</p>
        <h2 id="portfolio-architecture-title" className="mt-3 font-display text-[clamp(2.2rem,4.6vw,3.6rem)] leading-[0.92] text-bone">
          How this portfolio is built
        </h2>
        <div className="sr-prose mt-4 max-w-3xl">
          <p>
            Vite builds a single-page React application, and the browser loads the matching route module for each page. A separate
            Node.js API serves the public look and feature settings. Authenticated owner endpoints manage configuration drafts and
            publishing; Redis REST stores versioned configuration, expiring sessions, and aggregate reporting data when configured.
          </p>
          <p>
            The public read endpoint returns safe defaults if storage isn&apos;t configured. The repository includes hosting config,
            environment documentation and tests for handover. It does not demonstrate a MySQL or Firestore production deployment.
          </p>
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          <a href="https://github.com/proboy315/prroboy" target="_blank" rel="noopener noreferrer" className="sr-btn-ghost">
            <Icon name="github" className="h-4 w-4" /> Portfolio source on GitHub
          </a>
          <a href="/blog/proboy-technical-seo-performance-audit" onClick={onLink} className="sr-btn-ghost">
            Technical audit
          </a>
          <a href="/contact?service=full-stack-web-development" onClick={onLink} data-proof-contact className="sr-btn">
            Discuss a full-stack build
          </a>
        </div>
      </section>

      {categories.length > 2 && (
        <div role="group" aria-label="Filter projects by category" className="mt-12 flex flex-wrap gap-2">
          {categories.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCat(c)}
              aria-pressed={cat === c}
              className={`rounded-full border px-4 py-2 text-sm transition ${
                cat === c ? "border-crimson bg-crimson text-white" : "border-white/15 text-mist hover:border-bone hover:text-bone"
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      )}

      <ul className="mt-8 grid gap-6 md:grid-cols-2">
        {filtered.map((p) => (
          <li key={p.slug} className="group overflow-hidden rounded-2xl bg-ink-2 ring-1 ring-white/10 transition hover:ring-crimson-2/60">
            <a href={`/projects/${p.slug}`} onClick={onLink} className="block p-3 pb-0 sm:p-4 sm:pb-0">
              <div className="screenshot-card">
                <div className="screenshot-chrome" aria-hidden="true"><i /><i /><i /><span>/projects/{p.slug}</span></div>
                <Img
                  src={p.image}
                  alt={`${p.title} interface screenshot`}
                  width={1000}
                  height={563}
                  sizes="(max-width: 767px) 92vw, (max-width: 1279px) 46vw, 600px"
                  loading="lazy"
                  className="transition-transform duration-700 group-hover:scale-[1.02]"
                />
              </div>
            </a>
            <div className="p-6">
              <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.24em]">
                <span className="text-crimson-2">{p.category}</span>
                {p.year && <span className="text-smoke">· {p.year}</span>}
              </div>
              <h2 className="mt-2 font-display text-3xl tracking-wide text-bone sm:text-4xl">
                <a href={`/projects/${p.slug}`} onClick={onLink} className="transition hover:text-crimson-2">
                  {p.title}
                </a>
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-bone/75">{p.summary}</p>
              <ul className="mt-4 flex flex-wrap gap-1.5">
                {p.technologies.map((tech) => (
                  <li key={tech} className="sr-chip">
                    {tech}
                  </li>
                ))}
              </ul>
              <div className="mt-6 flex flex-wrap gap-3">
                <a href={`/projects/${p.slug}`} onClick={onLink} className="sr-btn">
                  Project details
                </a>
                {p.docs && (
                  <a href={p.docs} onClick={onLink} className="sr-btn-ghost">
                    Command docs
                  </a>
                )}
                {p.repo && (
                  <a href={p.repo} target="_blank" rel="noopener noreferrer" className="sr-btn-ghost">
                    <Icon name="github" className="h-4 w-4" /> GitHub
                  </a>
                )}
              </div>
            </div>
          </li>
        ))}
      </ul>

      <section className="mt-20" aria-labelledby="verification-heading">
        <h2 id="verification-heading" className="font-display text-[clamp(2.2rem,4.6vw,3.6rem)] leading-[0.92] text-bone">
          How to verify this work
        </h2>
        <p className="mt-4 max-w-2xl text-sm leading-relaxed text-bone/75">
          Every project below links to its own source or a working route. For third-party coverage, verified brand facts and approved
          bios, use the press kit and the mentions register.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <a href="/press" onClick={onLink} className="sr-btn-ghost">
            Press kit and verified facts
          </a>
          <a href="/mentions" onClick={onLink} className="sr-btn-ghost">
            Mentions and publications
          </a>
          <a href="/blog" onClick={onLink} className="sr-btn-ghost">
            Engineering notes
          </a>
        </div>
      </section>

      <section id="demos" className="mt-20 scroll-mt-28" aria-labelledby="demos-heading">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-2xl">
            <p className="sr-kicker">Interactive Demos</p>
            <h2 id="demos-heading" className="mt-3 font-display text-[clamp(2.4rem,5vw,4rem)] leading-[0.9] text-bone">
              {demos.length} working browser interface demonstrations
            </h2>
            <p className="mt-4 text-[15px] leading-relaxed text-mist">
              Self-contained interactive UI demonstrations built by {info.name} ({info.brand}) — featuring live search, carts, 360°
              angle viewers, charts, Kanban boards, and validated forms. Sample data only; not client deployments.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <a href="/demos" onClick={onLink} className="sr-btn">
              Open Demos Directory
            </a>
            <a href="/demos/control-room" onClick={onLink} className="sr-btn-ghost">
              Demo Control Room
            </a>
          </div>
        </div>
        <div className="-mx-[var(--gutter)] mt-6">
          <Rail label="Interactive demos">
            {demos.slice(0, 8).map((demo, i) => (
              <EpisodeCard
                key={demo.slug}
                index={i + 1}
                code={`DEMO ${String(i + 1).padStart(2, "0")}`}
                title={demo.name}
                category={demo.category}
                summary={demo.summary}
                tags={demo.features.slice(0, 3)}
                href={`/demos/${demo.slug}`}
                accent={demo.accent}
                ink={demo.ink}
              />
            ))}
          </Rail>
        </div>

      </section>

      <section id="project-faq" className="mt-20 scroll-mt-28" aria-labelledby="project-faq-heading">
        <p className="sr-kicker">Direct answers</p>
        <h2 id="project-faq-heading" className="mt-3 font-display text-[clamp(2.4rem,5vw,4rem)] leading-[0.9] text-bone">
          Project questions
        </h2>
        <div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {projectFaq.map((item) => (
            <section key={item.id} className="sr-card p-6" aria-labelledby={item.id}>
              <h3 id={item.id} className="font-display text-2xl leading-[0.95] tracking-wide text-bone">{item.q}</h3>
              <p className="mt-3 text-sm leading-relaxed text-bone/75">{item.a}</p>
            </section>
          ))}
        </div>
      </section>
    </article>
  );
}
