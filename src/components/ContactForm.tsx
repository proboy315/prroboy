import { useEffect, useRef, useState, type FormEvent } from "react";
import { info, services } from "../lib/data";
import { useContent } from "../lib/studioStore";
import { sendEvent } from "../lib/collector";
import { track } from "../lib/measure";
import Icon from "./Icon";

type FormValues = {
  name: string;
  email: string;
  number: string;
  subject: string;
  message: string;
  honeypot: string;
};

type FormErrors = Partial<Record<keyof FormValues, string>>;

const INITIAL: FormValues = {
  name: "",
  email: "",
  number: "",
  subject: "",
  message: "",
  honeypot: "",
};

const emailRegex = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/;
const phoneRegex = /^[+]?[\d ()-]{7,30}$/;

export default function ContactForm({ compact = false }: { compact?: boolean }) {
  const content = useContent();
  const [values, setValues] = useState<FormValues>(INITIAL);
  const [errors, setErrors] = useState<FormErrors>({});
  const [status, setStatus] = useState<"idle" | "submitting" | "success" | "error">("idle");
  const [feedback, setFeedback] = useState("");
  const [ready, setReady] = useState(false);
  const inFlight = useRef(false);

  useEffect(() => {
    setReady(true);
    const params = new URLSearchParams(window.location.search);
    const serviceSlug = params.get("service");
    if (serviceSlug) {
      const matched = services.find((s) => s.slug === serviceSlug);
      if (matched) {
        setValues((prev) => (prev.subject ? prev : { ...prev, subject: `Inquiry: ${matched.title}` }));
      }
    }
  }, []);

  const validate = (v: FormValues): FormErrors => {
    const next: FormErrors = {};
    if (v.name.trim().length < 2) next.name = "Please enter your name (at least 2 characters).";
    if (!emailRegex.test(v.email.trim())) next.email = "Please enter a valid email address.";

    const digitsOnly = v.number.replace(/\D/g, "");
    if (!v.number.trim()) next.number = "Please enter your phone or WhatsApp number.";
    else if (!phoneRegex.test(v.number.trim()) || digitsOnly.length < 7) {
      next.number = "Please enter a valid phone or WhatsApp number.";
    }

    if (v.subject.trim().length < 3) next.subject = "Please enter a brief subject (at least 3 characters).";
    if (v.message.trim().length < 15) {
      next.message = "Please describe your project or inquiry in at least 15 characters.";
    }
    return next;
  };

  const setField = (key: keyof FormValues, value: string) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) {
      setErrors((prev) => {
        const copy = { ...prev };
        delete copy[key];
        return copy;
      });
    }
    if (status !== "idle" && status !== "submitting") {
      setStatus("idle");
      setFeedback("");
    }
  };

  const formattedBody = [
    `Hello ${content.name},`,
    ``,
    `Name: ${values.name.trim() || "-"}`,
    `Email: ${values.email.trim() || "-"}`,
    `Phone / WhatsApp: ${values.number.trim() || "-"}`,
    `Subject: ${values.subject.trim() || "Project Inquiry"}`,
    ``,
    `Project Details:`,
    values.message.trim(),
  ].join("\n");

  const whatsappHref = `${info.whatsapp}?text=${encodeURIComponent(formattedBody)}`;
  const mailtoHref = `mailto:${content.email}?subject=${encodeURIComponent(
    `[PROBOY Inquiry] ${values.subject.trim() || "Project Inquiry"}`
  )}&body=${encodeURIComponent(formattedBody)}`;

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!ready || inFlight.current) return;

    // Bots fill the hidden honeypot field; silently ignore those submissions.
    if (values.honeypot.trim().length > 0) return;

    const validationErrors = validate(values);
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      const form = e.currentTarget;
      setStatus("error");
      setFeedback("Please review the highlighted fields before sending your message.");
      requestAnimationFrame(() => form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }

    inFlight.current = true;
    setStatus("submitting");
    setFeedback("");

    const endpoint = info.contactForm?.endpoint || "https://proboy-contact.vercel.app/";
    const payload = {
      from: "SHAHAN",
      name: values.name.trim(),
      email: values.email.trim(),
      number: values.number.trim(),
      subject: values.subject.trim(),
      message: values.message.trim(),
    };
    const firstName = values.name.trim().split(/\s+/)[0] || "there";

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        credentials: "omit",
        referrerPolicy: "no-referrer",
        signal: AbortSignal.timeout(12_000),
      });

      let data: { success?: boolean; error?: string; message?: string } | null = null;
      try {
        data = await response.json();
      } catch {
        data = null;
      }

      if (!response.ok || data?.success !== true) {
        setStatus("error");
        setFeedback(
          "Your message could not be sent. Your draft is still here — try again, or use email or WhatsApp instead."
        );
        return;
      }

      void sendEvent("contact_submit");
      track("contact_submit", { form: "contact" });
      setStatus("success");
      setFeedback(`Thanks, ${firstName}. Your message has been sent.`);
      setValues(INITIAL);
      setErrors({});
    } catch {
      setStatus("error");
      setFeedback(
        "Your message could not be sent. Your draft is still here — try again, or use email or WhatsApp instead."
      );
    } finally {
      inFlight.current = false;
    }
  };

  const inputBase =
    "w-full mt-1.5 rounded-xl bg-black/50 border px-4 py-3 text-sm text-white placeholder:text-zinc-400 outline-none transition focus:border-red-500";

  return (
    <form onSubmit={handleSubmit} method="post" noValidate aria-label="Contact Shahan Ali">
      <noscript>
        <p>Please use the direct email or WhatsApp links when JavaScript is off.</p>
      </noscript>
      <fieldset disabled={!ready || status === "submitting"} className="min-w-0 space-y-5">
        {/* Honeypot field for automated bots */}
        <div className="sr-only" aria-hidden="true">
          <label htmlFor="cf-website">Website</label>
          <input
            id="cf-website"
            name="website"
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={values.honeypot}
            onChange={(e) => setField("honeypot", e.target.value)}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="cf-name" className="block text-sm font-medium text-zinc-300">
              Full Name <span className="text-red-400" aria-hidden="true">*</span>
            </label>
            <input
              id="cf-name"
              name="name"
              maxLength={80}
              type="text"
              required
              autoComplete="name"
              placeholder="Your full name"
              value={values.name}
              onChange={(e) => setField("name", e.target.value)}
              aria-invalid={Boolean(errors.name)}
              aria-describedby={errors.name ? "cf-name-err" : undefined}
              className={`${inputBase} ${errors.name ? "border-red-500" : "border-white/15"}`}
            />
            {errors.name && (
              <p id="cf-name-err" role="alert" className="mt-1.5 text-xs text-red-400">
                {errors.name}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="cf-email" className="block text-sm font-medium text-zinc-300">
              Email Address <span className="text-red-400" aria-hidden="true">*</span>
            </label>
            <input
              id="cf-email"
              name="email"
              maxLength={120}
              type="email"
              required
              autoComplete="email"
              placeholder="you@example.com"
              value={values.email}
              onChange={(e) => setField("email", e.target.value)}
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? "cf-email-err" : undefined}
              className={`${inputBase} ${errors.email ? "border-red-500" : "border-white/15"}`}
            />
            {errors.email && (
              <p id="cf-email-err" role="alert" className="mt-1.5 text-xs text-red-400">
                {errors.email}
              </p>
            )}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="cf-number" className="block text-sm font-medium text-zinc-300">
              Phone / WhatsApp <span className="text-red-400" aria-hidden="true">*</span>
            </label>
            <input
              id="cf-number"
              name="number"
              maxLength={30}
              type="tel"
              required
              autoComplete="tel"
              placeholder="+92 300 1234567"
              value={values.number}
              onChange={(e) => setField("number", e.target.value)}
              aria-invalid={Boolean(errors.number)}
              aria-describedby={errors.number ? "cf-number-err" : undefined}
              className={`${inputBase} ${errors.number ? "border-red-500" : "border-white/15"}`}
            />
            {errors.number && (
              <p id="cf-number-err" role="alert" className="mt-1.5 text-xs text-red-400">
                {errors.number}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="cf-subject" className="block text-sm font-medium text-zinc-300">
              Subject <span className="text-red-400" aria-hidden="true">*</span>
            </label>
            <input
              id="cf-subject"
              name="subject"
              maxLength={150}
              type="text"
              required
              placeholder="Full-Stack app, Frontend UI, WhatsApp bot, Shopify, or Gemini AI"
              value={values.subject}
              onChange={(e) => setField("subject", e.target.value)}
              aria-invalid={Boolean(errors.subject)}
              aria-describedby={errors.subject ? "cf-subject-err" : undefined}
              className={`${inputBase} ${errors.subject ? "border-red-500" : "border-white/15"}`}
            />
            {errors.subject && (
              <p id="cf-subject-err" role="alert" className="mt-1.5 text-xs text-red-400">
                {errors.subject}
              </p>
            )}
          </div>
        </div>

        <div>
          <label htmlFor="cf-message" className="block text-sm font-medium text-zinc-300">
            Project Details / Message <span className="text-red-400" aria-hidden="true">*</span>
          </label>
          <textarea
            id="cf-message"
            name="message"
            maxLength={3000}
            required
            rows={compact ? 4 : 5}
            placeholder="Describe what you want to build, your target timeline, and any links or technical requirements..."
            value={values.message}
            onChange={(e) => setField("message", e.target.value)}
            aria-invalid={Boolean(errors.message)}
            aria-describedby={errors.message ? "cf-message-err" : undefined}
            className={`${inputBase} ${errors.message ? "border-red-500" : "border-white/15"}`}
          />
          {errors.message && (
            <p id="cf-message-err" role="alert" className="mt-1.5 text-xs text-red-400">
              {errors.message}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="submit"
            disabled={!ready || status === "submitting"}
            className="inline-flex items-center gap-2.5 rounded-full bg-red-600 px-7 py-3.5 text-sm font-semibold text-white transition hover:bg-red-500 disabled:opacity-60"
          >
            <Icon name="send" className="h-4 w-4" />
            {status === "submitting" ? "Sending…" : "Send message"}
          </button>
          {status === "submitting" && (
            <span className="text-xs text-zinc-400" role="status">
              Sending your message…
            </span>
          )}
        </div>

        {status === "success" && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-4 text-sm text-emerald-200"
          >
            <p className="font-semibold text-emerald-300">Message sent</p>
            <p className="mt-1">{feedback}</p>
          </div>
        )}

        {status === "error" && feedback && (
          <div
            role="alert"
            aria-live="assertive"
            className="rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-200"
          >
            <p className="font-semibold text-red-300">Message not sent</p>
            <p className="mt-1">{feedback}</p>
            <p className="mt-2 text-xs text-zinc-300">
              Direct alternatives:{" "}
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="text-red-300 underline hover:text-white"
              >
                WhatsApp
              </a>{" "}
              or{" "}
              <a href={mailtoHref} className="text-red-300 underline hover:text-white">
                {content.email}
              </a>
              .
            </p>
          </div>
        )}
      </fieldset>
    </form>
  );
}
