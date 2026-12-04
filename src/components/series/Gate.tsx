import { useCallback, useEffect, useState } from "react";
import { info } from "../../lib/data";
import { closeGate, setProfile, viewerProfiles, type ProfileId } from "./profile";
import { ProfileAvatar } from "./Shell";

function Crest() {
  return (
    <svg viewBox="0 0 40 32" className="h-16 w-auto" aria-hidden="true">
      <path d="M10 2h26l-4 8H14zM6 12h22l-3 7H12l-5 11H0z" fill="#e5132b" />
    </svg>
  );
}

/** Optional opening card retained for compatibility. The blocking gate is disabled in profile.ts. */
export function ProfileGate() {
  const [stage, setStage] = useState<"opening" | "profiles">("opening");
  const [leaving, setLeaving] = useState(false);

  const leave = useCallback((id?: ProfileId) => {
    if (id) setProfile(id);
    setLeaving(true);
    window.setTimeout(closeGate, 850);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => setStage("profiles"), 2400);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") leave();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [leave]);

  return (
    <div className={`sr-gate ${leaving ? "sr-gate-out" : ""}`} role="dialog" aria-modal="true" aria-label="Portfolio introduction">
      <div className="sr-letterbox top-0" />
      <div className="sr-letterbox bottom-0" />
      {stage === "opening" ? (
        <div className="sr-crest absolute inset-0 flex flex-col items-center justify-center gap-5 px-6 text-center">
          <Crest />
          <p className="text-xs font-semibold tracking-[0.5em] text-mist">PROBOY · DEVELOPER PORTFOLIO</p>
          <p className="font-display text-[clamp(3rem,10vw,7rem)] leading-[0.85] text-bone">{info.name.toUpperCase()}</p>
          <p className="text-[11px] font-bold tracking-[0.62em] text-crimson-2">FULL-STACK DEVELOPER</p>
        </div>
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
          <p className="text-[11px] font-bold uppercase tracking-[0.5em] text-crimson-2">PROBOY · DEVELOPER PORTFOLIO</p>
          <h2 className="mt-4 font-display text-[clamp(2.6rem,7vw,5.5rem)] leading-none text-bone">Who&apos;s watching?</h2>
          <div className="mt-10 grid grid-cols-2 gap-5 sm:grid-cols-4 sm:gap-7">
            {viewerProfiles.map((profile, i) => (
              <button
                key={profile.id}
                type="button"
                onClick={() => leave(profile.id)}
                style={{ animationDelay: `${i * 90}ms` }}
                className="sr-tile group flex flex-col items-center gap-3"
              >
                <span className="rounded-md transition duration-300 group-hover:scale-105 group-hover:ring-2 group-hover:ring-bone">
                  <ProfileAvatar id={profile.id} />
                </span>
                <span className="text-sm font-medium text-mist transition group-hover:text-bone">{profile.name}</span>
                <span className="max-w-[9rem] text-[11px] leading-snug text-smoke">{profile.blurb}</span>
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => leave()}
            className="mt-12 rounded-full border border-white/15 px-6 py-2 text-xs font-semibold tracking-[0.24em] text-mist transition hover:border-bone hover:text-bone"
          >
            SKIP INTRO
          </button>
        </div>
      )}
    </div>
  );
}
