import { useRef, type ReactNode } from "react";
import type { Project } from "../../lib/data";
import { onLink } from "../../lib/router";
import { Img } from "../Layout";

export type Palette = { from: string; via: string; to: string; accent: string };

export const PALETTES: Palette[] = [
  { from: "#24060b", via: "#6e0d1d", to: "#09070a", accent: "#ff3d5a" },
  { from: "#1c1003", via: "#6b3c06", to: "#0a0806", accent: "#ffb547" },
  { from: "#04121f", via: "#0f4c6e", to: "#05080d", accent: "#4cc9ff" },
  { from: "#120822", via: "#3d1a6e", to: "#07060c", accent: "#b98bff" },
  { from: "#03150f", via: "#0d5a40", to: "#050a08", accent: "#46e3a8" },
];

export function SectionHead({
  kicker,
  title,
  synopsis,
  action,
  editId,
  motion = "reveal",
}: {
  kicker: string;
  title: string;
  synopsis?: string;
  action?: ReactNode;
  editId?: string;
  motion?: "reveal" | "slide" | "zoom";
}) {
  const motionClass = motion === "slide" ? "sr-slide-in" : motion === "zoom" ? "sr-zoom-in" : "sr-reveal";
  return (
    <div className={`gutter ${motionClass} mb-8 flex flex-wrap items-end justify-between gap-6`}>
      <div>
        <p className="sr-kicker mb-3" data-edit={editId ? `${editId}-kicker` : undefined}>{kicker}</p>
        <h2 className="font-display text-[clamp(3.2rem,8vw,7rem)] leading-[0.85] text-bone" data-edit={editId ? `${editId}-title` : undefined}>{title}</h2>
        {synopsis && <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-mist" data-edit={editId ? `${editId}-synopsis` : undefined}>{synopsis}</p>}
      </div>
      {action}
    </div>
  );
}

/** Horizontal, snapping rail with previous/next controls. */
export function Rail({ children, label, className = "" }: { children: ReactNode; label: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const scroll = (dir: 1 | -1) => {
    const el = ref.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: "smooth" });
  };
  return (
    <div className="group/rail relative">
      <div
        ref={ref}
        role="region"
        aria-label={label}
        tabIndex={0}
        className={`rail sr-stagger gutter flex snap-x snap-mandatory gap-4 overflow-x-auto py-6 scroll-pl-[var(--gutter)] scroll-pr-[var(--gutter)] ${className}`}
      >
        {children}
      </div>
      <button
        type="button"
        onClick={() => scroll(-1)}
        aria-label={`${label}: scroll left`}
        className="absolute left-3 top-1/2 z-10 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/25 bg-black/60 text-lg text-bone backdrop-blur transition hover:border-bone md:flex"
      >
        <span aria-hidden="true">‹</span>
      </button>
      <button
        type="button"
        onClick={() => scroll(1)}
        aria-label={`${label}: scroll right`}
        className="absolute right-3 top-1/2 z-10 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/25 bg-black/60 text-lg text-bone backdrop-blur transition hover:border-bone md:flex"
      >
        <span aria-hidden="true">›</span>
      </button>
    </div>
  );
}

