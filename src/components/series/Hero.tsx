import { useContent } from "../../lib/studioStore";
import { onLink } from "../../lib/router";
import TypeRole from "../TypeRole";

const PORTRAIT = "/images/shahan-ali-portrait";
const SIZES = "(max-width: 1023px) 100vw, 60vw";

/** Billboard hero: portrait on the right, title treatment and actions on the left. */
export function HeroBillboard({ onPlay }: { onPlay: () => void }) {
  const c = useContent();
  const year = new Date().getFullYear();
  return (
    <section id="hero" data-edit-section="hero" className="relative min-h-[100svh] overflow-hidden">
      <div
        aria-hidden="true"
        className="absolute right-[-10%] top-[-10%] h-[90vh] w-[80vw] rounded-full bg-[radial-gradient(closest-side,rgba(229,19,43,0.38),rgba(229,19,43,0.08)_55%,transparent)] blur-2xl lg:right-[-4%] lg:w-[60vw]"
      />
      <div
        aria-hidden="true"
        className="absolute bottom-[-20%] left-[-10%] h-[70vh] w-[60vw] rounded-full bg-[radial-gradient(closest-side,rgba(90,20,120,0.25),transparent)] blur-2xl"
      />
      <div aria-hidden="true" className="light-streak left-[40%] top-[22%] w-[50vw]" />
      <div aria-hidden="true" className="light-streak left-[30%] top-[64%] w-[40vw]" />
      <div aria-hidden="true" className="light-streak left-[55%] top-[44%] w-[30vw]" />

      <div className="pb-hero-visual absolute inset-x-0 top-0 h-[66svh] lg:inset-y-0 lg:left-auto lg:right-0 lg:h-auto lg:w-[60vw]">
        <picture>
          <source type="image/avif" srcSet={`${PORTRAIT}-480.avif 480w, ${PORTRAIT}-800.avif 800w, ${PORTRAIT}-1200.avif 1200w`} sizes={SIZES} />
          <source type="image/webp" srcSet={`${PORTRAIT}-480.webp 480w, ${PORTRAIT}-800.webp 800w, ${PORTRAIT}-1200.webp 1200w`} sizes={SIZES} />
          <img
            src={`${PORTRAIT}-800.jpg`}
            srcSet={`${PORTRAIT}-480.jpg 480w, ${PORTRAIT}-800.jpg 800w, ${PORTRAIT}-1200.jpg 1200w`}
            sizes={SIZES}
            alt={c.name + " (" + c.brand + "), " + c.role + " from " + c.location}
            width={1696}
            height={2528}
            fetchPriority="high"
            decoding="async"
            className="h-full w-full object-cover object-[50%_22%] sm:object-[50%_18%]"
          />
        </picture>
        <div aria-hidden="true" className="absolute inset-0 hidden bg-[linear-gradient(90deg,var(--color-ink)_0%,rgba(7,7,10,0.78)_28%,transparent_62%)] lg:block" />
        <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-ink via-ink/50 to-transparent lg:via-transparent" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_50%_at_78%_30%,rgba(255,61,90,0.16),transparent_70%)] mix-blend-screen"
        />
      </div>

      <div className="gutter relative z-[4] mx-auto flex min-h-[100svh] max-w-[1440px] flex-col justify-end pb-16 pt-[58svh] lg:max-w-none lg:justify-center lg:pb-0 lg:pt-24">
        <div className="lg:max-w-[54vw]">
          <div className="sr-hero-enter">
            <p data-edit="hero-kicker" className="mb-3 text-[11px] font-bold uppercase tracking-[0.42em] text-crimson-2">
              {c.name} · {c.brand}
            </p>
            <h1 className="font-display text-[clamp(4.2rem,13vw,11.5rem)] leading-[0.82] tracking-[0.02em] text-bone">
              <span data-edit="hero-name" className="shimmer-text">{c.name.toUpperCase()}</span>
            </h1>
            <TypeRole
              roles={["Full-Stack Developer", "Frontend Engineer", "WhatsApp Bot Developer", "Shopify Developer"]}
              initial={c.role}
              className="mt-2 min-h-[1.4em] text-sm font-bold uppercase tracking-[0.3em] text-crimson-2 sm:text-base"
            />

            <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2 text-[13px] font-medium text-mist">
              <span data-edit="hero-location">{c.location}</span>
              <span aria-hidden="true" className="h-1 w-1 rounded-full bg-smoke" />
              <span className="rounded border border-white/25 px-1.5 py-px text-[10px] font-bold tracking-wider text-bone">{year}</span>
              <span aria-hidden="true" className="h-1 w-1 rounded-full bg-smoke" />
              <span className="text-bone/80">Open to freelance &amp; collaborations</span>
            </div>
            <p data-edit="hero-availability" className="mt-4 text-[10px] font-semibold uppercase tracking-[0.2em] text-bone/90 sm:text-xs sm:tracking-[0.28em]">
              {c.availability}
            </p>
            <p data-edit="hero-description" className="mt-4 max-w-xl text-[15px] leading-relaxed text-bone/80 sm:text-base">
              {c.heroDescription}
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onPlay}
                className="hover-lit flex min-h-12 items-center gap-3 rounded-md bg-bone px-6 py-3 text-[15px] font-bold text-ink transition hover:bg-white sm:px-8"
              >
                <span aria-hidden="true" className="text-sm">▶</span>
                Professional intro
              </button>
              <a href="/about" onClick={onLink} className="hover-lit sr-glass flex min-h-12 items-center gap-3 rounded-md px-6 py-3 text-[15px] font-semibold text-bone transition hover:bg-white/15 sm:px-8">
                More about me
              </a>
              <a
                href="/contact"
                onClick={onLink}
                aria-label={`Contact ${c.name}`}
                className="hover-lit flex h-12 w-12 items-center justify-center rounded-full border border-white/30 text-xl leading-none text-bone transition hover:border-bone hover:bg-white/10"
              >
                +
              </a>
            </div>
          </div>

          <dl className="mt-8 flex flex-wrap gap-x-8 gap-y-3">
            {[
              { label: "Public projects", value: "4" },
              { label: "Bot commands", value: "224" },
              { label: "Core services", value: "4" },
              { label: "Interactive demos", value: "24" },
            ].map((stat) => (
              <div key={stat.label}>
                <dd className="font-display text-3xl leading-none text-bone">{stat.value}</dd>
                <dt className="mt-1 text-[10px] font-semibold uppercase tracking-[0.22em] text-smoke">{stat.label}</dt>
              </div>
            ))}
          </dl>
        </div>
      </div>
      <a href="#explore" className="pb-scroll-cue" aria-label="Scroll to explore the work">
        <span>Scroll to explore</span>
        <i aria-hidden="true" />
      </a>
    </section>
  );
}
