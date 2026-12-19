import type { CSSProperties, ReactNode } from "react";
import { demos, gallery, info, services, type Project, type ServiceDetail } from "../../lib/data";
import type { StudioContent } from "../../lib/studioStore";
import { friends } from "../../lib/friends";
import writingPicksRaw from "../../data/writing-picks.json";
import { onLink } from "../../lib/router";
import ContactForm from "../ContactForm";
import Icon from "../Icon";
import { Img } from "../Layout";


const FAQ_IDS = [
  "faq-who-is-shahan-ali",
  "faq-shahan-ali-identity",
  "faq-services",
  "faq-what-is-proboy-md",
  "faq-credential",
  "faq-contact",
];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const formatDay = (iso: string) => {
  const [year, month, day] = iso.split("-").map(Number);
  if (!year || !month || !day) return iso;
  return `${day} ${MONTHS[month - 1] || ""} ${year}`.replace(/\s+/g, " ").trim();
};

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

/* ------------------------------------------------------------------ shared pieces */

function MoreLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} onClick={onLink} className="pf-tlink">
      {children}
      <span aria-hidden="true">↗</span>
    </a>
  );
}

function SectionIntro({
  id,
  index,
  kicker,
  title,
  lead,
  editId,
  action,
}: {
  id: string;
  index: string;
  kicker: string;
  title: string;
  lead?: string;
  editId?: string;
  action?: ReactNode;
}) {
  return (
    <header className="pf-sechead">
      <div className="pf-sechead-main">
        <p className="pf-eyebrow">
          <span className="pf-eyebrow-num" aria-hidden="true">{index}</span>
          <span data-edit={editId ? `${editId}-kicker` : undefined}>{kicker}</span>
        </p>
        <h2 id={id} className="pf-h2" data-edit={editId ? `${editId}-title` : undefined}>{title}</h2>
        {lead ? <p className="pf-lead" data-edit={editId ? `${editId}-synopsis` : undefined}>{lead}</p> : null}
      </div>
      {action ? <div className="pf-sechead-action">{action}</div> : null}
    </header>
  );
}

/* ------------------------------------------------------------------ chapter index */

const CHAPTERS: { id: string; n: string; label: string; desc: string }[] = [
  { id: "about", n: "01", label: "About", desc: "Who I am and how I work" },
  { id: "services", n: "02", label: "Services", desc: "What I can build for you" },
  { id: "skills", n: "03", label: "Skills", desc: "The stack behind the work" },
  { id: "projects", n: "04", label: "Projects", desc: "Real, inspectable builds" },
  { id: "proboy-md", n: "05", label: "ProBoy-MD", desc: "The open-source WhatsApp bot" },
  { id: "demos", n: "06", label: "Demos", desc: "Interactive UI samples" },
  { id: "blog", n: "07", label: "Writing", desc: "Notes on engineering & search" },
  { id: "friends", n: "08", label: "Friends", desc: "People I build with" },
  { id: "certificates", n: "09", label: "Credentials", desc: "Verified recognition" },
  { id: "qa", n: "10", label: "Questions", desc: "Direct, factual answers" },
  { id: "contact", n: "11", label: "Contact", desc: "Start a conversation" },
];

