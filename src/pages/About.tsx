import Icon from "../components/Icon";
import { info, site } from "../lib/data";
import { useContent } from "../lib/studioStore";
import { usePublicProjects } from "../lib/studioStore";
import { onLink } from "../lib/router";
import { breadcrumbLd, personLd, useSeo } from "../lib/seo";
import { Crumbs } from "../components/series/primitives";

const APPROACH = [
  {
    title: "1. Modular, Readable Architecture",
    text: "Whether structuring 224 command modules in ProBoy-MD or building multi-route React and TypeScript applications, code is separated into clear responsibilities so features can be audited and extended safely.",
  },
  {
    title: "2. Performance & Accessibility First",
    text: "Interfaces are built with semantic HTML, keyboard navigation, visible focus states, lean asset sizes, and clean metadata so both human visitors and search engines can parse every page accurately.",
  },
  {
    title: "3. Honest Technical Scope",
    text: "Every project and service clearly documents what is built, which technologies power it, and what external dependencies or limitations apply — without inflated metrics or unverified claims.",
  },
];

const label = "text-[10px] font-bold uppercase tracking-[0.28em] text-smoke";

export default function AboutPage() {
  const content = useContent();
  const projects = usePublicProjects();
  const trail: [string, string][] = [
    ["Home", "/"],
    ["About", "/about"],
  ];

  useSeo({
    title: `About Shahan Ali | Developer in Burewala`,
    description: `Meet Shahan Ali (PROBOY), a developer and ICS student in Burewala. Read about his work, ProBoy-MD, education and contact links.`,
    path: "/about",
    ogType: "profile",
    jsonLd: [
      breadcrumbLd(trail),
      {
        "@context": "https://schema.org",
        "@type": "ProfilePage",
        name: `About ${content.name} (${content.brand})`,
        url: `${site}/about`,
        mainEntity: { "@id": `${site}/#person` },
      },
      personLd(),
    ],
  });

  return (
    <article className="sr-page gutter mx-auto max-w-[1440px]">
      <Crumbs items={trail} />

      <header className="sr-reveal max-w-4xl">
        <p className="sr-kicker">Biography &amp; Technical Profile</p>
        <h1 className="sr-page-title mt-4 text-bone">ABOUT {content.name.toUpperCase()}</h1>
        <p className="mt-5 font-serif text-[clamp(1.5rem,3vw,2.4rem)] italic leading-[1.15] text-bone">{content.introEmphasis}</p>
      </header>

      <section className="mt-12 grid gap-10 lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)] lg:gap-14" aria-labelledby="background-heading">
        <div className="relative aspect-[4/5] self-start overflow-hidden rounded-2xl ring-1 ring-white/10">
          <img
            src="/images/shahan-ali-portrait-800.jpg"
            alt={info.portrait.alt}
            width={info.portrait.width}
            height={info.portrait.height}
            loading="lazy"
            decoding="async"
            className="absolute inset-0 h-full w-full object-cover object-top"
          />
          <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/90 to-transparent" />
          <div className="absolute bottom-5 left-5 right-5">
            <p className="text-[10px] font-bold tracking-[0.3em] text-crimson-2">{info.brand}</p>
            <p className="font-display text-3xl leading-none text-bone">{content.name}</p>
          </div>
        </div>

        <div className="sr-prose">
          <h2 id="background-heading">Background</h2>
          {content.about.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}

          <div className="mt-8 grid gap-px overflow-hidden rounded-xl bg-white/10 sm:grid-cols-2">
            <div className="bg-ink-2 p-5">
              <p className={label}>Education</p>
              <p className="mt-2 text-base font-semibold text-bone">{info.institution.name}</p>
              <p className="mt-0.5 text-xs text-mist">
                {info.institution.program} · {info.institution.status}
              </p>
            </div>
            <div className="bg-ink-2 p-5">
              <p className={label}>Location</p>
              <p className="mt-2 text-base font-semibold text-bone">{content.location}</p>
              <p className="mt-0.5 text-xs text-mist">{info.availability}</p>
            </div>
          </div>

          <div className="mt-4 grid gap-px overflow-hidden rounded-xl bg-white/10 sm:grid-cols-3">
            {info.chapters.map((chapter) => (
              <div key={chapter.n} className="bg-ink-2 p-5">
                <p className={label}>{chapter.n}</p>
                <p className="mt-2 text-base font-semibold text-bone">{chapter.title}</p>
                <p className="mt-1 text-xs leading-relaxed text-mist">{chapter.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mt-20" aria-labelledby="credential-heading">
        <p className="sr-kicker">Credential</p>
        <h2 id="credential-heading" className="mt-3 font-display text-[clamp(2.4rem,5vw,4rem)] leading-[0.9] text-bone">
          {info.certificate.title}
        </h2>
        <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          <div className="overflow-hidden rounded-2xl ring-1 ring-gold/25">
            <img
              src={info.certificate.previewImage}
              alt={`${info.certificate.title} — ${info.certificate.awardedTo}`}
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover"
            />
          </div>
          <div className="relative flex flex-col overflow-hidden rounded-2xl bg-[radial-gradient(120%_80%_at_50%_0%,#2a1f10,#0d0b08_60%,#07070a)] p-6 ring-1 ring-gold/20 sm:p-8">
            <div aria-hidden="true" className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-gold/70 to-transparent" />
            <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-gold">{info.certificate.subtitle}</p>
            <p className="mt-2 text-xs font-semibold uppercase tracking-[0.2em] text-gold">{info.certificate.date}</p>
            <p className="mt-4 text-[13px] leading-relaxed text-bone/70">{info.certificate.quote}</p>
            <dl className="mt-6 grid gap-px overflow-hidden rounded-xl bg-gold/15 sm:grid-cols-2">
              {info.certificate.facts.map(([key, value]) => (
                <div key={key} className="bg-[#0d0b08] p-4">
                  <dt className="text-[10px] font-bold uppercase tracking-[0.24em] text-smoke">{key}</dt>
                  <dd className="mt-1 text-sm font-medium text-bone">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      <section className="mt-20" aria-labelledby="approach-heading">
        <p className="sr-kicker">Engineering Approach</p>
        <h2 id="approach-heading" className="mt-3 font-display text-[clamp(2.4rem,5vw,4rem)] leading-[0.9] text-bone">
          How {content.name} Builds Software
        </h2>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {APPROACH.map((item) => (
            <div key={item.title} className="sr-card p-6">
              <h3 className="text-base font-semibold text-bone">{item.title}</h3>
              <p className="mt-3 text-sm leading-relaxed text-bone/75">{item.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-20" aria-labelledby="stack-heading">
        <p className="sr-kicker">Technical Stack</p>
        <h2 id="stack-heading" className="mt-3 font-display text-[clamp(2.4rem,5vw,4rem)] leading-[0.9] text-bone">
          Tools of the trade
        </h2>
        <div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {info.skillGroups.map((group) => (
            <div key={group.title} className="sr-card p-6">
              <h3 className="font-display text-2xl tracking-wide text-bone">{group.title}</h3>
              <div className="mt-4 flex flex-wrap gap-1.5">
                {group.items.map((item) => (
                  <span key={item} className="sr-chip">
                    {item}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-20" aria-labelledby="selected-projects-heading">
        <p className="sr-kicker">Selected work</p>
        <h2 id="selected-projects-heading" className="mt-3 font-display text-[clamp(2.4rem,5vw,4rem)] leading-[0.9] text-bone">
          Projects by {content.name}
        </h2>
        <ul className="mt-8 grid gap-4 md:grid-cols-2">
          {projects.map((project) => (
            <li key={project.slug} className="sr-card p-6">
              <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-crimson-2">{project.category}</p>
              <h3 className="mt-2 font-display text-3xl tracking-wide text-bone">
                <a href={`/projects/${project.slug}`} onClick={onLink} className="transition hover:text-crimson-2">
                  {project.title}
                </a>
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-bone/75">{project.summary}</p>
              <a href={`/projects/${project.slug}`} onClick={onLink} className="mt-4 inline-block text-xs font-bold tracking-[0.2em] text-bone">
                PROJECT DETAILS →
              </a>
            </li>
          ))}
        </ul>
      </section>

      <section id="disambiguation" className="mt-20 scroll-mt-28" aria-labelledby="disambiguation-heading">
        <p className="sr-kicker">Identity Clarification</p>
        <h2 id="disambiguation-heading" className="mt-3 font-display text-[clamp(2.2rem,4.6vw,3.6rem)] leading-[0.92] text-bone">
          Disambiguation: Shahan Ali (PROBOY, Burewala, Pakistan)
        </h2>
        <div className="sr-prose mt-6 max-w-4xl">
          <p>
            Because several public figures share the name &ldquo;Shahan Ali,&rdquo; this section clarifies the identity of the author and
            developer of this website:
          </p>
          <ul className="mt-4 space-y-3">
            <li className="flex gap-3">
              <span aria-hidden="true" className="mt-2.5 h-1 w-1 shrink-0 rounded-full bg-crimson-2" />
              <span>
                <strong>This profile:</strong> Shahan Ali (brand <strong>PROBOY</strong>; handles <code>proboy315</code>,{" "}
                <code>shahan315</code>, <code>itx_proboy</code>), a Full-Stack Developer and Frontend Engineer studying ICS at Govt
                Graduate College Burewala in <strong>Burewala, Punjab, Pakistan</strong>.
              </span>
            </li>
            <li className="flex gap-3">
              <span aria-hidden="true" className="mt-2.5 h-1 w-1 shrink-0 rounded-full bg-crimson-2" />
              <span>
                <strong>How to verify this profile:</strong> the GitHub account{" "}
                <a href={info.github} target="_blank" rel="noopener noreferrer">
                  proboy315
                </a>{" "}
                owns the public{" "}
                <a href="https://github.com/proboy315/ProBoy-MD" target="_blank" rel="noopener noreferrer">
                  ProBoy-MD
                </a>{" "}
                repository, and the portfolio, blog and documentation published here all reference the same account.
              </span>
            </li>
            <li className="flex gap-3">
              <span aria-hidden="true" className="mt-2.5 h-1 w-1 shrink-0 rounded-full bg-crimson-2" />
              <span>
                <strong>Scope of this note:</strong> this page describes only the PROBOY developer named above. It makes no statement
                about any other person who shares the name, and it is not an attempt to characterise anyone else.
              </span>
            </li>
          </ul>
        </div>
      </section>

      <section className="mt-20" aria-labelledby="verified-profiles-heading">
        <h2 id="verified-profiles-heading" className="font-display text-[clamp(2.2rem,4.6vw,3.6rem)] leading-[0.92] text-bone">
          Verified Official Profiles &amp; Contact
        </h2>
        <p className="mt-4 max-w-2xl text-sm text-mist">
          Confirm Shahan Ali&apos;s official online presence across GitHub, email, and WhatsApp:
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <a href={info.github} target="_blank" rel="noopener noreferrer" className="sr-btn-ghost">
            <Icon name="github" className="h-4 w-4" /> GitHub (proboy315)
          </a>
          <a href={`mailto:${info.email}`} className="sr-btn-ghost">
            <Icon name="mail" className="h-4 w-4" /> {info.email}
          </a>
          <a href="/contact" onClick={onLink} className="sr-btn">
            Open Contact Form
          </a>
        </div>
        <div className="mt-6 flex flex-wrap gap-2">
          {info.socials
            .filter((social) => social.url)
            .map((social) => (
              <a
                key={social.id}
                href={social.url}
                target={social.url.startsWith("http") ? "_blank" : undefined}
                rel={social.url.startsWith("http") ? "noopener noreferrer" : undefined}
                className="sr-chip transition hover:text-bone"
              >
                {social.label}
              </a>
            ))}
        </div>
      </section>
    </article>
  );
}
