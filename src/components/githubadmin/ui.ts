// Shared visual tokens for the GitHub-direct admin. Only Tailwind utility strings live here, so
// there is no extra stylesheet for the admin route to download on public pages.

export const inputClass =
  "w-full rounded-xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-sm text-white placeholder:text-white/25 outline-none transition focus:border-red-400/70 focus:ring-2 focus:ring-red-500/15 disabled:cursor-not-allowed disabled:opacity-60";

export const textareaClass = `${inputClass} min-h-[120px] resize-y`;

export const labelClass = "block text-[11px] font-semibold uppercase tracking-[0.16em] text-white/45";

export const cardClass =
  "rounded-2xl border border-white/[0.08] bg-[#0b0f16]/90 shadow-[0_30px_80px_-50px_rgba(0,0,0,0.9)]";

const buttonBase =
  "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-400 disabled:cursor-not-allowed disabled:opacity-45";

export const btnPrimary = `${buttonBase} bg-[#e11d2e] text-white hover:bg-[#f12b3c]`;

export const btnGhost = `${buttonBase} border border-white/10 bg-white/[0.03] text-white/80 hover:border-white/25 hover:text-white`;

export const btnDanger = `${buttonBase} border border-red-500/25 bg-red-500/10 text-red-300 hover:bg-red-500/20 hover:text-red-200`;

export const btnSubtle = `${buttonBase} px-3 py-2 text-xs text-white/55 hover:bg-white/[0.06] hover:text-white`;

export const iconButton =
  "inline-flex h-8 w-8 flex-none items-center justify-center rounded-lg border border-white/10 text-white/55 transition hover:border-white/25 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-400 disabled:cursor-not-allowed disabled:opacity-40";

export const chipClass =
  "inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] text-white/60";

export const modalBackdrop = "fixed inset-0 z-[90] grid place-items-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm";

export const modalClass = `${cardClass} my-8 w-full max-w-lg bg-[#0b0f16] p-5 sm:p-6`;

export function shortSha(value: string): string {
  return value ? value.slice(0, 7) : "—";
}

export function formatBytes(value?: number | null): string {
  const bytes = Number(value);
  if (!Number.isFinite(bytes) || bytes <= 0) return bytes === 0 ? "0 B" : "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatWhen(value: number | string | null | undefined): string {
  if (!value) return "—";
  const date = typeof value === "number" ? new Date(value) : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}
