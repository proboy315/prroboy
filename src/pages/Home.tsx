import { useState, type ReactNode } from "react";
import { demos, gallery, info, services, site, type Project } from "../lib/data";
import { onLink } from "../lib/router";
import { botLd, certificateLd, faqLd, personLd, profilePageLd, useSeo, websiteLd } from "../lib/seo";
import { HeroBillboard } from "../components/series/Hero";
import { EpisodeCard, PALETTES, ProjectCard, Rail, SectionHead } from "../components/series/primitives";
import { IntroModal, ProjectModal } from "../components/series/Modals";
import { useProfile, viewerProfiles, type SectionId } from "../components/series/profile";
import { useContent, usePublicProjects } from "../lib/studioStore";

const mono = (label: string) => label.replace(/[^A-Za-z0-9+#]/g, "").slice(0, 2).toUpperCase() || label.slice(0, 2).toUpperCase();
const FAQ_IDS = ["faq-who-is-shahan-ali", "faq-shahan-ali-identity", "faq-services", "faq-what-is-proboy-md", "faq-credential", "faq-contact"];

function QuickLinks({ stats }: { stats: { label: string; value: string }[] }) {
  const items = [
    { code: "01", label: "Projects", title: "Real, inspectable work", meta: `${stats[0]?.value || 4} public projects`, href: "/projects", palette: PALETTES[0] },
    { code: "02", label: "Demos", title: "Interactive UI examples", meta: `${stats[3]?.value || 24} browser demos`, href: "/demos", palette: PALETTES[2] },
    { code: "03", label: "ProBoy-MD", title: "The WhatsApp bot", meta: `${stats[1]?.value || 224} command modules`, href: "/proboy-md", palette: PALETTES[3] },
    { code: "04", label: "Services", title: "What I can build", meta: "Full-stack, bots, Shopify, AI", href: "/services", palette: PALETTES[1] },
    { code: "05", label: "Writing", title: "Engineering notes", meta: "Source-checked articles", href: "/blog", palette: PALETTES[4] },
    { code: "06", label: "Contact", title: "Start a conversation", meta: "Open to freelance work", href: "/contact", palette: PALETTES[0] },
  ];
  return (
    <section id="explore" data-edit-section="explore" aria-labelledby="explore-heading" className="sr-slide-in relative z-10 -mt-10 pb-6 sm:-mt-14">
      <div className="gutter mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="sr-kicker mb-2">Explore</p>
          <h2 id="explore-heading" data-edit="explore-title" className="text-xl font-semibold tracking-tight text-bone sm:text-2xl">Start with the proof</h2>
        </div>
        <p className="hidden text-xs text-smoke sm:block">Projects, demos and services in one place</p>
      </div>
      <Rail label="Explore the work">
        {items.map((item) => (
          <a
            key={item.code}
            href={item.href}
            onClick={onLink}
            className="group w-[84vw] shrink-0 snap-start sm:w-[56vw] lg:w-[36vw] xl:w-[30vw]"
          >
            <div
              className="hover-lit relative flex h-full min-h-[330px] flex-col justify-end overflow-hidden rounded-2xl p-6 ring-1 ring-white/10 transition duration-500 group-hover:ring-crimson-2/60"
              style={{ background: `radial-gradient(120% 90% at 20% 0%, ${item.palette.via}, ${item.palette.from} 55%, ${item.palette.to})` }}
            >
              <div className="sr-scan absolute inset-0 opacity-[0.18]" aria-hidden="true" />
              <span aria-hidden="true" className="absolute -right-3 -top-6 font-display text-[9rem] leading-none text-white/[0.07]">
                {item.code}
              </span>
              <div className="relative">
                <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-crimson-2">{item.label}</p>
                <h3 className="mt-2 font-display text-4xl leading-[0.9] tracking-wide text-bone sm:text-5xl">{item.title}</h3>
                <p className="mt-3 text-sm leading-relaxed text-bone/75">{item.meta}</p>
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {item.label === "ProBoy-MD" ? (
                    ["Node.js", "Baileys", "Pairing"].map((tech) => (
                      <span key={tech} className="rounded-full bg-black/35 px-2.5 py-1 text-[11px] text-bone/90">{tech}</span>
                    ))
                  ) : (
                    item.meta.split(/[,·]/).slice(0, 3).map((tech) => (
                      <span key={tech} className="rounded-full bg-black/35 px-2.5 py-1 text-[11px] text-bone/90">{tech.trim()}</span>
                    ))
                  )}
                </div>
                <span className="mt-5 inline-flex items-center gap-2 text-xs font-bold tracking-[0.2em] text-bone">
                  EXPLORE <span aria-hidden="true">→</span>
                </span>
              </div>
            </div>
          </a>
        ))}
      </Rail>
    </section>
  );
}

function AboutSection({ content }: { content: ReturnType<typeof useContent> }) {
  return (
    <section id="about" data-edit-section="about" className="gutter mx-auto max-w-[1440px] scroll-mt-24 py-20 lg:py-28">
      <SectionHead kicker="Profile" title="ABOUT ME" synopsis={content.intro} editId="about" motion="slide" />
      <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-16">
        <div className="sr-slide-in mx-auto w-full max-w-md lg:max-w-none">
          <div className="relative aspect-[4/5] overflow-hidden rounded-2xl ring-1 ring-white/10">
            <picture className="absolute inset-0 block">
              <source
                type="image/avif"
                srcSet="/images/shahan-ali-portrait-480.avif 480w, /images/shahan-ali-portrait-800.avif 800w, /images/shahan-ali-portrait-1200.avif 1200w"
                sizes="(max-width: 1023px) 92vw, 42vw"
              />
              <source
                type="image/webp"
                srcSet="/images/shahan-ali-portrait-480.webp 480w, /images/shahan-ali-portrait-800.webp 800w, /images/shahan-ali-portrait-1200.webp 1200w"
                sizes="(max-width: 1023px) 92vw, 42vw"
              />
              <img
                src="/images/shahan-ali-portrait-800.jpg"
                srcSet="/images/shahan-ali-portrait-480.jpg 480w, /images/shahan-ali-portrait-800.jpg 800w"
                sizes="(max-width: 1023px) 92vw, 42vw"
                alt={`${content.name} (${content.brand}) — ${content.role} in ${content.location}`}
                width={info.portrait.width}
                height={info.portrait.height}
                loading="lazy"
                decoding="async"
                className="absolute inset-0 h-full w-full object-cover object-[50%_18%]"
              />
            </picture>
            <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/90 to-transparent" />
            <div className="absolute bottom-5 left-5 right-5 flex items-end justify-between">
              <div>
                <p className="text-[10px] font-bold tracking-[0.3em] text-crimson-2">{content.brand}</p>
                <p className="font-display text-3xl leading-none text-bone">{content.name}</p>
              </div>
              <span className="rounded border border-white/30 px-1.5 text-[10px] font-bold text-bone">PK</span>
            </div>
          </div>
        </div>
        <div className="sr-reveal">
          <p data-edit="about-emphasis" className="font-serif text-[clamp(1.6rem,3.2vw,2.6rem)] italic leading-[1.15] text-bone">{content.introEmphasis}</p>
          <div className="sr-prose mt-4">
            {content.about.map((paragraph, index) => (
              <p key={paragraph} id={index === 0 ? "who-is-shahan-ali" : undefined}>{paragraph}</p>
            ))}
          </div>
          <div className="sr-stagger mt-10 grid gap-px overflow-hidden rounded-xl bg-white/10 sm:grid-cols-2">
            {info.chapters.map((chapter) => (
              <div key={chapter.n} className="bg-ink-2 p-5">
                <p className="text-[10px] font-bold uppercase tracking-[0.28em] text-smoke">{chapter.n}</p>
                <p className="mt-2 text-base font-semibold text-bone">{chapter.title}</p>
                <p className="mt-1 text-xs leading-relaxed text-mist">{chapter.text}</p>
              </div>
            ))}
          </div>
          <dl className="sr-stagger mt-8 grid grid-cols-2 gap-4 sm:grid-cols-4">
            {info.stats.map((item) => (
              <div key={item.label} className="sr-card p-4">
                <dd className="font-display text-4xl leading-none text-bone">{item.value}</dd>
                <dt className="mt-1 text-[11px] uppercase tracking-[0.2em] text-smoke">{item.label}</dt>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}

function ServicesSection() {
  return (
    <section id="services" data-edit-section="services" className="scroll-mt-24 py-20 lg:py-28">
      <SectionHead
        kicker="Capabilities"
        title="SERVICES"
        editId="services"
        motion="slide"
        synopsis="Four primary commercial services, backed by dedicated frontend UI engineering."
        action={
          <a href="/services" onClick={onLink} className="sr-btn-ghost">
            All services
          </a>
        }
      />
      <Rail label="Services">
        {services.map((service, i) => {
          const palette = PALETTES[i % PALETTES.length];
          return (
            <a
              key={service.slug}
              href={`/services/${service.slug}`}
              onClick={onLink}
              className="group w-[84vw] shrink-0 snap-start sm:w-[56vw] lg:w-[36vw] xl:w-[30vw]"
            >
              <div
                className="relative flex h-full min-h-[380px] flex-col justify-end overflow-hidden rounded-2xl p-6 ring-1 ring-white/10 transition duration-500 group-hover:ring-crimson-2/60"
                style={{ background: `radial-gradient(120% 90% at 20% 0%, ${palette.via}, ${palette.from} 55%, ${palette.to})` }}
              >
                <div className="sr-scan absolute inset-0 opacity-[0.18]" />
                <span aria-hidden="true" className="absolute -right-3 -top-6 font-display text-[9rem] leading-none text-white/[0.07]">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <div className="relative">
                  <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-crimson-2">
                    {service.tier === "secondary" ? "Supporting" : "Primary"}
                  </p>
                  <h3 className="mt-2 font-display text-4xl leading-[0.9] tracking-wide text-bone sm:text-5xl">{service.shortTitle}</h3>
                  <p className="mt-3 text-sm leading-relaxed text-bone/75">{service.tagline}</p>
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {service.technologies.slice(0, 4).map((tech) => (
                      <span key={tech} className="rounded-full bg-black/35 px-2.5 py-1 text-[11px] text-bone/90">
                        {tech}
                      </span>
                    ))}
                  </div>
                  <span className="mt-5 inline-flex items-center gap-2 text-xs font-bold tracking-[0.2em] text-bone">
                    EXPLORE <span aria-hidden="true">→</span>
                  </span>
                </div>
              </div>
            </a>
          );
        })}
      </Rail>
    </section>
  );
}

function SkillsSection() {
  const [active, setActive] = useState(0);
  const group = info.skillGroups[active];
  return (
    <section id="skills" className="gutter mx-auto max-w-[1440px] scroll-mt-24 py-20 lg:py-28">
      <SectionHead kicker="Technical expertise" title="SKILLS" synopsis="The stack behind the services, grouped by discipline." editId="skills" motion="slide" />
      <div className="grid gap-8 lg:grid-cols-[280px_minmax(0,1fr)] lg:gap-14">
        <div
          role="tablist"
          aria-label="Skill categories"
          className="rail -mx-[var(--gutter)] flex gap-2 overflow-x-auto px-[var(--gutter)] lg:mx-0 lg:flex-col lg:gap-1 lg:overflow-visible lg:px-0"
        >
          {info.skillGroups.map((item, i) => (
            <button
              key={item.title}
              type="button"
              role="tab"
              aria-selected={i === active}
              onClick={() => setActive(i)}
              className={`relative shrink-0 rounded-lg px-4 py-3 text-left transition lg:px-5 ${
                i === active ? "bg-white/[0.07] ring-1 ring-white/10" : "hover:bg-white/[0.04]"
              }`}
            >
              <span className={`block font-display text-2xl tracking-wide lg:text-3xl ${i === active ? "text-bone" : "text-mist"}`}>{item.title}</span>
            </button>
          ))}
        </div>
        <div role="tabpanel" key={active} className="pb-tab-in min-h-[340px]">
          <p className="mb-5 text-sm text-mist">{group.title}</p>
          <div className="sr-stagger grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
            {group.items.map((item) => (
              <div
                key={item}
                className="group relative flex min-h-[132px] flex-col overflow-hidden rounded-xl bg-ink-2 p-4 ring-1 ring-white/10 transition hover:ring-white/20"
              >
                <span
                  aria-hidden="true"
                  className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-crimson/25 opacity-0 blur-2xl transition duration-500 group-hover:opacity-100"
                />
                <span className="relative grid h-11 w-11 place-items-center rounded-lg bg-white/[0.06] font-display text-2xl tracking-wide text-crimson-2">
                  {mono(item)}
                </span>
                <span className="relative mt-4 text-[15px] font-semibold leading-snug text-bone">{item}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function ProjectsSection({ onDetails, list }: { onDetails: (project: Project) => void; list: Project[] }) {
  return (
    <section id="projects" data-edit-section="projects" className="scroll-mt-24 py-20 lg:py-28">
      <SectionHead
        kicker="Selected work"
        title="PROJECTS"
        editId="projects"
        motion="slide"
        synopsis="Real builds you can inspect: source, documentation and working routes. Sample demos are listed separately."
        action={
          <a href="/projects" onClick={onLink} className="sr-btn-ghost">
            All projects
          </a>
        }
      />
      <Rail label="Projects">
        {list.map((project) => (
          <ProjectCard key={project.slug} project={project} onDetails={onDetails} />
        ))}
      </Rail>
    </section>
  );
}

function DemosSection() {
  return (
    <section id="demos" data-edit-section="demos" className="scroll-mt-24 py-20 lg:py-28">
      <SectionHead
        kicker="Interactive examples"
        title="LIVE DEMOS"
        editId="demos"
        motion="slide"
        synopsis="Self-contained interactive interface demonstrations with sample data only — not client deployments."
        action={
          <a href="/demos" onClick={onLink} className="sr-btn-ghost">
            Open demos directory
          </a>
        }
      />
      <Rail label="Interactive demos">
        {demos.map((demo, i) => (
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
    </section>
  );
}

function CertificatesSection() {
  const certificate = info.certificate;
  return (
    <section id="certificates" data-edit-section="certificates" className="gutter mx-auto max-w-[1440px] scroll-mt-24 py-20 lg:py-28">
      <SectionHead kicker="Recognition" title="CREDENTIALS" synopsis={certificate.subtitle} editId="certificates" motion="zoom" />
      <div className="grid gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <div className="sr-reveal overflow-hidden rounded-2xl ring-1 ring-gold/25">
          <picture className="block w-full">
            <source type="image/avif" srcSet="/images/quizoff-certificate-640.avif 640w, /images/quizoff-certificate-1000.avif 1000w" sizes="(max-width: 1023px) 92vw, 58vw" />
            <source type="image/webp" srcSet="/images/quizoff-certificate-640.webp 640w, /images/quizoff-certificate-1000.webp 1000w" sizes="(max-width: 1023px) 92vw, 58vw" />
            <img
              src="/images/quizoff-certificate-1000.jpg"
              srcSet="/images/quizoff-certificate-640.jpg 640w, /images/quizoff-certificate-1000.jpg 1000w"
              sizes="(max-width: 1023px) 92vw, 58vw"
              alt={gallery[0]?.alt || `${certificate.title} — ${certificate.awardedTo}`}
              width={1000}
              height={707}
              loading="lazy"
              decoding="async"
              className="block h-auto w-full object-cover"
            />
          </picture>
        </div>
        <div className="sr-reveal relative flex flex-col overflow-hidden rounded-2xl bg-[radial-gradient(120%_80%_at_50%_0%,#2a1f10,#0d0b08_60%,#07070a)] p-6 ring-1 ring-gold/20 sm:p-8">
          <div aria-hidden="true" className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-gold/70 to-transparent" />
          <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-gold">Certificate of Recognition</p>
          <h3 className="mt-4 font-display text-[clamp(2.2rem,4.5vw,3.6rem)] leading-[0.92] text-bone">{certificate.title}</h3>
          <p className="mt-2 text-xs font-semibold uppercase tracking-[0.2em] text-gold">{certificate.date}</p>
          <p className="mt-4 text-[13px] leading-relaxed text-bone/70">{certificate.quote}</p>
          <dl className="mt-6 grid gap-px overflow-hidden rounded-xl bg-gold/15 sm:grid-cols-2">
            {certificate.facts.map(([label, value]) => (
              <div key={label} className="bg-[#0d0b08] p-4">
                <dt className="text-[10px] font-bold uppercase tracking-[0.24em] text-smoke">{label}</dt>
                <dd className="mt-1 text-sm font-medium text-bone">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}

function QaSection() {
  return (
    <section id="qa" data-edit-section="qa" className="gutter mx-auto max-w-[1440px] scroll-mt-24 py-20 lg:py-28">
      <SectionHead kicker="Direct answers" title="QUESTIONS" editId="qa" motion="slide" synopsis="Straight answers about who this is, what is built and how to hire." />
      <div className="sr-reveal sr-stagger mx-auto max-w-4xl divide-y divide-white/10 border-y border-white/10">
        {info.faq.map((item, i) => (
          <details key={item.q} className="group py-5" open={i === 0}>
            <summary className="flex cursor-pointer list-none items-center justify-between gap-6">
              <h3 id={FAQ_IDS[i] || `faq-question-${i + 1}`} className="font-display text-2xl tracking-wide text-bone sm:text-3xl">{item.q}</h3>
              <span
                aria-hidden="true"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-white/20 text-lg text-bone transition group-open:rotate-45 group-open:border-crimson-2 group-open:text-crimson-2"
              >
                +
              </span>
            </summary>
            <p className="mt-3 max-w-3xl text-[15px] leading-relaxed text-bone/75">{item.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

function ContactSection() {
  return (
    <section id="contact" data-edit-section="contact" className="relative flex min-h-[80svh] flex-col items-center justify-center overflow-hidden px-4 py-24 text-center">
      <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(60%_50%_at_50%_60%,rgba(229,19,43,0.18),transparent_70%)]" />
      <p className="sr-kicker relative sr-reveal">Let&apos;s work together</p>
      <h2 className="sr-reveal relative mt-4 font-display text-[clamp(3.6rem,11vw,9rem)] leading-[0.85] text-bone">LET&apos;S BUILD SOMETHING RELIABLE</h2>
      <p className="sr-reveal relative mt-6 max-w-xl text-base leading-relaxed text-mist">{info.heroEmphasis}</p>
      <div className="sr-reveal relative mt-10 flex flex-wrap justify-center gap-3">
        <a href="/contact" onClick={onLink} className="sr-btn rounded-full px-7">
          Start a project
        </a>
        <a href={info.whatsapp} target="_blank" rel="noopener noreferrer" className="sr-btn-ghost rounded-full px-7">
          WhatsApp
        </a>
        <a href={`mailto:${info.email}`} className="sr-btn-ghost rounded-full px-7">
          Email
        </a>
      </div>
      <div className="sr-reveal relative mt-16 flex flex-wrap justify-center gap-6 text-xs font-semibold tracking-[0.24em] text-smoke">
        {info.socials
          .filter((social) => social.url)
          .map((social) => (
            <a
              key={social.id}
              href={social.url}
              target={social.url.startsWith("http") ? "_blank" : undefined}
              rel={social.url.startsWith("http") ? "noopener noreferrer" : undefined}
              className="transition hover:text-bone"
            >
              {social.label.toUpperCase()}
            </a>
          ))}
      </div>
    </section>
  );
}

export default function Home() {
  const content = useContent();
  const publicProjects = usePublicProjects();
  const profile = useProfile();
  const order = (viewerProfiles.find((item) => item.id === profile) ?? viewerProfiles[0]).order;
  const [intro, setIntro] = useState(false);
  const [project, setProject] = useState<Project | null>(null);

  useSeo({
    title: content.seoTitle || info.seo.title,
    description: content.seoDescription || info.seo.description,
    path: "/",
    ogType: "profile",
    jsonLd: [
      profilePageLd({
        path: "/",
        name: info.seo.title,
        description:
          "Official profile of Shahan Ali (PROBOY), a full-stack and frontend developer in Burewala, Punjab, Pakistan. It links his background, services, projects, credentials and contact routes.",
        speakable: ["#who-is-shahan-ali", "#qa"],
      }),
      personLd(),
      websiteLd(),
      botLd(),
      faqLd(info.faq, "/"),
      {
        "@context": "https://schema.org",
        "@type": "ItemList",
        name: `Projects by ${content.name} (${content.brand})`,
        itemListElement: publicProjects.map((p, i) => ({
          "@type": "ListItem",
          position: i + 1,
          name: p.title,
          description: p.summary,
          url: `${site}/projects/${p.slug}`,
        })),
      },
      certificateLd(),
    ],
  });

  const sections: Record<SectionId, ReactNode> = {
    about: <AboutSection content={content} />,
    services: <ServicesSection />,
    skills: <SkillsSection />,
    projects: <ProjectsSection onDetails={setProject} list={publicProjects} />,
    demos: <DemosSection />,
    certificates: <CertificatesSection />,
    qa: <QaSection />,
    contact: <ContactSection />,
  };

  return (
    <>
      <HeroBillboard onPlay={() => setIntro(true)} />
      <QuickLinks stats={info.stats} />
      {order.map((id) => (
        <div key={id}>{sections[id]}</div>
      ))}
      {intro && <IntroModal onClose={() => setIntro(false)} />}
      {project && <ProjectModal project={project} onClose={() => setProject(null)} />}
    </>
  );
}