/** Episode-style card: a gradient still with a big index number, then the write-up. */
export function EpisodeCard({
  index,
  code,
  title,
  category,
  summary,
  tags,
  href,
  accent,
  ink,
}: {
  index: number;
  code: string;
  title: string;
  category: string;
  summary: string;
  tags: string[];
  href: string;
  accent?: string;
  ink?: string;
}) {
  return (
    <a href={href} onClick={onLink} className="group w-[80vw] shrink-0 snap-start sm:w-[52vw] md:w-[38vw] lg:w-[30vw] xl:w-[26vw]">
      <div className="flex h-full flex-col overflow-hidden rounded-xl bg-ink-2 ring-1 ring-white/10 transition duration-500 group-hover:ring-crimson-2/60">
        <div
          className="relative aspect-video overflow-hidden"
          style={{ background: `radial-gradient(120% 120% at 18% 0%, ${accent || "#6e0d1d"}, ${ink || "#09070a"} 72%)` }}
        >
          <div className="sr-scan absolute inset-0 opacity-20" />
          <span aria-hidden="true" className="absolute -bottom-6 right-2 font-display text-[7.5rem] leading-none text-white/[0.09]">
            {String(index).padStart(2, "0")}
          </span>
          <div className="absolute left-4 top-4 flex items-center gap-2">
            <span className="rounded bg-black/50 px-2 py-0.5 text-[10px] font-bold tracking-[0.2em] text-bone backdrop-blur">{code}</span>
            <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-bone/80">{category}</span>
          </div>
          <p className="absolute bottom-4 left-4 right-4 font-display text-3xl leading-none tracking-wide text-bone sm:text-4xl">{title}</p>
        </div>
        <div className="flex flex-1 flex-col p-4">
          <p className="text-sm leading-relaxed text-bone/80">{summary}</p>
          <div className="mt-auto flex flex-wrap gap-1.5 pt-4">
            {tags.map((tag) => (
              <span key={tag} className="sr-chip">
                {tag}
              </span>
            ))}
          </div>
        </div>
      </div>
    </a>
  );
}

/** Featured project card with a clean, screenshot-first presentation. */
export function ProjectCard({ project, onDetails }: { project: Project; onDetails?: (project: Project) => void }) {
  return (
    <article className="group w-[86vw] shrink-0 snap-start sm:w-[70vw] lg:w-[52vw] xl:w-[46vw]">
      <div className="hover-lit flex h-full flex-col rounded-xl bg-ink-2 ring-1 ring-white/10 transition duration-500 group-hover:ring-white/25">
        <div className="p-3 pb-0 sm:p-4 sm:pb-0">
          <div className="screenshot-card">
            <div className="screenshot-chrome" aria-hidden="true">
              <i /><i /><i />
              <span>/projects/{project.slug}</span>
            </div>
            <Img
              src={project.image}
              alt={`${project.title} interface screenshot`}
              width={1000}
              height={563}
              sizes="(max-width: 639px) 86vw, (max-width: 1023px) 70vw, (min-width: 1280px) 46vw, 52vw"
              loading="lazy"
            />
          </div>
        </div>
        <div className="flex flex-1 flex-col p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-crimson-2">{project.category}</p>
            <div className="flex items-center gap-2">
              {project.featured && <span className="rounded border border-crimson-2/40 bg-crimson/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.18em] text-crimson-2">Featured</span>}
              {project.year && <span className="text-[10px] text-smoke">{project.year}</span>}
            </div>
          </div>
          <h3 className="mt-2 font-display text-[clamp(2rem,4vw,3.4rem)] leading-[0.92] tracking-wide text-bone">{project.title}</h3>
          <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-bone/70">{project.summary}</p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {project.technologies.slice(0, 4).map((tech) => (
              <span key={tech} className="sr-chip">{tech}</span>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3 pt-1">
            <a href={`/projects/${project.slug}`} onClick={onLink} className="flex min-h-11 items-center gap-2 rounded-md bg-bone px-5 text-sm font-bold text-ink transition hover:bg-white">
              View project <span aria-hidden="true">→</span>
            </a>
            {onDetails && (
              <button type="button" onClick={() => onDetails(project)} className="flex min-h-11 items-center gap-2 rounded-md border border-white/20 px-4 text-sm font-semibold text-bone transition hover:border-bone">
                Quick details
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

/** Breadcrumb trail for inner pages. */
export function Crumbs({ items }: { items: [string, string][] }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-6 text-xs text-smoke">
      <ol className="flex flex-wrap items-center gap-2">
        {items.map(([label, path], i) => (
          <li key={path} className="flex items-center gap-2">
            {i > 0 && <span aria-hidden="true">/</span>}
            {i < items.length - 1 ? (
              <a href={path} onClick={onLink} className="transition hover:text-bone">
                {label}
              </a>
            ) : (
              <span aria-current="page" className="text-mist">
                {label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
