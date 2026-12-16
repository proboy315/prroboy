import { useEffect } from "react";
import Icon from "../components/Icon";
import ServiceProofBlock from "../components/ServiceProofs";
import { serviceEvidence } from "../data/serviceEvidence";
import { sendEvent } from "../lib/collector";
import { getService, info, services } from "../lib/data";
import { usePublicProjects } from "../lib/studioStore";
import { onLink } from "../lib/router";
import { breadcrumbLd, faqLd, personLd, serviceLd, useSeo } from "../lib/seo";
import { Crumbs } from "../components/series/primitives";
import { NotFound } from "./Detail";

const AUDIT_STEPS = [
  ["1. Issue", "Reproduce the bug, 404 resource, bundle bloat, or crawl gap directly."],
  ["2. Evidence", "Capture HTTP status, byte size, build chunk output, or stack trace."],
  ["3. Impact", "Clarify what breaks for users, Core Web Vitals, or search indexing."],
  ["4. Fix", "Apply minimal, clean source changes without breaking unrelated paths."],
  ["5. Retest", "Re-run build, link crawler, and browser checks to verify resolution."],
];

const ENGAGEMENT_STEPS = [
  ["01 · Scope & Requirements", "Define features, database schema, API contracts, and hosting target clearly before writing code."],
  ["02 · Modular Build", "Develop clean, typed TypeScript components or Node.js modules with regular source updates."],
  ["03 · Verification & QA", "Test forms, loading/empty/error states, responsive viewports, metadata, and real HTTP responses."],
  ["04 · Deployment & Handoff", "Deploy to Vercel, Netlify, Render, or Shopify with .env.example and clear documentation."],
];

export const servicesFaq = [
  {
    id: "what-services-does-proboy-offer",
    q: "What services does PROBOY offer?",
    a: "PROBOY offers four core services: React and Node.js full-stack development, Shopify Liquid and e-commerce development, WhatsApp bot development with Node.js and Baileys, and Gemini AI and API automation. Frontend and UI engineering is also available as a supporting service for React interfaces, accessibility and performance.",
  },
  {
    id: "how-do-i-choose-a-service",
    q: "How do I choose the right service?",
    a: "Start with the result you need. Choose full-stack for an app with APIs and a database, frontend for interface work on an existing product, Shopify for a storefront theme, WhatsApp bots for chat automation, or AI automation for Gemini and workflow integrations. A short scope check can confirm the fit.",
  },
  {
    id: "how-do-i-request-a-quote",
    q: "How can I request a quote for a project?",
    a: "Send the goal, expected deliverables, timeline and any existing site or repository through the contact form, email or WhatsApp. Shahan Ali reviews that scope first, then replies with the recommended service and next steps.",
  },
];

