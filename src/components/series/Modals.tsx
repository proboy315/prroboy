import { useEffect, useRef, useState } from "react";
import Icon from "../Icon";
import { info, services, type Project } from "../../lib/data";
import { usePublicProjects } from "../../lib/studioStore";
import { onLink } from "../../lib/router";

/** Shared overlay behaviour: page scroll lock, Escape to close, click outside handled by the caller. */
function useOverlay(onClose: () => void) {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close.current();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, []);
}

type Slide = { kicker: string; title: string; lines: string[]; chips?: string[] };

const SLIDE_MS = 3600;

function buildSlides(projects: Project[]): Slide[] {
  return [
    {
      kicker: "Profile",
      title: `${info.name} (${info.brand})`,
      lines: [info.role, info.location, info.availability],
      chips: [...info.titles],
    },
    {
      kicker: "Services",
      title: "What I build",
      lines: services.map((service) => `${service.shortTitle} — ${service.tagline}`),
      chips: services.map((service) => service.technologies[0]).filter(Boolean),
    },
    {
      kicker: "Selected work",
      title: `${projects.length} public projects`,
      lines: projects.map((project) => `${project.title} — ${project.category}`),
    },
    {
      kicker: "Stack",
      title: "The technologies behind the work",
      lines: info.skillGroups.map((group) => group.title),
      chips: info.skills.map((skill) => skill.label),
    },
    {
      kicker: "Credential",
      title: info.certificate.title,
      lines: [info.certificate.subtitle, `${info.certificate.date} · ${info.certificate.organizers}`],
    },
    {
      kicker: "Available now",
      title: "Let's build something reliable",
      lines: [info.email, info.phone],
    },
  ];
}

