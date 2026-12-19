import { useState, type FormEvent } from "react";
import Icon from "../Icon";
import { info } from "../../lib/data";
import {
  PROJECTS_PATH,
  adminErrorText,
  commitChanges,
  readTextFile,
  type CommitOp,
  type GitHubSnapshot,
  type StoredConnection,
} from "../../lib/githubAdmin";
import { btnGhost, btnPrimary, cardClass, inputClass, labelClass, textareaClass } from "./ui";

type Props = {
  token: string;
  connection: StoredConnection;
  snapshot: GitHubSnapshot;
  refresh: () => Promise<GitHubSnapshot>;
};

type FormState = {
  title: string;
  slug: string;
  category: string;
  year: string;
  summary: string;
  description: string;
  technologies: string;
  features: string;
  repo: string;
  demo: string;
  docs: string;
  featured: boolean;
  imageMode: "url" | "upload";
  imageUrl: string;
  imageFile: File | null;
};

type Created = {
  title: string;
  slug: string;
  commitUrl: string;
  refreshFailed: boolean;
};

const IMAGE_TYPES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/avif": "avif",
};

const makeInitial = (): FormState => ({
  title: "",
  slug: "",
  category: "Full-Stack Development",
  year: String(new Date().getFullYear()),
  summary: "",
  description: "",
  technologies: "",
  features: "",
  repo: "",
  demo: "",
  docs: "",
  featured: false,
  imageMode: "url",
  imageUrl: "",
  imageFile: null,
});

const slugify = (value: string) =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const linesOf = (value: string) =>
  value
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);

const readAsBase64 = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const comma = result.indexOf(",");
      if (comma < 0) reject(new Error("The image could not be read."));
      else resolve(result.slice(comma + 1));
    };
    reader.onerror = () => reject(new Error("The image could not be read."));
    reader.readAsDataURL(file);
  });

function validateLink(value: string, label: string): void {
  if (!value) return;
  if (!/^(https:\/\/|\/)/.test(value)) {
    throw new Error(`${label} must start with https:// or be a site-relative path starting with /.`);
  }
}

