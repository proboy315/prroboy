import { info } from "../../lib/data";
import { onLink } from "../../lib/router";
import { useContent } from "../../lib/studioStore";
import TypeRole from "../TypeRole";

const PORTRAIT = "/images/shahan-ali-portrait";
const SIZES = "(max-width: 979px) 92vw, (max-width: 1399px) 44vw, 560px";
const ROLES = ["Full-Stack Developer", "Frontend Engineer", "WhatsApp Bot Developer", "Shopify Developer"];
const MARQUEE = [
  "Full-stack engineering",
  "React & Node.js",
  "WhatsApp bots",
  "Shopify Liquid",
  "Gemini AI",
  "Technical SEO",
  "UI engineering",
];

/** Decorative capability ticker. The same text lives in the sections below for crawlers and assistive tech. */
function Marquee() {
  return (
    <div className="pf-marquee" aria-hidden="true">
      <div className="pf-marquee-track">
        {[0, 1].map((copy) => (
          <div key={copy} className="pf-marquee-group">
            {MARQUEE.map((item) => (
              <span key={item} className="pf-marquee-item">
                {item}
                <i className="pf-marquee-star">✦</i>
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Editorial cover: oversized name, arched portrait, one clear next step. */
export function HomeHero({ onPlay }: { onPlay: () => void }) {
  const c = useContent();
  const year = new Date().getFullYear();
  const parts = c.name.trim().split(/\s+/);
  const first = parts[0] || c.name;
  const last = parts.slice(1).join(" ");

  return (
    <section id="hero" data-edit-section="hero" className="pf-hero" aria-labelledby="hero-name">
      <div className="pf-wrap pf-hero-grid">
        <div className="pf-hero-copy">
          <p className="pf-hero-avail hero-availability pf-rise">
            <span className="pf-avail-dot" aria-hidden="true" />
            <span data-edit="hero-availability">{c.availability}</span>
          </p>

          <p className="pf-hero-kicker pf-rise">
            <span data-edit="hero-kicker">{c.name} · {c.brand}</span>
            <span className="pf-hero-kicker-sep" aria-hidden="true">/</span>
            <span>Portfolio {year}</span>
          </p>

          <h1 id="hero-name" className="pf-hero-name pf-rise">
            <span className="pf-hero-first" data-edit="hero-name">{first}</span>
            {last ? <span className="pf-hero-last pf-serif">{last}</span> : null}
            <span className="sr-only"> ({c.brand}) — Full-Stack Developer &amp; Frontend Engineer</span>
          </h1>

          <div className="pf-hero-role pf-rise">
            <TypeRole roles={ROLES} initial={c.role} className="pf-hero-role-text" />
          </div>

          <p className="pf-hero-lead pf-rise" data-edit="hero-description">{c.heroDescription}</p>

          <div className="pf-hero-cta pf-rise">
            <a href="/#projects" onClick={onLink} className="pf-btn pf-btn-primary">
              View my work <span aria-hidden="true" className="pf-btn-arrow">↘</span>
            </a>
            <a href="/#contact" onClick={onLink} className="pf-btn pf-btn-ghost">
              Let&apos;s work together
            </a>
            <button type="button" onClick={onPlay} className="pf-hero-play">
              <span aria-hidden="true" className="pf-play-mark">▶</span>
              60-second intro
            </button>
          </div>

          <dl className="pf-hero-stats pf-rise">
            {info.stats.map((stat) => (
              <div key={stat.label} className="pf-stat">
                <dt>{stat.label}</dt>
                <dd>{stat.value}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="pf-hero-visual pf-rise">
          <figure className="pf-portrait">
            <picture data-portrait-picture>
              <source
                type="image/avif"
                srcSet={`${PORTRAIT}-480.avif 480w, ${PORTRAIT}-800.avif 800w, ${PORTRAIT}-1200.avif 1200w`}
                sizes={SIZES}
              />
              <source
                type="image/webp"
                srcSet={`${PORTRAIT}-480.webp 480w, ${PORTRAIT}-800.webp 800w, ${PORTRAIT}-1200.webp 1200w`}
                sizes={SIZES}
              />
              <img
                src={`${PORTRAIT}-800.jpg`}
                srcSet={`${PORTRAIT}-480.jpg 480w, ${PORTRAIT}-800.jpg 800w`}
                sizes={SIZES}
                alt={`${c.name} (${c.brand}) — ${c.role} from ${c.location}`}
                width={1696}
                height={2528}
                fetchPriority="high"
                decoding="async"
              />
            </picture>
            <figcaption className="pf-portrait-cap">
              <span>{c.brand}</span>
              <span>Portfolio {year}</span>
            </figcaption>
          </figure>
        </div>
      </div>

      <Marquee />
    </section>
  );
}