/** A visible table of contents for the whole page. Nothing here opens a tab or a hidden panel. */
export function ChapterIndex() {
  return (
    <section id="explore" data-edit-section="explore" className="pf-section pf-paper pf-index" aria-labelledby="explore-heading">
      <div className="pf-wrap">
        <div className="pf-index-head">
          <div>
            <p className="pf-eyebrow">
              <span className="pf-eyebrow-num" aria-hidden="true">00</span>
              <span>Contents</span>
            </p>
            <h2 id="explore-heading" className="pf-h2" data-edit="explore-title">The index</h2>
          </div>
          <p className="pf-index-note">
            One page, every chapter. Jump straight in or keep scrolling — all eleven sections are already here.
          </p>
        </div>
        <ol className="pf-chapters">
          {CHAPTERS.map((chapter) => (
            <li key={chapter.id}>
              <a href={`/#${chapter.id}`} onClick={onLink} className="pf-chapter">
                <span className="pf-chapter-num" aria-hidden="true">{chapter.n}</span>
                <span className="pf-chapter-label">{chapter.label}</span>
                <span className="pf-chapter-desc">{chapter.desc}</span>
                <span className="pf-chapter-arrow" aria-hidden="true">↘</span>
              </a>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ 01 about */

export function AboutSection({ content }: { content: StudioContent }) {
  return (
    <section id="about" data-edit-section="about" className="pf-section pf-paper pf-about" aria-labelledby="about-heading">
      <div className="pf-wrap">
        <SectionIntro
          id="about-heading"
          index="01"
          kicker="About"
          title="Behind the code"
          lead={content.intro}
          editId="about"
        />

        <div className="pf-about-grid">
          <div className="pf-about-copy">
            <p className="pf-quote" data-edit="about-emphasis">{content.introEmphasis}</p>
            <div className="pf-prose">
              <p>I design and build full-stack apps, from the frontend to backend APIs and databases. For projects that fit free-tier limits, you pay only my project-based development fee, with no recurring hosting or database bill. I’ll flag any paid services or usage limits before we start.</p>
              {content.about.map((paragraph, index) => (
                <p key={index} id={index === 0 ? "who-is-shahan-ali" : undefined}>{paragraph}</p>
              ))}
            </div>

            <dl className="pf-stats">
              {info.stats.map((stat) => (
                <div key={stat.label} className="pf-stat">
                  <dt>{stat.label}</dt>
                  <dd>{stat.value}</dd>
                </div>
              ))}
            </dl>

            <div className="pf-about-link">
              <MoreLink href="/about">Full profile &amp; background</MoreLink>
            </div>
          </div>

          <aside className="pf-card pf-profile" aria-label={`Quick profile of ${content.name}`}>
            <div className="pf-profile-top">
              <picture className="pf-profile-avatar"><img src="/images/proboy-studio.webp" alt={`${content.name} (${content.brand}) avatar`} width="68" height="68" loading="lazy" /></picture>
              <div className="pf-profile-id">
                <p className="pf-profile-name">{content.name}</p>
                <p className="pf-profile-role">{content.role} · {content.brand}</p>
              </div>
            </div>

            <dl className="pf-facts">
              <div><dt>Based in</dt><dd>{content.location}</dd></div>
              <div><dt>Education</dt><dd>{info.education}</dd></div>
              <div><dt>Focus</dt><dd>{info.titles.slice(0, 3).join(" · ")}</dd></div>
              <div><dt>Open to</dt><dd>{content.availability}</dd></div>
            </dl>
          </aside>
        </div>

        <ol className="pf-chapters3">
          {info.chapters.map((chapter) => (
            <li key={chapter.n}>
              <span className="pf-chapters3-n" aria-hidden="true">{chapter.n}</span>
              <h3>{chapter.title}</h3>
              <p>{chapter.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ 02 services */

function ServiceCard({ service, large = false }: { service: ServiceDetail; large?: boolean }) {
  return (
    <article className={`pf-card pf-card-lift pf-service${large ? " pf-service-large" : ""}`}>
      <div className="pf-service-top">
        <span className="pf-service-icon" aria-hidden="true">
          <Icon name={service.icon} className="pf-ico" />
        </span>
        <p className="pf-overline">{service.tier === "primary" ? "Core service" : "Specialist service"}</p>
      </div>
      <h3 className="pf-service-title">{large ? service.title : service.shortTitle}</h3>
      <p className="pf-service-tag">{service.tagline}</p>
      {large ? (
        <ul className="pf-service-list">
          {service.deliverables.slice(0, 3).map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      ) : null}
      <div className="pf-service-foot">
        <div className="pf-chips">
          {service.technologies.slice(0, large ? 4 : 3).map((tech) => (
            <span key={tech} className="pf-chip">{tech}</span>
          ))}
        </div>
        <a
          href={`/services/${service.slug}`}
          onClick={onLink}
          className="pf-service-link"
          aria-label={`Explore ${service.title}`}
        >
          Explore <span aria-hidden="true">↗</span>
        </a>
      </div>
    </article>
  );
}

export function ServicesSection() {
  const featured = services.find((service) => service.slug === "full-stack-web-development") ?? services[0];
  const others = services.filter((service) => service !== featured);

  return (
    <section id="services" data-edit-section="services" className="pf-section pf-dark pf-services" aria-labelledby="services-heading">
      <div className="pf-wrap">
        <SectionIntro
          id="services-heading"
          index="02"
          kicker="Services"
          title="What I can build"
          lead="Full-stack products, frontend interfaces, Shopify storefronts, WhatsApp bots and AI automation — scoped clearly from day one."
          editId="services"
          action={<MoreLink href="/services">All services</MoreLink>}
        />

        <div className="pf-services-grid">
          <ServiceCard service={featured} large />
          {others.map((service) => (
            <ServiceCard key={service.slug} service={service} />
          ))}

          <article className="pf-card pf-card-lift pf-service-cta">
            <div>
              <p className="pf-overline">Something else in mind?</p>
              <h3 className="pf-service-cta-title">Tell me what you&apos;re building.</h3>
              <p className="pf-service-cta-text">
                Share the goal, timeline and any links. You&apos;ll get a clear reply with the next practical step.
              </p>
            </div>
            <div className="pf-service-cta-actions">
              <a href="/#contact" onClick={onLink} className="pf-btn pf-btn-primary pf-btn-sm">
                Start a project <span aria-hidden="true" className="pf-btn-arrow">↘</span>
              </a>
              <a href="/services" onClick={onLink} className="pf-btn pf-btn-ghost pf-btn-sm">
                All services
              </a>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ 03 skills */

export function SkillsSection() {
  return (
    <section id="skills" data-edit-section="skills" className="pf-section pf-dark pf-skills" aria-labelledby="skills-heading">
      <div className="pf-wrap">
        <SectionIntro
          id="skills-heading"
          index="03"
          kicker="Toolkit"
          title="The stack I ship with"
          lead="Six disciplines, from interfaces and APIs to bots, storefronts and infrastructure — all visible at once."
          editId="skills"
        />

        <ul className="pf-stack" aria-label="Core stack">
          {info.skills.map((skill) => (
            <li key={skill.label}>
              <Icon name={skill.icon} className="pf-ico" />
              {skill.label}
            </li>
          ))}
        </ul>

        <div className="pf-skills-grid">
          {info.skillGroups.map((group, index) => (
            <article key={group.title} className="pf-card pf-card-lift pf-skill">
              <p className="pf-skill-index" aria-hidden="true">{String(index + 1).padStart(2, "0")}</p>
              <h3>{group.title}</h3>
              <ul>
                {group.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ 04 projects */

export function ProjectsSection({
  list,
  onDetails,
}: {
  list: Project[];
  onDetails?: (project: Project) => void;
}) {
  const featured = list.find((project) => project.featured) ?? list[0];
  const rest = list.filter((project) => project !== featured);

  return (
    <section id="projects" data-edit-section="projects" className="pf-section pf-paper pf-projects" aria-labelledby="projects-heading">
      <div className="pf-wrap">
        <SectionIntro
          id="projects-heading"
          index="04"
          kicker="Selected work"
          title="Work you can inspect"
          lead="Real builds with source, documentation and live routes. Sample demos are listed separately and clearly labelled."
          editId="projects"
          action={<MoreLink href="/projects">All projects</MoreLink>}
        />

        {!featured ? (
          <div className="pf-card pf-projects-empty">
            <p>No public projects are visible right now. Open the projects page for the full list and source links.</p>
            <a href="/projects" onClick={onLink} className="pf-btn pf-btn-primary pf-btn-sm">Browse projects</a>
          </div>
        ) : (
          <>
            <article className="pf-card pf-card-lift pf-project pf-project-feature">
              <a
                className="pf-project-thumb"
                href={`/projects/${featured.slug}`}
                onClick={onLink}
                aria-label={`View ${featured.title}`}
              >
                <Img
                  src={featured.image}
                  alt={`${featured.title} — ${featured.category} project cover`}
                  width={1000}
                  height={563}
                  sizes="(max-width: 899px) 92vw, 52vw"
                  loading="lazy"
                  className="pf-project-shot"
                />
              </a>
              <div className="pf-project-body">
                <div className="pf-project-meta">
                  <p className="pf-overline">{featured.category}</p>
                  {featured.year ? <span className="pf-project-year">{featured.year}</span> : null}
                </div>
                <h3 className="pf-project-title">
                  <a className="pf-project-title-link" href={`/projects/${featured.slug}`} onClick={onLink}>
                    {featured.title}
                  </a>
                </h3>
                <p className="pf-project-summary">{featured.summary}</p>
                <div className="pf-chips">
                  {featured.technologies.slice(0, 4).map((tech) => (
                    <span key={tech} className="pf-chip">{tech}</span>
                  ))}
                </div>
                <div className="pf-project-actions">
                  <a href={`/projects/${featured.slug}`} onClick={onLink} className="pf-btn pf-btn-primary pf-btn-sm">
                    View project <span aria-hidden="true" className="pf-btn-arrow">↗</span>
                  </a>
                  {onDetails ? (
                    <button type="button" onClick={() => onDetails(featured)} className="pf-btn pf-btn-ghost pf-btn-sm">
                      Quick details
                    </button>
                  ) : null}
                </div>
              </div>
            </article>

            {rest.length > 0 ? (
              <div className="pf-projects-grid">
                {rest.map((project) => (
                  <article key={project.slug} className="pf-card pf-card-lift pf-project">
                    <a
                      className="pf-project-thumb"
                      href={`/projects/${project.slug}`}
                      onClick={onLink}
                      aria-label={`View ${project.title}`}
                    >
                      <Img
                        src={project.image}
                        alt={`${project.title} — ${project.category} project cover`}
                        width={1000}
                        height={563}
                        sizes="(max-width: 639px) 92vw, (max-width: 999px) 46vw, 30vw"
                        loading="lazy"
                        className="pf-project-shot"
                      />
                    </a>
                    <div className="pf-project-body">
                      <div className="pf-project-meta">
                        <p className="pf-overline">{project.category}</p>
                        {project.year ? <span className="pf-project-year">{project.year}</span> : null}
                      </div>
                      <h3 className="pf-project-title">
                        <a className="pf-project-title-link" href={`/projects/${project.slug}`} onClick={onLink}>
                          {project.title}
                        </a>
                      </h3>
                      <p className="pf-project-summary">{project.summary}</p>
                      <div className="pf-chips">
                        {project.technologies.slice(0, 3).map((tech) => (
                          <span key={tech} className="pf-chip">{tech}</span>
                        ))}
                      </div>
                      <div className="pf-project-actions">
                        <a href={`/projects/${project.slug}`} onClick={onLink} className="pf-btn pf-btn-primary pf-btn-sm">
                          View project <span aria-hidden="true" className="pf-btn-arrow">↗</span>
                        </a>
                        {onDetails ? (
                          <button type="button" onClick={() => onDetails(project)} className="pf-btn pf-btn-ghost pf-btn-sm">
                            Quick details
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            ) : null}
          </>
        )}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ 05 ProBoy-MD */

const DEFAULT_BOT_FEATURES = [
  "Baileys Multi-Device session handling with pairing-code authentication",
  "224 verified JavaScript command modules with alias collision handling",
  "Owner, sudo, moderator, group-admin and bot-admin permission gates",
  "Interactive button layer, media utilities and Gemini/AI helpers",
];

export function ProBoyMdSection({ project }: { project?: Project }) {
  const repo = project?.repo || "https://github.com/proboy315/ProBoy-MD";
  const commands = info.stats.find((stat) => /bot commands/i.test(stat.label))?.value || "224";
  const features = (project?.features?.length ? project.features : DEFAULT_BOT_FEATURES).slice(0, 4);
  const summary =
    project?.summary ||
    "An open-source Node.js WhatsApp Multi-Device bot built on Baileys, with modular command files and role-gated dispatch.";
  const facts = [
    "proboy-md / repository facts",
    "",
    `stack      ${(project?.technologies ?? ["Node.js", "Baileys Multi-Device", "JavaScript"]).slice(0, 3).join(" · ")}`,
    `commands   ${commands} files`,
    "pairing    phone-number code",
    `source     ${repo.replace(/^https?:\/\//, "")}`,
  ].join("\n");

  return (
    <section id="proboy-md" data-edit-section="proboy-md" className="pf-section pf-dark pf-bot" aria-labelledby="proboy-md-heading">
      <div className="pf-wrap">
        <SectionIntro
          id="proboy-md-heading"
          index="05"
          kicker="Open-source flagship"
          title="ProBoy-MD"
          lead={summary}
          editId="proboy-md"
        />

        <div className="pf-bot-grid">
          <div className="pf-bot-copy">
            {project?.description?.[0] ? <p className="pf-bot-p">{project.description[0]}</p> : null}
            <ul className="pf-bot-points">
              {features.map((feature) => (
                <li key={feature}>{feature}</li>
              ))}
            </ul>
            <div className="pf-bot-cta">
              <a href="/proboy-md" onClick={onLink} className="pf-btn pf-btn-primary">
                Explore commands &amp; pairing <span aria-hidden="true" className="pf-btn-arrow">↗</span>
              </a>
              <a href={repo} target="_blank" rel="noopener noreferrer" className="pf-btn pf-btn-ghost">
                Source on GitHub
              </a>
            </div>
            <p className="pf-footnote">
              ProBoy-MD uses the unofficial Baileys library and is separate from the official WhatsApp Business Platform API.
            </p>
          </div>

          <div className="pf-bot-visual">
            <div className="pf-term" role="group" aria-label="ProBoy-MD repository facts">
              <div className="pf-term-bar" aria-hidden="true">
                <i /><i /><i />
                <span>proboy-md — facts</span>
              </div>
              <pre className="pf-term-body">{facts}</pre>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ 06 demos */

export function DemosSection() {
  const covers: Record<string,string> = { 'stride-lab':'stride-0', 'atelier-noir':'wardrobe-1', 'orbit-cinema':'cinema-0' };
  const featured = demos.filter(demo => demo.featured && !demo.hidden).sort((a,b) => Number(!!covers[b.slug]) - Number(!!covers[a.slug]));

  return (
    <section id="demos" data-edit-section="demos" className="pf-section pf-paper pf-demos" aria-labelledby="demos-heading">
      <div className="pf-wrap">
        <SectionIntro
          id="demos-heading"
          index="06"
          kicker="Live demos"
          title="Interactive showcase"
          lead="Self-contained interface demonstrations with sample data only — not client deployments. Open any card to try the controls."
          editId="demos"
          action={<MoreLink href="/demos">All {demos.length} demos</MoreLink>}
        />

        <div className="pf-demos-grid">
          {featured.map((demo, index) => (
            <a
              key={demo.slug}
              href={`/demos/${demo.slug}`}
              onClick={onLink}
              className="pf-card pf-card-lift pf-demo"
              style={{ "--pf-a": demo.accent, "--pf-i": demo.ink } as CSSProperties}
            >
              <div className="pf-demo-art">
                {covers[demo.slug] && <img className="shop-preview" src={`/images/${covers[demo.slug]}.webp`} alt="" loading="lazy"/>}
                <div className="pf-demo-top">
                  <span className="pf-demo-index">{String(index + 1).padStart(2, "0")}</span>
                  <span className="pf-demo-cat">{demo.category}</span>
                </div>
                <h3 className="pf-demo-name">{demo.name}</h3>
              </div>
              <div className="pf-demo-info">
                <p>{demo.summary}</p>
                <span className="pf-demo-more">
                  Try the demo <span aria-hidden="true">↗</span>
                </span>
              </div>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ 07 writing */

type WritingPick = {
  slug: string;
  title: string;
  category: string;
  summary: string;
  publishedAt: string;
  tags: string[];
};

/** Three highlights generated from src/data/editorial.ts at build time (see scripts/generate-discovery.mjs). */
const WRITING: WritingPick[] = (writingPicksRaw as WritingPick[])
  .filter((item) => item && item.slug && item.title)
  .slice(0, 3);

export function WritingSection() {
  const writing = WRITING;

  return (
    <section id="blog" data-edit-section="blog" className="pf-section pf-dark pf-writing" aria-labelledby="blog-heading">
      <div className="pf-wrap">
        <SectionIntro
          id="blog-heading"
          index="07"
          kicker="Writing"
          title="Notes from the work"
          lead="Source-checked notes on rendering, structured data, AI visibility and what it takes to ship reliable software."
          editId="blog"
          action={<MoreLink href="/blog">All articles</MoreLink>}
        />

        <div className="pf-articles">
          {writing.map((article) => (
            <a key={article.slug} href={`/blog/${article.slug}`} onClick={onLink} className="pf-card pf-card-lift pf-article">
              <div className="pf-article-meta">
                <span className="pf-overline">{article.category}</span>
                <time className="pf-article-date" dateTime={article.publishedAt}>{formatDay(article.publishedAt)}</time>
              </div>
              <h3 className="pf-article-title">{article.title}</h3>
              <p className="pf-article-summary">{article.summary}</p>
              <div className="pf-chips">
                {article.tags.slice(0, 3).map((tag) => (
                  <span key={tag} className="pf-chip">{tag}</span>
                ))}
              </div>
              <span className="pf-article-foot">
                Read article <span aria-hidden="true">↗</span>
              </span>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ 08 friends */

export function FriendsSection() {
  return (
    <section id="friends" data-edit-section="friends" className="pf-section pf-paper pf-friends" aria-labelledby="friends-heading">
      <div className="pf-wrap">
        <SectionIntro
          id="friends-heading"
          index="08"
          kicker="Network"
          title="People I build with"
          lead="Developers and friends whose work I respect. Every card links to the public profile its owner maintains."
          editId="friends"
          action={<MoreLink href="/friends">Full friends page</MoreLink>}
        />

        <ul className="pf-friends-grid">
          {friends.map((friend) => {
            const body = (
              <>
                <div className="pf-friend-photo">
                  {friend.image ? (
                    <img
                      className="pf-friend-img"
                      src={friend.image}
                      alt={friend.imageAlt || `Portrait of ${friend.name}`}
                      width={480}
                      height={600}
                      loading="lazy"
                      decoding="async"
                    />
                  ) : (
                    <span className="pf-friend-mono" aria-hidden="true">{initials(friend.name)}</span>
                  )}
                </div>
                <div className="pf-friend-body">
                  <h3 className="pf-friend-name">{friend.name}</h3>
                  <p className="pf-friend-role">{friend.role}</p>
                  <p className="pf-friend-desc">{friend.description}</p>
                  {friend.url ? (
                    <span className="pf-friend-link">
                      {friend.urlLabel || "Visit profile"} <span aria-hidden="true">↗</span>
                    </span>
                  ) : (
                    <span className="pf-friend-link">
                      <Icon name="lock" className="pf-ico-sm" />
                      {friend.status || "No public link yet"}
                    </span>
                  )}
                </div>
              </>
            );
            return (
              <li key={friend.id} className="pf-friend-li">
                {friend.url ? (
                  <a
                    href={friend.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="pf-card pf-card-lift pf-friend"
                    aria-label={`${friend.name} — ${friend.urlLabel || "Visit profile"} (opens in a new tab)`}
                  >
                    {body}
                  </a>
                ) : (
                  <div className="pf-card pf-friend pf-friend-nolink">{body}</div>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ 09 certificates */

export function CertificatesSection() {
  const certificate = info.certificate;
  const certAlt = gallery[0]?.alt || `${certificate.title} — ${certificate.awardedTo}`;

  return (
    <section
      id="certificates"
      data-edit-section="certificates"
      className="pf-section pf-dark pf-cert"
      aria-labelledby="certificates-heading"
    >
      <div className="pf-wrap">
        <SectionIntro
          id="certificates-heading"
          index="09"
          kicker="Recognition"
          title="Credentials"
          lead={certificate.subtitle}
          editId="certificates"
        />

        <div className="pf-cert-grid">
          <figure className="pf-cert-media">
            <picture>
              <source
                type="image/avif"
                srcSet="/images/quizoff-certificate-640.avif 640w, /images/quizoff-certificate-1000.avif 1000w"
                sizes="(max-width: 979px) 92vw, 56vw"
              />
              <source
                type="image/webp"
                srcSet="/images/quizoff-certificate-640.webp 640w, /images/quizoff-certificate-1000.webp 1000w"
                sizes="(max-width: 979px) 92vw, 56vw"
              />
              <img
                className="pf-cert-img"
                src="/images/quizoff-certificate-1000.jpg"
                srcSet="/images/quizoff-certificate-640.jpg 640w, /images/quizoff-certificate-1000.jpg 1000w"
                sizes="(max-width: 979px) 92vw, 56vw"
                alt={certAlt}
                width={1000}
                height={707}
                loading="lazy"
                decoding="async"
              />
            </picture>
          </figure>

          <div className="pf-cert-card">
            <p className="pf-cert-eyebrow">Certificate of Recognition</p>
            <h3 className="pf-cert-title">{certificate.title}</h3>
            <p className="pf-cert-date">{certificate.date}</p>
            <p className="pf-cert-quote">{certificate.quote}</p>
            <dl className="pf-cert-facts">
              {certificate.facts.map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ 10 questions */

export function QuestionsSection() {
  return (
    <section id="qa" data-edit-section="qa" className="pf-section pf-paper pf-qa" aria-labelledby="qa-heading">
      <div className="pf-wrap">
        <SectionIntro
          id="qa-heading"
          index="10"
          kicker="Direct answers"
          title="Questions, answered"
          lead="Straight answers about who I am, what I build and how to work together — no tab needed."
          editId="qa"
        />

        <div className="pf-qa-grid">
          {info.faq.map((item, index) => (
            <article key={item.q} className="pf-qa-item">
              <h3 id={FAQ_IDS[index] || `faq-question-${index + 1}`} className="pf-qa-q">{item.q}</h3>
              <p className="pf-qa-a">{item.a}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ 11 contact */

export function ContactSection({ content }: { content: StudioContent }) {
  const socialLinks = info.socials.filter((social) => Boolean(social.url));

  return (
    <section id="contact" data-edit-section="contact" className="pf-section pf-dark pf-contact" aria-labelledby="contact-heading">
      <div className="pf-wrap">
        <div className="pf-contact-head">
          <p className="pf-eyebrow">
            <span className="pf-eyebrow-num" aria-hidden="true">11</span>
            <span>Contact</span>
          </p>
          <h2 id="contact-heading" className="pf-contact-title">
            Let&apos;s build something <em>reliable.</em>
          </h2>
          <p className="pf-lead">
            {content.availability}. Share the goal, timeline and any links — I&apos;ll take it from there.
          </p>
        </div>

        <div className="pf-contact-grid">
          <div className="pf-contact-info">
            <ul className="pf-contact-list">
              <li>
                <span className="pf-contact-k">Email</span>
                <a href={`mailto:${content.email}`}>{content.email}</a>
              </li>
              <li>
                <span className="pf-contact-k">WhatsApp</span>
                <a href={info.whatsapp} target="_blank" rel="noopener noreferrer">{info.phone}</a>
              </li>
              <li>
                <span className="pf-contact-k">Based in</span>
                <span>{content.location}</span>
              </li>
              <li>
                <span className="pf-contact-k">Status</span>
                <span>{content.availability}</span>
              </li>
            </ul>

            <div className="pf-contact-quick">
              <a href={`mailto:${content.email}`} className="pf-btn pf-btn-primary">
                Email me <span aria-hidden="true" className="pf-btn-arrow">↗</span>
              </a>
              <a href="/contact" onClick={onLink} className="pf-btn pf-btn-ghost">
                Contact page
              </a>
            </div>

            <div className="pf-contact-socials">
              {socialLinks.map((social) => (
                <a
                  key={social.id}
                  href={social.url}
                  target={social.url.startsWith("http") ? "_blank" : undefined}
                  rel={social.url.startsWith("http") ? "noopener noreferrer" : undefined}
                  className="pf-soc"
                  aria-label={social.label}
                  title={social.label}
                >
                  <Icon name={social.id} className="pf-ico" />
                </a>
              ))}
            </div>
          </div>

          <div className="pf-card pf-form-card">
            <h3 className="pf-form-title">Send a message</h3>
            <p className="pf-form-note">Share the goal, timeline and any links. Fields marked * are required.</p>
            <ContactForm compact />
          </div>
        </div>
      </div>
    </section>
  );
}
