import { useEffect, useState } from "react";
import "../styles/motion-extras.css";

type Props = {
  /** Roles to cycle through (typewriter). */
  roles: string[];
  /** The first role. Rendered as plain text on the server so the HTML and SEO are unchanged. */
  initial: string;
  className?: string;
};

/**
 * Typewriter role line. The server HTML contains the full `initial` text. Screen readers
 * always hear `initial` (the typed text is aria-hidden). Under prefers-reduced-motion the
 * text stays static.
 */
export default function TypeRole({ roles, initial, className }: Props) {
  const [text, setText] = useState(initial);

  useEffect(() => {
    const list = roles.filter(Boolean);
    if (list.length < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let i = Math.max(0, list.indexOf(initial));
    let pos = list[i].length;
    let phase: "hold" | "delete" | "type" = "hold";
    let timer = 0;

    const tick = () => {
      if (phase === "hold") {
        phase = "delete";
        timer = window.setTimeout(tick, 2200);
        return;
      }
      if (phase === "delete") {
        if (pos > 0) {
          pos -= 1;
          setText(list[i].slice(0, pos));
          timer = window.setTimeout(tick, 38);
        } else {
          i = (i + 1) % list.length;
          phase = "type";
          timer = window.setTimeout(tick, 280);
        }
        return;
      }
      const next = list[i];
      if (pos < next.length) {
        pos += 1;
        setText(next.slice(0, pos));
        timer = window.setTimeout(tick, 72);
      } else {
        phase = "hold";
        timer = window.setTimeout(tick, 60);
      }
    };

    timer = window.setTimeout(tick, 1400);
    return () => window.clearTimeout(timer);
  }, [roles, initial]);

  return (
    <p className={className}>
      <span className="sr-only">{initial}</span>
      <span aria-hidden="true">{text}</span>
      <span className="tw-caret" aria-hidden="true" />
    </p>
  );
}
