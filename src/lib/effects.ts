// Lightweight interaction effects (no libraries): pointer tilt + specular highlight for cards.
// One delegated listener, rAF-throttled, only transform/opacity are animated (GPU friendly),
// disabled for touch devices, reduced-motion users, and when the admin turns motion off.
let started = false;

export function initEffects() {
  if (started || typeof window === "undefined") return;
  started = true;
  const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  const root = document.documentElement;
  const SELECTOR = "[data-tilt], .card3d, .lg-card, .glass, .hover-lit, .quick-tile, .screenshot-card";
  const TILT_SELECTOR = "[data-tilt], .card3d, .lg-card";
  let active: HTMLElement | null = null;
  let raf = 0;
  let last: PointerEvent | null = null;

  const reset = (el: HTMLElement | null) => {
    if (!el) return;
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
    el.classList.remove("is-tilting");
  };

  const frame = () => {
    raf = 0;
    const e = last;
    if (!e) return;
    // Page-wide pointer light (CSS decides whether it is visible for this device).
    root.style.setProperty("--pb-cursor-x", `${e.clientX}px`);
    root.style.setProperty("--pb-cursor-y", `${e.clientY}px`);
    const el = (e.target as Element | null)?.closest?.(SELECTOR) as HTMLElement | null;
    if (el !== active) { reset(active); active = el; }
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    const xPct = `${(px * 100).toFixed(1)}%`;
    const yPct = `${(py * 100).toFixed(1)}%`;
    el.style.setProperty("--mx", xPct);
    el.style.setProperty("--my", yPct);
    el.style.setProperty("--lg-x", xPct);
    el.style.setProperty("--lg-y", yPct);
    if (el.matches(TILT_SELECTOR)) {
      const max = parseFloat(getComputedStyle(root).getPropertyValue("--pb-tilt")) || 0;
      el.classList.add("is-tilting");
      el.style.setProperty("--ry", `${((px - 0.5) * 2 * max).toFixed(2)}deg`);
      el.style.setProperty("--rx", `${((0.5 - py) * 2 * max).toFixed(2)}deg`);
    }
  };

  document.addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerType !== "mouse" || !fine.matches || reduce.matches || root.dataset.motion === "off") return;
      if (document.body.dataset.studioMotion === "off") return;
      root.style.setProperty("--pb-cursor-o", "1");
      last = e;
      if (!raf) raf = requestAnimationFrame(frame);
    },
    { passive: true }
  );
  document.addEventListener("pointerleave", () => { root.style.setProperty("--pb-cursor-o", "0"); reset(active); active = null; }, { passive: true });
  window.addEventListener("blur", () => { root.style.setProperty("--pb-cursor-o", "0"); reset(active); active = null; });

  // Scroll-velocity motion: faster scrolling makes section reveals and stagger finishes faster.
  // Slow reading pace keeps the full cinematic timing. Only CSS duration variables are written.
  let lastY = window.scrollY;
  let lastT = performance.now();
  let idle = 0;
  const setVelocityMotion = (velocity: number) => {
    const t = Math.max(0, Math.min(1, velocity / 4.2));
    root.style.setProperty("--pb-reveal-dur", `${Math.round(1020 - t * 690)}ms`);
    root.style.setProperty("--pb-stagger-step", `${Math.round(55 - t * 41)}ms`);
  };
  const onScrollVelocity = () => {
    if (reduce.matches || root.dataset.motion === "off" || document.body.dataset.studioMotion === "off") return;
    const now = performance.now();
    const dy = Math.abs(window.scrollY - lastY);
    const dt = Math.max(16, now - lastT);
    const velocity = (dy / dt) * 16; // px per frame at 60 fps
    lastY = window.scrollY;
    lastT = now;
    setVelocityMotion(velocity);
    window.clearTimeout(idle);
    idle = window.setTimeout(() => setVelocityMotion(0), 170);
  };
  window.addEventListener("scroll", onScrollVelocity, { passive: true });
}

/** Replays a short fade/rise when the SPA route changes (opacity + transform only, no layout shift). */
export function playPageTransition() {
  const main = document.getElementById("main");
  if (!main || document.documentElement.dataset.motion === "off" || document.body.dataset.studioMotion === "off") return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  main.classList.remove("pb-enter");
  void main.offsetWidth; // restart the animation
  main.classList.add("pb-enter");
}