export default function ProjectComposer({ token, connection, snapshot, refresh }: Props) {
  const [form, setForm] = useState<FormState>(makeInitial);
  const [slugTouched, setSlugTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState<Created | null>(null);

  const setField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (error) setError("");
  };

  const onTitleChange = (value: string) => {
    setForm((prev) => ({ ...prev, title: value, slug: slugTouched ? prev.slug : slugify(value) }));
    if (error) setError("");
  };

  const onSlugChange = (value: string) => {
    setSlugTouched(true);
    setField("slug", value.toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-{2,}/g, "-"));
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setCreated(null);

    try {
      const existingText = await readTextFile(token, connection, snapshot, PROJECTS_PATH);
      let parsed: unknown;
      try {
        parsed = JSON.parse(existingText);
      } catch {
        throw new Error(`${PROJECTS_PATH} is not valid JSON. Repair it in Repository files before adding a project.`);
      }
      if (!Array.isArray(parsed)) throw new Error(`${PROJECTS_PATH} must contain a JSON array of projects.`);

      const existing = parsed as Array<Record<string, unknown>>;
      const title = form.title.trim();
      const slug = form.slug.trim().toLowerCase();
      const category = form.category.trim();
      const year = form.year.trim();
      const summary = form.summary.replace(/\s+/g, " ").trim();
      const description = linesOf(form.description);
      const features = linesOf(form.features);
      const technologies = form.technologies
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);

      if (title.length < 2) throw new Error("Enter a project title (at least 2 characters).");
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
        throw new Error("Slug: use lowercase letters, numbers and single dashes only — for example my-project-name.");
      }
      if (slug === "proboy-camlink") throw new Error("The slug proboy-camlink is reserved for an existing archived page. Choose another slug.");
      if (existing.some((project) => project && project.slug === slug)) {
        throw new Error(`A project with the slug "${slug}" already exists. Choose a unique slug or edit the existing entry.`);
      }
      if (!category) throw new Error("Enter a category.");
      if (!/^\d{4}$/.test(year)) throw new Error("Enter a four-digit year, for example 2026.");
      if (summary.length < 20) throw new Error("Write a factual summary of at least 20 characters. It is used for the project card, schema and AI answers.");
      if (description.length === 0 || description.join(" ").length < 20) {
        throw new Error("Add at least one description paragraph (20+ characters). Put one paragraph per line.");
      }
      validateLink(form.repo.trim(), "Repository URL");
      validateLink(form.demo.trim(), "Live demo URL");
      validateLink(form.docs.trim(), "Documentation URL");

      const ops: CommitOp[] = [];
      let image = form.imageUrl.trim();
      let uploadedPath: string | null = null;
      let uploadedBase64: string | null = null;

      if (form.imageMode === "upload") {
        if (!form.imageFile) throw new Error("Choose an image file to upload, or switch the cover mode back to Image URL.");
        const ext = IMAGE_TYPES[form.imageFile.type];
        if (!ext) throw new Error("Use a PNG, JPEG, WebP or AVIF image for the cover.");
        if (form.imageFile.size > 2_000_000) throw new Error("Keep the cover image under 2 MB so the browser upload stays quick.");
        const base = `public/images/projects/${slug}-cover`;
        let candidate = `${base}.${ext}`;
        let counter = 2;
        while (snapshot.entries.some((entry) => entry.path === candidate)) {
          candidate = `${base}-${counter}.${ext}`;
          counter += 1;
        }
        uploadedPath = candidate;
        uploadedBase64 = await readAsBase64(form.imageFile);
        image = `/${candidate.replace(/^public\//, "")}`;
      } else if (image) {
        if (!/^(https:\/\/|\/)/.test(image)) {
          throw new Error("Cover image: use a full https:// URL or a path starting with /, for example /images/cover.jpg.");
        }
      }
      if (!image) image = "/images/og-shahan-ali.jpg";

      const project: Record<string, unknown> = {
        slug,
        title,
        featured: form.featured,
        category,
        summary,
        description,
        features,
        technologies,
        image,
        screenshots: [],
        repo: form.repo.trim(),
        demo: form.demo.trim(),
        docs: form.docs.trim(),
        creator: info.name,
        year,
      };
      const nextProjects = [...existing, project];
      const content = `${JSON.stringify(nextProjects, null, 2)}\n`;

      if (uploadedPath && uploadedBase64) ops.push({ op: "upload", path: uploadedPath, base64: uploadedBase64 });
      ops.push({ op: "write", path: PROJECTS_PATH, content });

      const result = await commitChanges(token, connection, snapshot, `content(projects): add ${title}`, ops);
      let refreshFailed = false;
      try {
        await refresh();
      } catch {
        refreshFailed = true;
      }
      setCreated({ title, slug, commitUrl: result.htmlUrl, refreshFailed });
      setForm(makeInitial());
      setSlugTouched(false);
    } catch (err) {
      setError(adminErrorText(err));
    } finally {
      setBusy(false);
    }
  };

  const inputId = (name: string) => `ga-project-${name}`;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-3xl leading-none tracking-[0.03em] text-white">Add a project</h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-white/45">
            Fill the fields and commit once. The entry is appended to <code className="text-white/65">{PROJECTS_PATH}</code> on{" "}
            <span className="font-medium text-white/70">{connection.branch}</span>; the next build creates its page and every discovery entry from that data.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 font-mono text-[11px] text-white/50">
          <Icon name="branch" className="h-3.5 w-3.5" />
          {snapshot.branch} · {snapshot.headSha.slice(0, 7)}
        </span>
      </div>

      {created && (
        <div
          role="status"
          aria-live="polite"
          className="mt-4 flex items-start justify-between gap-3 rounded-xl border border-emerald-400/20 bg-emerald-400/[0.07] px-4 py-3 text-sm text-emerald-100"
        >
          <div className="flex min-w-0 items-start gap-2.5">
            <Icon name="check" className="mt-0.5 h-4 w-4 flex-none" />
            <div className="min-w-0 space-y-1.5">
              <p className="font-semibold">
                {created.title} was added and pushed.
                {created.refreshFailed
                  ? " The file list could not refresh; use Refresh in Repository files before your next edit."
                  : " The file list now includes the new commit."}
              </p>
              <p className="text-xs leading-relaxed text-emerald-100/75">
                <span className="font-mono">/projects/{created.slug}</span> is generated by the next build. The sitemap, JSON-LD,{" "}
                <span className="font-mono">llms.txt</span>, <span className="font-mono">llms-full.txt</span> and{" "}
                <span className="font-mono">ai.txt</span> are regenerated in that same build. Until the deployment finishes, the live
                URL may still return 404.
              </p>
              <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                <a href={created.commitUrl} target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-4 hover:text-white">
                  View commit on GitHub
                </a>
                <a href={`/projects/${created.slug}`} target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-4 hover:text-white">
                  Open /projects/{created.slug}
                </a>
              </p>
            </div>
          </div>
          <button type="button" className="flex-none text-white/40 transition hover:text-white" onClick={() => setCreated(null)} aria-label="Dismiss message">
            <Icon name="close" className="h-4 w-4" />
          </button>
        </div>
      )}

      {error && (
        <div role="alert" className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-400/25 bg-red-500/[0.08] px-4 py-3 text-sm text-red-100">
          <Icon name="close" className="mt-0.5 h-4 w-4 flex-none" />
          <p className="min-w-0 break-words leading-relaxed">{error}</p>
        </div>
      )}

      <div className="mt-4 grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(260px,330px)]">
        <form className={`${cardClass} min-w-0 p-5 sm:p-6`} onSubmit={submit} noValidate aria-label="Add a project to the portfolio">
          <fieldset disabled={busy} className="min-w-0 space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor={inputId("title")} className={labelClass}>
                  Project title <span className="text-red-300">*</span>
                </label>
                <input
                  id={inputId("title")}
                  className={`${inputClass} mt-1.5`}
                  value={form.title}
                  onChange={(event) => onTitleChange(event.target.value)}
                  placeholder="My project"
                  maxLength={140}
                  autoComplete="off"
                />
              </div>
              <div>
                <label htmlFor={inputId("slug")} className={labelClass}>
                  URL slug <span className="text-red-300">*</span>
                </label>
                <input
                  id={inputId("slug")}
                  className={`${inputClass} mt-1.5 font-mono text-[12.5px]`}
                  value={form.slug}
                  onChange={(event) => onSlugChange(event.target.value)}
                  placeholder="my-project"
                  maxLength={90}
                  autoCapitalize="off"
                  spellCheck={false}
                  autoComplete="off"
                />
                <p className="mt-1.5 break-all text-[11px] text-white/35">
                  Live URL after deploy: <span className="font-mono text-white/55">/projects/{form.slug || "your-slug"}</span>
                </p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-[minmax(0,1.35fr)_minmax(0,0.65fr)]">
              <div>
                <label htmlFor={inputId("category")} className={labelClass}>
                  Category <span className="text-red-300">*</span>
                </label>
                <input
                  id={inputId("category")}
                  className={`${inputClass} mt-1.5`}
                  value={form.category}
                  onChange={(event) => setField("category", event.target.value)}
                  list={inputId("categories")}
                  placeholder="Full-Stack Development"
                  maxLength={80}
                />
                <datalist id={inputId("categories")}>
                  <option value="Full-Stack Development" />
                  <option value="WhatsApp Bot" />
                  <option value="Web Tool" />
                  <option value="Browser Utility" />
                  <option value="Shopify" />
                  <option value="Automation" />
                  <option value="AI Integration" />
                  <option value="Other" />
                </datalist>
              </div>
              <div>
                <label htmlFor={inputId("year")} className={labelClass}>
                  Year <span className="text-red-300">*</span>
                </label>
                <input
                  id={inputId("year")}
                  className={`${inputClass} mt-1.5 font-mono text-[12.5px]`}
                  value={form.year}
                  onChange={(event) => setField("year", event.target.value.replace(/[^\d]/g, "").slice(0, 4))}
                  inputMode="numeric"
                  placeholder="2026"
                  maxLength={4}
                />
              </div>
            </div>

            <div>
              <label htmlFor={inputId("summary")} className={labelClass}>
                Summary <span className="text-red-300">*</span>
              </label>
              <textarea
                id={inputId("summary")}
                className={`${textareaClass} mt-1.5 min-h-[76px]`}
                value={form.summary}
                onChange={(event) => setField("summary", event.target.value)}
                rows={2}
                maxLength={1200}
                placeholder="One or two factual sentences. This appears on the project card, in the sitemap-facing page description and in AI answer files."
              />
              <p className="mt-1.5 text-[11px] text-white/35">Answer-first and factual: what it is, what it does and who built it. {form.summary.length}/1200</p>
            </div>

            <div>
              <label htmlFor={inputId("description")} className={labelClass}>
                Description <span className="text-red-300">*</span>
              </label>
              <textarea
                id={inputId("description")}
                className={`${textareaClass} mt-1.5 min-h-[130px]`}
                value={form.description}
                onChange={(event) => setField("description", event.target.value)}
                rows={5}
                placeholder={"Paragraph one — what the project is and which problem it solves.\nParagraph two — how it works, what is verified and what is not."}
              />
              <p className="mt-1.5 text-[11px] text-white/35">One paragraph per line. Only claim what you can verify.</p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor={inputId("technologies")} className={labelClass}>
                  Technologies
                </label>
                <input
                  id={inputId("technologies")}
                  className={`${inputClass} mt-1.5`}
                  value={form.technologies}
                  onChange={(event) => setField("technologies", event.target.value)}
                  placeholder="React, TypeScript, Node.js"
                  maxLength={400}
                />
                <p className="mt-1.5 text-[11px] text-white/35">Comma separated.</p>
              </div>
              <div>
                <label htmlFor={inputId("repo")} className={labelClass}>
                  Source repository
                </label>
                <input
                  id={inputId("repo")}
                  className={`${inputClass} mt-1.5`}
                  value={form.repo}
                  onChange={(event) => setField("repo", event.target.value)}
                  placeholder="https://github.com/you/repo"
                  inputMode="url"
                  maxLength={500}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor={inputId("demo")} className={labelClass}>
                  Live demo URL
                </label>
                <input
                  id={inputId("demo")}
                  className={`${inputClass} mt-1.5`}
                  value={form.demo}
                  onChange={(event) => setField("demo", event.target.value)}
                  placeholder="https://... or /demo/path"
                  inputMode="url"
                  maxLength={500}
                />
              </div>
              <div>
                <label htmlFor={inputId("docs")} className={labelClass}>
                  Documentation URL
                </label>
                <input
                  id={inputId("docs")}
                  className={`${inputClass} mt-1.5`}
                  value={form.docs}
                  onChange={(event) => setField("docs", event.target.value)}
                  placeholder="Optional"
                  inputMode="url"
                  maxLength={500}
                />
              </div>
            </div>

            <div>
              <label htmlFor={inputId("features")} className={labelClass}>
                Key features
              </label>
              <textarea
                id={inputId("features")}
                className={`${textareaClass} mt-1.5 min-h-[92px]`}
                value={form.features}
                onChange={(event) => setField("features", event.target.value)}
                rows={3}
                placeholder={"Feature one\nFeature two"}
              />
              <p className="mt-1.5 text-[11px] text-white/35">One feature per line. These become the feature list on the project page and in llms-full.txt.</p>
            </div>

            <div>
              <span className={labelClass}>Cover image</span>
              <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Cover image source">
                <button
                  type="button"
                  aria-pressed={form.imageMode === "url"}
                  onClick={() => setField("imageMode", "url")}
                  className={`rounded-full border px-3 py-1.5 text-xs transition ${
                    form.imageMode === "url"
                      ? "border-red-400/60 bg-red-500/15 text-white"
                      : "border-white/10 text-white/50 hover:border-white/25 hover:text-white/80"
                  }`}
                >
                  Image path or URL
                </button>
                <button
                  type="button"
                  aria-pressed={form.imageMode === "upload"}
                  onClick={() => setField("imageMode", "upload")}
                  className={`rounded-full border px-3 py-1.5 text-xs transition ${
                    form.imageMode === "upload"
                      ? "border-red-400/60 bg-red-500/15 text-white"
                      : "border-white/10 text-white/50 hover:border-white/25 hover:text-white/80"
                  }`}
                >
                  Upload image
                </button>
              </div>
              {form.imageMode === "url" ? (
                <div className="mt-3">
                  <label htmlFor={inputId("imageUrl")} className="sr-only">
                    Cover image path or URL
                  </label>
                  <input
                    id={inputId("imageUrl")}
                    className={`${inputClass} font-mono text-[12.5px]`}
                    value={form.imageUrl}
                    onChange={(event) => setField("imageUrl", event.target.value)}
                    placeholder="/images/my-project-cover.jpg or https://..."
                    autoCapitalize="off"
                    spellCheck={false}
                  />
                  <p className="mt-1.5 text-[11px] text-white/35">
                    Leave empty to use the existing site card. An uploaded file is committed to{" "}
                    <span className="font-mono">public/images/projects/</span>. A local path must already exist in the repository.
                  </p>
                </div>
              ) : (
                <div className="mt-3">
                  <label htmlFor={inputId("imageFile")} className="sr-only">
                    Upload a cover image
                  </label>
                  <input
                    id={inputId("imageFile")}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/avif"
                    onChange={(event) => setField("imageFile", event.target.files?.[0] ?? null)}
                    className="block w-full cursor-pointer rounded-xl border border-dashed border-white/15 bg-black/25 px-3.5 py-3 text-xs text-white/55 file:mr-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-white/10 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:border-white/25"
                  />
                  <p className="mt-1.5 text-[11px] text-white/35">
                    PNG, JPEG, WebP or AVIF, up to 2 MB. It is committed to{" "}
                    <span className="font-mono">public/images/projects/{form.slug || "your-slug"}-cover.ext</span> in the same push as the JSON entry.
                    {form.imageFile ? ` Selected: ${form.imageFile.name} (${Math.round(form.imageFile.size / 1024)} KB).` : ""}
                  </p>
                </div>
              )}
            </div>

            <label className="flex cursor-pointer items-start gap-2.5 text-sm text-white/65">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 accent-red-500"
                checked={form.featured}
                onChange={(event) => setField("featured", event.target.checked)}
              />
              <span>
                Feature this project
                <span className="mt-0.5 block text-[11px] leading-relaxed text-white/35">Featured projects are shown first on the projects page where that page supports ordering.</span>
              </span>
            </label>

            <div className="flex flex-wrap items-center gap-3 border-t border-white/[0.07] pt-5">
              <button type="submit" className={btnPrimary} disabled={busy}>
                <Icon name={busy ? "refresh" : "upload"} className={`h-4 w-4 ${busy ? "animate-spin" : ""}`} />
                {busy ? "Reading, validating and pushing…" : "Commit project to GitHub"}
              </button>
              <button
                type="button"
                className={`${btnGhost} px-3.5 py-2 text-xs`}
                onClick={() => {
                  if (busy) return;
                  if (!window.confirm("Clear all fields in this form?")) return;
                  setForm(makeInitial());
                  setSlugTouched(false);
                  setError("");
                  setCreated(null);
                }}
                disabled={busy}
              >
                Clear form
              </button>
            </div>
          </fieldset>
        </form>

        <aside className="min-w-0 space-y-4">
          <section className={`${cardClass} p-5`}>
            <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-red-300/75">Automatic publishing</p>
            <h3 className="mt-2 font-display text-2xl leading-none tracking-[0.03em] text-white">One entry. Every index.</h3>
            <ul className="mt-4 list-none space-y-2.5 p-0 text-sm leading-relaxed text-white/55">
              <li className="flex gap-2.5"><Icon name="check" className="mt-0.5 h-4 w-4 flex-none text-emerald-300/80" /><span>A preregistered <span className="font-mono text-white/75">/projects/&lt;slug&gt;</span> HTML page with its own title, description, canonical and Open Graph tags.</span></li>
              <li className="flex gap-2.5"><Icon name="check" className="mt-0.5 h-4 w-4 flex-none text-emerald-300/80" /><span><span className="font-mono text-white/75">sitemap.xml</span> and <span className="font-mono text-white/75">route-inventory.json</span>, generated from the same route list.</span></li>
              <li className="flex gap-2.5"><Icon name="check" className="mt-0.5 h-4 w-4 flex-none text-emerald-300/80" /><span><span className="font-mono text-white/75">llms.txt</span>, <span className="font-mono text-white/75">llms-full.txt</span> and <span className="font-mono text-white/75">ai.txt</span> project and friend entries for AEO, GEO and LLM discovery.</span></li>
              <li className="flex gap-2.5"><Icon name="check" className="mt-0.5 h-4 w-4 flex-none text-emerald-300/80" /><span><span className="font-mono text-white/75">SoftwareSourceCode</span> JSON-LD and the Projects ItemList on the home, projects and friends pages.</span></li>
              <li className="flex gap-2.5"><Icon name="check" className="mt-0.5 h-4 w-4 flex-none text-emerald-300/80" /><span><span className="font-mono text-white/75">robots.txt</span> already allows all public routes and points to the sitemap, so no per-project line is needed.</span></li>
            </ul>
            <p className="mt-4 text-[11px] leading-relaxed text-white/35">
              Discovery files are regenerated during <span className="font-mono">npm run build</span>. If the branch is connected to a
              Vercel project, that push starts a deployment automatically; this browser console cannot verify the deployment result.
            </p>
          </section>

          <section className={`${cardClass} p-5`}>
            <h3 className="text-sm font-semibold text-white/80">Where the project appears</h3>
            <ul className="mt-3 list-none space-y-2 p-0 text-xs leading-relaxed text-white/40">
              <li>Project page: <span className="font-mono text-white/60">/projects/{form.slug || "slug"}</span></li>
              <li>Projects list: <span className="font-mono text-white/60">/projects</span></li>
              <li>Home page project list and structured data</li>
              <li><span className="font-mono text-white/60">/llms.txt</span> and <span className="font-mono text-white/60">/llms-full.txt</span></li>
              <li><span className="font-mono text-white/60">/ai.txt</span> public content map</li>
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