const sideHeading = "text-[11px] font-bold uppercase tracking-[0.28em] text-smoke";
const sectionTitle = "mt-3 font-display text-[clamp(2.4rem,5vw,4rem)] leading-[0.9] text-bone";
const faqAnchor = (q: string) => `faq-${q.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;

export function ServicesHub() {
  const trail: [string, string][] = [
    ["Home", "/"],
    ["Services", "/services"],
  ];

  const primaryServices = services.filter((s) => s.tier !== "secondary");
  const secondaryService = services.find((s) => s.tier === "secondary");

  useSeo({
    title: `Development Services | Shahan Ali (PROBOY)`,
    description: `React and Node.js full-stack development, frontend engineering, Shopify Liquid, Baileys bots and Gemini automation services by Shahan Ali.`,
    path: "/services",
    jsonLd: [breadcrumbLd(trail), personLd(), faqLd(servicesFaq, "/services"), ...services.map(serviceLd)],
  });

  return (
    <article className="sr-page gutter mx-auto max-w-[1440px]">
      <Crumbs items={trail} />

      <header className="sr-reveal max-w-4xl">
        <p className="sr-kicker">Services &amp; Capabilities</p>
        <h1 className="sr-page-title mt-4 text-bone">FULL-STACK, FRONTEND, SHOPIFY, BOTS &amp; AI</h1>
        <p className="mt-5 max-w-3xl text-lg leading-relaxed text-bone/80">
          {info.name} ({info.brand}) works from Burewala, Punjab, Pakistan across four primary commercial services — React &amp;
          Node.js Full-Stack Development, Shopify Liquid, WhatsApp Bots, and Gemini AI Automation — backed by dedicated Frontend UI
          Engineering.
        </p>
      </header>

      <section aria-label="Primary commercial services" className="mt-12 grid gap-6 md:grid-cols-2">
        {primaryServices.map((svc) => (
          <article key={svc.slug} className="sr-card flex flex-col justify-between p-6 sm:p-8">
            <div>
              <div className="flex items-center gap-3">
                <span className="grid h-11 w-11 place-items-center rounded-lg bg-white/[0.06] text-crimson-2">
                  <Icon name={svc.icon} className="h-5 w-5" />
                </span>
                <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-smoke">{svc.technologies.slice(0, 3).join(" · ")}</span>
              </div>
              <h2 className="mt-5 font-display text-3xl leading-[0.92] tracking-wide text-bone sm:text-4xl">
                <a href={`/services/${svc.slug}`} onClick={onLink} className="transition hover:text-crimson-2">
                  {svc.title}
                </a>
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-bone/75">{svc.tagline}</p>
              <ul className="mt-5 space-y-2">
                {svc.deliverables.slice(0, 3).map((item) => (
                  <li key={item} className="flex gap-3 text-sm leading-relaxed text-bone/80">
                    <span aria-hidden="true" className="mt-2 h-1 w-1 shrink-0 rounded-full bg-crimson-2" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-6 flex flex-wrap gap-3">
              <a href={`/services/${svc.slug}`} onClick={onLink} className="sr-btn">
                Deliverables &amp; Proof
              </a>
              <a href={`/contact?service=${svc.slug}`} onClick={onLink} className="sr-btn-ghost">
                Request quote
              </a>
            </div>
          </article>
        ))}
      </section>

      {secondaryService && (
        <section aria-label="Secondary positioning service" className="sr-card mt-6 grid gap-6 p-6 sm:p-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:items-center">
          <div>
            <p className="sr-kicker">Secondary Positioning · Dedicated UI Offer</p>
            <h2 className="mt-3 font-display text-3xl leading-[0.92] tracking-wide text-bone sm:text-4xl">{secondaryService.title}</h2>
            <p className="mt-3 text-sm leading-relaxed text-bone/75">{secondaryService.summary}</p>
          </div>
          <div className="flex flex-wrap gap-3 lg:justify-end">
            <a href={`/services/${secondaryService.slug}`} onClick={onLink} className="sr-btn">
              Inspect Frontend Proof
            </a>
            <a href="/demos/pulse-dashboard" onClick={onLink} className="sr-btn-ghost">
              Pulse Demo
            </a>
          </div>
        </section>
      )}

      <section className="mt-20" aria-labelledby="audit-process-heading">
        <p className="sr-kicker">Technical Auditing &amp; Maintenance</p>
        <h2 id="audit-process-heading" className={sectionTitle}>
          Diagnostic workflow: Issue → Evidence → Impact → Fix → Retest
        </h2>
        <p className="mt-4 max-w-3xl text-[15px] leading-relaxed text-bone/75">
          Every website audit, bug diagnosis, or performance cleanup follows a verifiable five-stage loop rather than guesswork. See
          how this exact process was executed on{" "}
          <a href="/blog/proboy-technical-seo-performance-audit" onClick={onLink} className="text-crimson-2 underline underline-offset-4">
            this portfolio&apos;s SEO &amp; performance audit
          </a>
          .
        </p>
        <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {AUDIT_STEPS.map(([stepTitle, stepDesc]) => (
            <li key={stepTitle} className="sr-card p-5">
              <h3 className="font-display text-2xl tracking-wide text-bone">{stepTitle}</h3>
              <p className="mt-2 text-sm leading-relaxed text-bone/75">{stepDesc}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-20" aria-labelledby="engagement-heading">
        <p className="sr-kicker">Engagement Workflow</p>
        <h2 id="engagement-heading" className={sectionTitle}>
          How a project moves from brief to deployment
        </h2>
        <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {ENGAGEMENT_STEPS.map(([stepTitle, stepDesc]) => (
            <li key={stepTitle} className="sr-card p-5">
              <h3 className="font-display text-2xl tracking-wide text-bone">{stepTitle}</h3>
              <p className="mt-2 text-sm leading-relaxed text-bone/75">{stepDesc}</p>
            </li>
          ))}
        </ol>
        <div className="mt-8 flex flex-wrap gap-3">
          <a href="/contact" onClick={onLink} className="sr-btn">
            Discuss your project
          </a>
          <a href="/projects" onClick={onLink} className="sr-btn-ghost">
            Inspect real projects
          </a>
          <a href="/press" onClick={onLink} className="sr-btn-ghost">
            Press kit &amp; verified facts
          </a>
        </div>

      </section>

      <section id="service-faq" className="mt-20 scroll-mt-28" aria-labelledby="service-faq-heading">
        <p className="sr-kicker">Direct answers</p>
        <h2 id="service-faq-heading" className={sectionTitle}>Service questions</h2>
        <div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {servicesFaq.map((item) => (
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

export function ServiceDetailPage({ slug }: { slug: string }) {
  const projects = usePublicProjects();
  const svc = getService(slug);
  const trail: [string, string][] = [
    ["Home", "/"],
    ["Services", "/services"],
    [svc?.shortTitle || "Service", `/services/${slug}`],
  ];
  const related = svc ? projects.filter((p) => svc.relatedProjectSlugs.includes(p.slug)) : [];
  const evidence = svc ? serviceEvidence[svc.slug] : undefined;

  useEffect(() => {
    if (svc) void sendEvent("service_view", `/services/${svc.slug}`);
  }, [svc?.slug]);

  useSeo({
    title: svc ? `${svc.title} | Shahan Ali (PROBOY)` : `Service not found — ${info.brand}`,
    description: svc?.summary || "The requested service page could not be found.",
    path: `/services/${slug}`,
    noindex: !svc,
    jsonLd: svc ? [breadcrumbLd(trail), serviceLd(svc), ...(svc.faqs?.length ? [faqLd(svc.faqs, `/services/${svc.slug}`)] : [])] : [],
  });

  if (!svc) return <NotFound />;

  return (
    <article className="sr-page gutter mx-auto max-w-[1440px]">
      <Crumbs items={trail} />

      <header className="max-w-4xl">
        <p className="sr-kicker">{svc.shortTitle}</p>
        <h1 className="sr-page-title mt-4 text-bone">{svc.title}</h1>
        <p className="mt-5 max-w-3xl text-lg leading-relaxed text-bone/80">{svc.tagline}</p>
        <p className="mt-3 max-w-3xl text-[15px] leading-relaxed text-mist">{svc.summary}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <a href={`/contact?service=${svc.slug}`} onClick={onLink} className="sr-btn">
            Request a quote
          </a>
          <a href="/services" onClick={onLink} className="sr-btn-ghost">
            All services
          </a>
        </div>
      </header>

      <div className="mt-12 grid gap-10 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div>
          {evidence && (
            <section aria-labelledby="service-evidence-title" className="sr-card mb-10 p-6">
              <h2 id="service-evidence-title" className={sideHeading}>
                See the work
              </h2>
              <a
                href={evidence.href}
                onClick={evidence.href.startsWith("http") ? undefined : onLink}
                target={evidence.href.startsWith("http") ? "_blank" : undefined}
                rel={evidence.href.startsWith("http") ? "noopener noreferrer" : undefined}
                className="mt-3 block font-display text-3xl tracking-wide text-bone transition hover:text-crimson-2"
              >
                {evidence.title}
              </a>
              <p className="mt-2 text-sm leading-relaxed text-bone/75">{evidence.note}</p>
            </section>
          )}

          <section className="sr-prose" aria-labelledby="approach-title">
            <h2 id="approach-title">Problem Solved &amp; Technical Approach</h2>
            {svc.overview.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </section>

          <section className="mt-10" aria-labelledby="included-title">
            <h2 id="included-title" className="font-display text-[clamp(2rem,4vw,3rem)] leading-[0.95] text-bone">
              What is Included
            </h2>
            <ul className="mt-5 space-y-2.5">
              {svc.deliverables.map((item) => (
                <li key={item} className="flex gap-3 text-sm leading-relaxed text-bone/80">
                  <span aria-hidden="true" className="mt-2 h-1 w-1 shrink-0 rounded-full bg-crimson-2" />
                  {item}
                </li>
              ))}
            </ul>
          </section>

          {svc.outOfScope && svc.outOfScope.length > 0 && (
            <section className="mt-10" aria-labelledby="scope-title">
              <h2 id="scope-title" className="font-display text-[clamp(2rem,4vw,3rem)] leading-[0.95] text-bone">
                Outside Service Scope
              </h2>
              <ul className="mt-5 space-y-2.5">
                {svc.outOfScope.map((item) => (
                  <li key={item} className="flex gap-3 text-sm leading-relaxed text-bone/80">
                    <span aria-hidden="true" className="mt-2 h-1 w-1 shrink-0 rounded-full bg-smoke" />
                    {item}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <div className="mt-10">
            <ServiceProofBlock slug={svc.slug} />
          </div>

          {related.length > 0 && (
            <section className="mt-10" aria-labelledby="related-title">
              <h2 id="related-title" className="font-display text-[clamp(2rem,4vw,3rem)] leading-[0.95] text-bone">
                Related Project Proof
              </h2>
              <ul className="mt-5 grid gap-4 sm:grid-cols-2">
                {related.map((p) => (
                  <li key={p.slug} className="sr-card p-5">
                    <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-crimson-2">{p.category}</p>
                    <h3 className="mt-2 font-display text-2xl tracking-wide text-bone">
                      <a href={`/projects/${p.slug}`} onClick={onLink} className="transition hover:text-crimson-2">
                        {p.title}
                      </a>
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-bone/75">{p.summary}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {svc.faqs && svc.faqs.length > 0 && (
            <section className="mt-10" aria-labelledby="faq-title">
              <h2 id="faq-title" className="font-display text-[clamp(2rem,4vw,3rem)] leading-[0.95] text-bone">
                Common Questions
              </h2>
              <div className="mt-5 divide-y divide-white/10 border-y border-white/10">
                {svc.faqs.map((faq) => (
                  <details key={faq.q} className="group py-4">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4">
                      <h3 id={faqAnchor(faq.q)} className="scroll-mt-28 text-base font-semibold text-bone">{faq.q}</h3>
                      <span aria-hidden="true" className="text-lg text-bone transition group-open:rotate-45 group-open:text-crimson-2">
                        +
                      </span>
                    </summary>
                    <p className="mt-3 text-sm leading-relaxed text-bone/75">{faq.a}</p>
                  </details>
                ))}
              </div>
            </section>
          )}
        </div>

        <aside className="space-y-6">
          <div className="sr-card p-6">
            <h2 className={sideHeading}>Core Technologies</h2>
            <ul className="mt-4 flex flex-wrap gap-1.5">
              {svc.technologies.map((tech) => (
                <li key={tech} className="sr-chip">
                  {tech}
                </li>
              ))}
            </ul>
          </div>
          <div className="sr-card p-6">
            <h2 className={sideHeading}>Who Should Hire Me</h2>
            <p className="mt-3 text-sm leading-relaxed text-bone/75">{svc.idealFor}</p>
          </div>
          <div className="sr-card p-6">
            <h2 className={sideHeading}>Related Links</h2>
            <div className="mt-4 flex flex-col gap-2.5">
              <a href="/services" onClick={onLink} className="sr-btn-ghost justify-start">
                ← All services
              </a>
              <a href="/projects" onClick={onLink} className="sr-btn-ghost justify-start">
                Real projects
              </a>
              <a href={`/contact?service=${svc.slug}`} onClick={onLink} className="sr-btn">
                Request a quote
              </a>
            </div>
          </div>
        </aside>
      </div>
    </article>
  );
}
