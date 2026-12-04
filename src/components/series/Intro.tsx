import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { markIntroSeen } from "../../lib/intro";

const NAME = "PROBOY";
const HOLD_MS = 2050;
const EXIT_MS = 700;

/**
 * A short, premium identity curtain. It never gates the content permanently:
 * the page is already rendered underneath, Escape and the Skip button close it,
 * reduced-motion users never see the timed version, and it plays once per session.
 */
export default function Intro({ onDone }: { onDone: () => void }) {
  const [leaving, setLeaving] = useState(false);
  const finished = useRef(false);
  const done = useRef(onDone);
  done.current = onDone;
  const skipRef = useRef<HTMLButtonElement>(null);

  const close = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    setLeaving(true);
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    window.setTimeout(() => done.current(), reduce ? 80 : EXIT_MS);
  }, []);

  useLayoutEffect(() => {
    document.body.dataset.intro = "open";
    return () => {
      delete document.body.dataset.intro;
    };
  }, []);

  useEffect(() => {
    markIntroSeen();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(close, reduce ? 1400 : HOLD_MS);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
      if (event.key === "Tab") {
        // The skip control is the only focusable item in this short curtain.
        event.preventDefault();
        skipRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    skipRef.current?.focus({ preventScroll: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [close]);

  const year = new Date().getFullYear();

  return (
    <div className={`pb-intro${leaving ? " pb-intro-leaving" : ""}`} role="dialog" aria-modal="true" aria-labelledby="pb-intro-title">
      <div className="pb-intro-veil" aria-hidden="true" />
      <div className="pb-intro-scan" aria-hidden="true" />

      <div className="pb-intro-corner pb-intro-corner-tl" aria-hidden="true" />
      <div className="pb-intro-corner pb-intro-corner-tr" aria-hidden="true" />
      <div className="pb-intro-corner pb-intro-corner-bl" aria-hidden="true" />
      <div className="pb-intro-corner pb-intro-corner-br" aria-hidden="true" />

      <div className="pb-intro-stage">
        <div className="pb-intro-crest" aria-hidden="true">
          <svg viewBox="0 0 112 112" focusable="false">
            <circle className="pb-crest-track" cx="56" cy="56" r="52" />
            <circle className="pb-crest-arc" cx="56" cy="56" r="52" />
          </svg>
          <span>PB</span>
        </div>

        <p className="pb-intro-eyebrow">
          <span aria-hidden="true" /> Developer portfolio <em>·</em> {year}
        </p>

        <p id="pb-intro-title" className="pb-intro-word" aria-label={NAME}>
          {NAME.split("").map((letter, index) => (
            <span key={`${letter}-${index}`} style={{ "--i": index } as React.CSSProperties} aria-hidden="true">
              {letter}
            </span>
          ))}
        </p>

        <div className="pb-intro-rule" aria-hidden="true">
          <i />
          <b />
          <i />
        </div>

        <p className="pb-intro-role">
          Shahan Ali <span aria-hidden="true">/</span> Full-Stack &amp; Frontend Developer
        </p>
        <p className="pb-intro-place">Burewala, Punjab, Pakistan</p>

        <div className="pb-intro-chips" aria-hidden="true">
          <span>React</span>
          <span>Node.js</span>
          <span>Shopify</span>
          <span>Gemini AI</span>
        </div>

        <div className="pb-intro-progress" aria-hidden="true"><i /></div>
        <p className="pb-intro-note">Portfolio · Selected work · Engineering notes</p>
      </div>

      <button ref={skipRef} type="button" className="pb-intro-skip" onClick={close}>
        Skip intro <span aria-hidden="true">Esc</span>
      </button>

      <p className="pb-intro-signature" aria-hidden="true">SHAHAN ALI · PROBOY</p>
    </div>
  );
}

/** Page-wide pointer light. Position is supplied by initEffects(); CSS hides it for touch/reduced motion. */
export function CursorGlow() {
  return <div className="pb-cursor-glow" aria-hidden="true" />;
}