/** "Play Intro": a short, self-advancing recap built only from the site's own data. */
export function IntroModal({ onClose }: { onClose: () => void }) {
  const publicProjects = usePublicProjects();
  const slides = buildSlides(publicProjects);
  const [index, setIndex] = useState(0);
  const bar = useRef<HTMLSpanElement>(null);
  useOverlay(onClose);

  useEffect(() => {
    const timer = window.setTimeout(() => setIndex((i) => (i + 1) % slides.length), SLIDE_MS);
    return () => window.clearTimeout(timer);
  }, [index, slides.length]);

  useEffect(() => {
    bar.current?.animate([{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], { duration: SLIDE_MS, fill: "forwards", easing: "linear" });
  }, [index]);

  const slide = slides[index];
  const last = index === slides.length - 1;

  return (
    <div className="sr-overlay" role="dialog" aria-modal="true" aria-label="Introduction" onClick={onClose}>
      <div className="sr-dialog relative overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(70%_60%_at_20%_0%,rgba(229,19,43,0.28),transparent_70%)]" />
        <div className="relative flex min-h-[70svh] flex-col justify-between p-6 sm:p-10">
          <div className="flex items-center gap-2">
            {slides.map((item, i) => (
              <button
                key={item.kicker}
                type="button"
                aria-label={`Slide ${i + 1}: ${item.kicker}`}
                onClick={() => setIndex(i)}
                className="h-1 flex-1 overflow-hidden rounded bg-white/15"
              >
                <span
                  ref={i === index ? bar : undefined}
                  className={`block h-full origin-left bg-crimson ${i < index ? "scale-x-100" : i === index ? "" : "scale-x-0"}`}
                />
              </button>
            ))}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close intro"
              className="ml-3 grid h-9 w-9 place-items-center rounded-full border border-white/25 text-lg text-bone transition hover:border-bone"
            >
              ×
            </button>
          </div>

          <div key={slide.kicker} className="sr-tile my-8">
            <p className="sr-kicker">{slide.kicker}</p>
            <h2 className="mt-4 font-display text-[clamp(2.8rem,8vw,6.5rem)] leading-[0.86] text-bone">{slide.title}</h2>
            <ul className="mt-6 space-y-2 text-base leading-relaxed text-bone/80 sm:text-lg">
              {slide.lines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            {slide.chips && (
              <div className="mt-6 flex flex-wrap gap-2">
                {slide.chips.map((chip) => (
                  <span key={chip} className="sr-chip">
                    {chip}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setIndex((i) => (i - 1 + slides.length) % slides.length)}
                aria-label="Previous slide"
                className="grid h-11 w-11 place-items-center rounded-full border border-white/25 text-lg text-bone transition hover:border-bone"
              >
                ‹
              </button>
              <button
                type="button"
                onClick={() => setIndex((i) => (i + 1) % slides.length)}
                aria-label="Next slide"
                className="grid h-11 w-11 place-items-center rounded-full border border-white/25 text-lg text-bone transition hover:border-bone"
              >
                ›
              </button>
            </div>
            {last ? (
              <a href="/contact" onClick={onLink} className="sr-btn">
                Start a project
              </a>
            ) : (
              <button type="button" onClick={onClose} className="sr-btn-ghost">
                Skip
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Project details without leaving the page. */
export function ProjectModal({ project, onClose }: { project: Project; onClose: () => void }) {
  useOverlay(onClose);
  return (
    <div className="sr-overlay" role="dialog" aria-modal="true" aria-label={project.title} onClick={onClose}>
      <div className="sr-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="relative aspect-[16/9] overflow-hidden sm:aspect-[21/9]">
          <img
            src={project.image}
            alt={`${project.title} project preview`}
            width={1000}
            height={563}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover"
          />
          <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-ink-2 via-ink-2/55 to-transparent" />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close project details"
            className="absolute right-4 top-4 grid h-10 w-10 place-items-center rounded-full border border-white/30 bg-black/40 text-lg text-bone backdrop-blur transition hover:border-bone"
          >
            ×
          </button>
          <div className="absolute bottom-5 left-6 right-6">
            <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-mist">
              {project.category}
              {project.year ? ` · ${project.year}` : ""}
            </p>
            <h2 className="mt-2 font-display text-[clamp(2.6rem,6vw,5rem)] leading-[0.88] text-bone">{project.title}</h2>
          </div>
        </div>

        <div className="grid gap-8 p-6 sm:p-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div className="sr-prose">
            <p className="text-lg text-bone/90">{project.summary}</p>
            {project.description.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
            {project.features.length > 0 && (
              <>
                <h3 className="mt-6">Key capabilities</h3>
                <ul className="mt-3 space-y-2">
                  {project.features.map((feature) => (
                    <li key={feature} className="flex gap-3 text-sm leading-relaxed text-bone/80">
                      <span aria-hidden="true" className="mt-2 h-1 w-1 shrink-0 rounded-full bg-crimson-2" />
                      {feature}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>

          <aside className="space-y-6">
            <div>
              <h3 className="text-[11px] font-bold uppercase tracking-[0.28em] text-smoke">Technologies</h3>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {project.technologies.map((tech) => (
                  <span key={tech} className="sr-chip">
                    {tech}
                  </span>
                ))}
              </div>
            </div>
            <div className="flex flex-col gap-2.5">
              <a href={`/projects/${project.slug}`} onClick={onLink} className="sr-btn">
                Open project page
              </a>
              {project.repo && (
                <a href={project.repo} target="_blank" rel="noopener noreferrer" className="sr-btn-ghost">
                  <Icon name="github" className="h-4 w-4" /> Source on GitHub
                </a>
              )}
              {project.docs && (
                <a href={project.docs} onClick={onLink} className="sr-btn-ghost">
                  Documentation
                </a>
              )}
              {project.demo && project.slug !== "proboy-sim-database" && (
                <a
                  href={project.demo}
                  target={project.demo.startsWith("http") ? "_blank" : undefined}
                  rel={project.demo.startsWith("http") ? "noopener noreferrer" : undefined}
                  className="sr-btn-ghost"
                >
                  Open live tool <Icon name="external" className="h-4 w-4" />
                </a>
              )}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
