import { info } from "../../lib/data";
import { onLink } from "../../lib/router";

const PORTRAIT = "/images/shahan-ali-portrait";
const SIZES = "(max-width: 1023px) 100vw, 60vw";

/** Billboard hero: portrait on the right, title treatment and actions on the left. */
export function HeroBillboard({ onPlay }: { onPlay: () => void }) {
  const year = new Date().getFullYear();
  return (
    <section id="home" className="relative min-h-[100svh] overflow-hidden">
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

      <div className="absolute inset-x-0 top-0 h-[66svh] lg:inset-y-0 lg:left-auto lg:right-0 lg:h-auto lg:w-[60vw]">
        <picture>
          <source type="image/avif" srcSet={`${PORTRAIT}-480.avif 480w, ${PORTRAIT}-800.avif 800w, ${PORTRAIT}-1200.avif 1200w`} sizes={SIZES} />
          <source type="image/webp" srcSet={`${PORTRAIT}-480.webp 480w, ${PORTRAIT}-800.webp 800w, ${PORTRAIT}-1200.webp 1200w`} sizes={SIZES} />
          <img
            src={`${PORTRAIT}-800.jpg`}
            srcSet={`${PORTRAIT}-480.jpg 480w, ${PORTRAIT}-800.jpg 800w, ${PORTRAIT}-1200.jpg 1200w`}
            sizes={SIZES}
            alt={info.portrait.alt}
            width={info.portrait.width}
            height={info.portrait.height}
            fetchPriority="high"
            decoding="async"
            className="h-full w-full object-cover object-[50%_16%]"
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
          <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.42em] text-crimson-2">A PROBOY ORIGINAL</p>
          <h1 className="font-display text-[clamp(4.2rem,13vw,11.5rem)] leading-[0.82] tracking-[0.02em] text-bone">
            <span className="shimmer-text">{info.name.toUpperCase()}</span>
          </h1>
          <p className="mt-1 text-sm font-bold tracking-[0.62em] text-crimson-2 sm:text-base">THE SERIES</p>

          <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2 text-[13px] font-medium text-mist">
            <span>{info.role}</span>
            <span aria-hidden="true" className="h-1 w-1 rounded-full bg-smoke" />
            <span>{info.location}</span>
            <span aria-hidden="true" className="h-1 w-1 rounded-full bg-smoke" />
            <span className="rounded border border-white/25 px-1.5 py-px text-[10px] font-bold tracking-wider text-bone">{year}</span>
          </div>
          <p className="mt-4 text-[10px] font-semibold uppercase tracking-[0.2em] text-bone/90 sm:text-xs sm:tracking-[0.34em]">
            {info.availability}
          </p>
          <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-bone/80 sm:text-base">{info.heroDescription}</p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onPlay}
              className="flex min-h-12 items-center gap-3 rounded-md bg-bone px-6 py-3 text-[15px] font-bold text-ink transition hover:bg-white sm:px-8"
            >
              <span aria-hidden="true" className="text-lg">
                ▶
              </span>
              Play Intro
            </button>
            <a
              href="/about"
              onClick={onLink}
              className="sr-glass flex min-h-12 items-center gap-3 rounded-md px-6 py-3 text-[15px] font-semibold text-bone transition hover:bg-white/15 sm:px-8"
            >
              More Info
            </a>
            <a
              href="/contact"
              onClick={onLink}
              aria-label={`Contact ${info.name}`}
              className="flex h-12 w-12 items-center justify-center rounded-full border border-white/30 text-xl leading-none text-bone transition hover:border-bone hover:bg-white/10"
            >
              +
            </a>
          </div>

          <dl className="mt-8 flex flex-wrap gap-x-8 gap-y-3">
            {info.stats.map((stat) => (
              <div key={stat.label}>
                <dd className="font-display text-3xl leading-none text-bone">{stat.value}</dd>
                <dt className="mt-1 text-[10px] font-semibold uppercase tracking-[0.22em] text-smoke">{stat.label}</dt>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}
