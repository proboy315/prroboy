import { useEffect, useMemo, useRef, useState } from "react";
import VisualEditor from "../components/studio/VisualEditor";
import { useSeo } from "../lib/seo";
import {
  STUDIO_SECTIONS,
  changeOwnerPassphrase,
  createOwner,
  deleteProject,
  deleteVersion,
  duplicateProject,
  exportStudio,
  getVersions,
  logoutOwner,
  loginOwner,
  moveProject,
  ownerExists,
  resetStudio,
  restoreProject,
  restoreVersion,
  saveProject,
  saveVersion,
  sessionOwner,
  setProjectVisibility,
  toggleFeatured,
  undoStudio,
  redoStudio,
  updateContent,
  updateSettings,
  useStudio,
  useStudioHistory,
  type StudioContent,
  type StudioProject,
  type Visibility,
} from "../lib/studioStore";
import { buildLlms, buildLlmsFull, buildProjectsJson, buildSitemap, copyText, downloadText, llmsProjectEntry, publicDiscoveryProjects, sitemapRoutes } from "../lib/discovery";
import "../styles/studio.css";

type Tab = "overview" | "projects" | "content" | "design" | "visual" | "versions" | "discovery" | "security";
type Toast = { type: "ok" | "err" | "info"; msg: string } | null;

const TABS: { group: string; items: { id: Tab; label: string }[] }[] = [
  { group: "Workspace", items: [{ id: "overview", label: "Overview" }, { id: "projects", label: "Projects" }, { id: "content", label: "Content & SEO" }] },
  { group: "Appearance", items: [{ id: "visual", label: "Visual editor" }, { id: "design", label: "Design & sections" }] },
  { group: "Publish", items: [{ id: "discovery", label: "Auto-discovery" }, { id: "versions", label: "Versions & export" }, { id: "security", label: "Security" }] },
];

const fmt = (ts: number) => new Date(ts).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
const EMPTY: StudioProject = {
  slug: "", title: "", featured: false, category: "Full-Stack Development", summary: "", description: [""], features: [""],
  technologies: [], image: "/images/og-shahan-ali.jpg", screenshots: [], repo: "", demo: "", docs: "", creator: "Shahan Ali",
  year: String(new Date().getFullYear()), visibility: "public", order: 999, updatedAt: new Date().toISOString(),
};

function ToastNote({ toast }: { toast: Toast }) {
  if (!toast) return null;
  return <div className={`studio-toast ${toast.type === "err" ? "err" : ""}`} data-type={toast.type} role="status">{toast.msg}</div>;
}

function OwnerGate({ onAuthed }: { onAuthed: () => void }) {
  const [setup] = useState(!ownerExists());
  const [username, setUsername] = useState("");
  const [pass, setPass] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    if (setup && pass !== confirm) return setError("The two passphrases do not match.");
    setBusy(true);
    try {
      if (setup) await createOwner(username, pass);
      else await loginOwner(username, pass);
      onAuthed();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="studio-gate">
      <div className="studio-gate-card">
        <div className="studio-brand">
          <span className="studio-mark">PB</span>
          <div><b>PROBOY Studio</b><small>Private owner workspace</small></div>
        </div>
        <p className="studio-kicker" style={{ marginTop: 22 }}>{setup ? "First-time setup" : "Owner sign in"}</p>
        <h1>{setup ? "Create your studio login." : "Welcome back."}</h1>
        <p>
          {setup
            ? "Choose a private username and passphrase. The passphrase is stored only as a salted PBKDF2-SHA-256 hash in this browser; it is never sent anywhere or placed in the site bundle."
            : "Unlock project editing, visibility controls, the visual editor and version history. Five failed attempts trigger a 15-minute local cooldown."}
        </p>
        <form onSubmit={submit} className="grid gap-3" style={{ marginTop: 18 }} autoComplete="off">
          <label className="studio-field">
            <span className="studio-label">Owner username</span>
            <input className="studio-input" value={username} onChange={(e) => setUsername(e.target.value)} required autoCapitalize="off" spellCheck={false} placeholder="your private username" />
          </label>
          <label className="studio-field">
            <span className="studio-label">Passphrase {setup && <em>10+ characters</em>}</span>
            <input className="studio-input" type="password" value={pass} onChange={(e) => setPass(e.target.value)} required autoComplete="new-password" placeholder="••••••••••" />
          </label>
          {setup && (
            <label className="studio-field">
              <span className="studio-label">Confirm passphrase</span>
              <input className="studio-input" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required autoComplete="new-password" placeholder="••••••••••" />
            </label>
          )}
          {error && <p className="studio-error" role="alert">{error}</p>}
          <button type="submit" className="studio-btn studio-btn-primary" disabled={busy} style={{ marginTop: 4, minHeight: 42 }}>
            {busy ? "Securing…" : setup ? "Create studio & open" : "Unlock studio"}
          </button>
        </form>
        <p className="studio-hint" style={{ marginTop: 14 }}>
          Authoring is local to this browser in a static build. For owner login across devices, configure the server variables documented in <code>.env.example</code> and use the server admin.
        </p>
      </div>
    </main>
  );
}

function ProjectForm({ value, onClose, onSave }: { value: StudioProject; onClose: () => void; onSave: (p: StudioProject, originalSlug?: string) => void }) {
  const [draft, setDraft] = useState<StudioProject>(value);
  const [error, setError] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const set = <K extends keyof StudioProject>(key: K, val: StudioProject[K]) => setDraft((d) => ({ ...d, [key]: val }));
  const lines = (val: string) => val.split("\n").map((x) => x.trim()).filter(Boolean);

  const upload = async (f: File | undefined) => {
    if (!f) return;
    if (!/^image\/(png|jpe?g|webp|avif)$/i.test(f.type)) return setError("Use a PNG, JPEG, WebP or AVIF image.");
    if (f.size > 1_500_000) return setError("Image is larger than 1.5 MB. Optimise it first.");
    const data = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error("Could not read image."));
      reader.readAsDataURL(f);
    }).catch(() => "");
    if (data) set("image", data);
  };

  const submit = () => {
    setError("");
    if (!draft.title.trim()) return setError("A project title is required.");
    if (!draft.summary.trim()) return setError("Add a short, factual summary.");
    onSave({ ...draft, slug: draft.slug.trim() || draft.title.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") }, value.title ? value.slug : undefined);
  };

  return (
    <div className="studio-modal-backdrop" role="dialog" aria-modal="true" aria-label={value.title ? "Edit project" : "Add project"} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="studio-modal">
        <div className="studio-modal-head">
          <div><p className="studio-kicker">{value.title ? "Edit project" : "New project"}</p><h2 className="studio-h1" style={{ fontSize: "1.9rem" }}>{value.title || "Add real work"}</h2></div>
          <button type="button" className="studio-btn studio-btn-ghost" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <div className="studio-form-grid">
          <label className="studio-field"><span className="studio-label">Title</span><input className="studio-input" value={draft.title} onChange={(e) => set("title", e.target.value)} placeholder="Project name" /></label>
          <label className="studio-field"><span className="studio-label">Slug <em>/projects/…</em></span><input className="studio-input" value={draft.slug} onChange={(e) => set("slug", e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))} placeholder="project-slug" /></label>
          <label className="studio-field"><span className="studio-label">Category</span><input className="studio-input" value={draft.category} onChange={(e) => set("category", e.target.value)} /></label>
          <label className="studio-field"><span className="studio-label">Visibility</span><select className="studio-select" value={draft.visibility} onChange={(e) => set("visibility", e.target.value as Visibility)}><option value="public">Public</option><option value="private">Private</option><option value="draft">Draft</option><option value="archived">Archived</option></select></label>
          <label className="studio-field span2"><span className="studio-label">Summary <em>answer-first, factual</em></span><textarea className="studio-textarea" value={draft.summary} onChange={(e) => set("summary", e.target.value)} maxLength={1200} /></label>
          <label className="studio-field span2"><span className="studio-label">Description <em>one paragraph per line</em></span><textarea className="studio-textarea" value={draft.description.join("\n")} onChange={(e) => set("description", lines(e.target.value))} /></label>
          <label className="studio-field"><span className="studio-label">Technologies <em>comma separated</em></span><input className="studio-input" value={draft.technologies.join(", ")} onChange={(e) => set("technologies", e.target.value.split(",").map((x) => x.trim()).filter(Boolean))} /></label>
          <label className="studio-field"><span className="studio-label">Features <em>one per line</em></span><textarea className="studio-textarea" value={draft.features.join("\n")} onChange={(e) => set("features", lines(e.target.value))} /></label>
          <label className="studio-field"><span className="studio-label">Year</span><input className="studio-input" value={draft.year} onChange={(e) => set("year", e.target.value)} maxLength={12} /></label>
          <label className="studio-field"><span className="studio-label">Repository URL</span><input className="studio-input" value={draft.repo} onChange={(e) => set("repo", e.target.value)} placeholder="https://github.com/…" /></label>
          <label className="studio-field"><span className="studio-label">Demo / live URL</span><input className="studio-input" value={draft.demo} onChange={(e) => set("demo", e.target.value)} placeholder="https://… or /demo" /></label>
          <label className="studio-field"><span className="studio-label">Documentation URL</span><input className="studio-input" value={draft.docs} onChange={(e) => set("docs", e.target.value)} /></label>
          <label className="studio-field span2"><span className="studio-label">Image URL</span><input className="studio-input" value={draft.image.startsWith("data:") ? "(uploaded image)" : draft.image} onChange={(e) => set("image", e.target.value)} /></label>
          <div className="span2 grid items-start gap-3" style={{ gridTemplateColumns: "160px minmax(0,1fr)" }}>
            <img src={draft.image || "/images/og-shahan-ali.jpg"} alt="Project preview" style={{ width: "100%", aspectRatio: "16/9", objectFit: "cover", borderRadius: 7, border: "1px solid rgba(255,255,255,.12)" }} />
            <div>
              <span className="studio-label">Upload image <em>max 1.5 MB</em></span>
              <input ref={file} hidden type="file" accept="image/png,image/jpeg,image/webp,image/avif" onChange={(e) => void upload(e.target.files?.[0])} />
              <button type="button" className="studio-btn" onClick={() => file.current?.click()}>Choose image</button>
              <label className="studio-toggle-row" style={{ marginTop: 8 }}><span><b>Featured project</b><small>Highlight on the work rail</small></span><button type="button" role="switch" aria-checked={draft.featured} className={`studio-switch ${draft.featured ? "on" : ""}`} onClick={() => set("featured", !draft.featured)}><i /></button></label>
            </div>
          </div>
        </div>
        {error && <p className="studio-error" role="alert">{error}</p>}
        <div className="studio-actions" style={{ marginTop: 16, justifyContent: "flex-end" }}>
          <button type="button" className="studio-btn" onClick={onClose}>Cancel</button>
          <button type="button" className="studio-btn studio-btn-primary" onClick={submit}>{value.title ? "Save project" : "Create project"}</button>
        </div>
      </div>
    </div>
  );
}

export default function Studio() {
  useSeo({ title: "PROBOY Studio | Owner Workspace", description: "Private owner workspace for the PROBOY portfolio.", path: "/admin", noindex: true });
  const [owner, setOwner] = useState(() => sessionOwner());
  const state = useStudio();
  const history = useStudioHistory();
  const [tab, setTab] = useState<Tab>("overview");
  const [toast, setToast] = useState<Toast>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | Visibility>("all");
  const [editor, setEditor] = useState<StudioProject | null>(null);
  const [editingSlug, setEditingSlug] = useState<string | undefined>(undefined);
  const [contentDraft, setContentDraft] = useState<StudioContent>(state.content);
  const [versions, setVersions] = useState(() => getVersions());
  const [serverState, setServerState] = useState<"checking" | "configured" | "static">("checking");
  const [currentPass, setCurrentPass] = useState("");
  const [nextPass, setNextPass] = useState("");
  const [passError, setPassError] = useState("");
  const [discoveryPreview, setDiscoveryPreview] = useState<"sitemap" | "llms">("sitemap");

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3500);
    fetch("/api/admin/me", { credentials: "same-origin", signal: controller.signal, headers: { Accept: "application/json" } })
      .then(async (res) => setServerState((res.headers.get("content-type") || "").includes("json") ? "configured" : "static"))
      .catch(() => setServerState("static"))
      .finally(() => window.clearTimeout(timer));
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, []);

  useEffect(() => { setContentDraft(state.content); }, [state.content]);

  const say = (type: "ok" | "err" | "info", msg: string) => {
    setToast({ type, msg });
    window.setTimeout(() => setToast(null), 3200);
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return state.projects.filter((p) => (filter === "all" || p.visibility === filter) && (!q || `${p.title} ${p.category} ${p.slug} ${p.technologies.join(" ")}`.toLowerCase().includes(q)));
  }, [state.projects, query, filter]);

  const counts = useMemo(() => ({
    all: state.projects.length,
    public: state.projects.filter((p) => p.visibility === "public").length,
    private: state.projects.filter((p) => p.visibility === "private").length,
    draft: state.projects.filter((p) => p.visibility === "draft").length,
    archived: state.projects.filter((p) => p.visibility === "archived").length,
    patches: Object.keys(state.patches).length,
  }), [state.projects, state.patches]);

  if (!owner) return <OwnerGate onAuthed={() => setOwner(sessionOwner())} />;

  const saveProjectEditor = (project: StudioProject, originalSlug?: string) => {
    try {
      saveProject(project, originalSlug || editingSlug);
      setEditingSlug(undefined);
      setEditor(null);
      say("ok", project.visibility === "public"
        ? `“${project.title || "Project"}” saved — live page, JSON-LD, sitemap and llms discovery updated.`
        : `“${project.title || "Project"}” saved as ${project.visibility}. Publish it to include it in discovery.`);
    } catch (err) {
      say("err", err instanceof Error ? err.message : "Could not save the project.");
    }
  };

  const changeVisibility = (project: StudioProject, visibility: Visibility) => {
    setProjectVisibility(project.slug, visibility);
    say("info", `${project.title}: ${visibility}. Private, draft and archived items are excluded from public lists.`);
  };

  return (
    <div className="studio-shell">
      <header className="studio-top">
        <div className="studio-brand">
          <span className="studio-mark">PB</span>
          <div><b>PROBOY Studio</b><small>Signed in as {sessionOwner()} · local owner workspace</small></div>
        </div>
        <div className="studio-actions">
          <span className={`studio-status ${serverState === "configured" ? "public" : "draft"}`}>
            {serverState === "checking" ? "Checking server" : serverState === "configured" ? "Server admin detected" : "Static preview mode"}
          </span>
          <a href="/" className="studio-btn">View site ↗</a>
          <button type="button" className="studio-btn studio-btn-ghost" onClick={() => { logoutOwner(); setOwner(null); }}>Lock</button>
        </div>
      </header>

      <div className="studio-layout">
        <nav className="studio-nav" aria-label="Studio sections">
          {TABS.map((group) => (
            <div key={group.group}>
              <p className="studio-nav-group">{group.group}</p>
              {group.items.map((item) => (
                <button key={item.id} type="button" aria-current={tab === item.id} onClick={() => setTab(item.id)}>
                  <span>{item.label}</span>
                  {item.id === "projects" && <em>{counts.all}</em>}
                  {item.id === "versions" && <em>{versions.length}</em>}
                  {item.id === "discovery" && <em>{counts.public}</em>}
                </button>
              ))}
            </div>
          ))}
          <div className="studio-behind" />
        </nav>

        <main className="studio-main">
          <div className="studio-head">
            <div>
              <p className="studio-kicker">Owner workspace</p>
              <h1 className="studio-h1">
                {tab === "overview" && "COMMAND CENTRE"}
                {tab === "projects" && "PROJECTS"}
                {tab === "content" && "CONTENT & SEO"}
                {tab === "visual" && "VISUAL EDITOR"}
                {tab === "design" && "DESIGN & SECTIONS"}
                {tab === "versions" && "VERSIONS & EXPORT"}
                {tab === "discovery" && "AUTO-DISCOVERY"}
                {tab === "security" && "SECURITY"}
              </h1>
              <p className="studio-sub">
                {tab === "overview" && "Manage real work, visibility and the public presentation from one place."}
                {tab === "projects" && "Add, edit, duplicate, reorder, feature, archive, restore or delete projects. Only public projects reach the portfolio."}
                {tab === "content" && "Edit identity, introduction, contact details and page metadata. Changes are applied by the public site immediately in this browser."}
                {tab === "visual" && "Select real page text, then edit, move, resize or recolour it. Layout patches are saved and reapplied to the live page."}
                {tab === "design" && "Adjust the existing accent and section visibility without replacing the original design."}
                {tab === "versions" && "Save snapshots, restore an earlier version, or export your content as JSON."}
                {tab === "discovery" && "Every public project is automatically included on the site, in project pages, JSON-LD, sitemap.xml, llms.txt and llms-full.txt. Download the generated files or copy single entries."}
                {tab === "security" && "Session, passphrase and the production security boundary."}
              </p>
            </div>
            {tab !== "visual" && (
              <div className="studio-actions">
                <button type="button" className="studio-btn" onClick={undoStudio} disabled={!history.canUndo}>↶ Undo</button>
                <button type="button" className="studio-btn" onClick={redoStudio} disabled={!history.canRedo}>↷ Redo</button>
                <button type="button" className="studio-btn studio-btn-primary" onClick={() => { const v = saveVersion(`${tab} save`); setVersions(getVersions()); say("ok", `Version saved (${v.label}).`); }}>Save version</button>
              </div>
            )}
          </div>

          {tab === "overview" && (
            <div className="studio-grid">
              <div className="studio-stats">
                <div className="studio-stat"><strong>{counts.public}</strong><span>Public projects</span></div>
                <div className="studio-stat"><strong>{counts.draft + counts.private}</strong><span>Draft / private</span></div>
                <div className="studio-stat"><strong>{counts.patches}</strong><span>Layout edits</span></div>
                <div className="studio-stat"><strong>{versions.length}</strong><span>Saved versions</span></div>
              </div>
              <div className="studio-card studio-card-pad">
                <div className="studio-note">
                  <span aria-hidden="true">◆</span>
                  <div>
                    <b>How publishing works in this build.</b> The repository is a static Vite SPA. Owner edits are saved in this browser and reflected by the public site immediately. Global publishing to every visitor requires the existing server admin (Upstash + owner env vars) or committing the exported JSON to the repository — no storage credentials were invented here.
                  </div>
                </div>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                <div className="studio-card studio-card-pad">
                  <p className="studio-kicker">Project status</p>
                  <h2 style={{ marginTop: 7, fontSize: 16, fontWeight: 650 }}>Visibility is enforced in public data</h2>
                  <p className="studio-hint" style={{ marginTop: 6 }}>Public project lists and detail routes use only published items. Private, draft and archived projects are excluded from the portfolio pages and JSON-LD.</p>
                  <div className="studio-actions" style={{ marginTop: 12 }}>
                    <button type="button" className="studio-btn studio-btn-primary" onClick={() => { setEditingSlug(undefined); setEditor({ ...EMPTY }); setTab("projects"); }}>Add a project</button>
                    <button type="button" className="studio-btn" onClick={() => setTab("visual")}>Open visual editor</button>
                  </div>
                </div>
                <div className="studio-card studio-card-pad">
                  <p className="studio-kicker">Latest snapshot</p>
                  {versions[0] ? (
                    <>
                      <h2 style={{ marginTop: 7, fontSize: 16, fontWeight: 650 }}>{versions[0].label}</h2>
                      <p className="studio-hint" style={{ marginTop: 6 }}>{fmt(versions[0].at)} · revision {state.revision}</p>
                      <div className="studio-actions" style={{ marginTop: 12 }}>
                        <button type="button" className="studio-btn" onClick={() => { if (restoreVersion(versions[0].id)) { setVersions(getVersions()); say("ok", "Latest version restored."); } }}>Restore</button>
                        <button type="button" className="studio-btn" onClick={() => setTab("versions")}>All versions</button>
                      </div>
                    </>
                  ) : (
                    <>
                      <h2 style={{ marginTop: 7, fontSize: 16, fontWeight: 650 }}>No snapshots yet</h2>
                      <p className="studio-hint" style={{ marginTop: 6 }}>Save a version before a larger content or layout change so you can restore it later.</p>
                      <button type="button" className="studio-btn" style={{ marginTop: 12 }} onClick={() => { saveVersion("Initial snapshot"); setVersions(getVersions()); say("ok", "Snapshot saved."); }}>Create snapshot</button>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === "projects" && (
            <div className="studio-grid">
              <div className="studio-toolbar">
                <div className="studio-actions">
                  <input className="studio-input" style={{ minWidth: 220 }} placeholder="Search projects" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search projects" />
                  <select className="studio-select" style={{ width: "auto" }} value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)} aria-label="Filter by visibility">
                    <option value="all">All ({counts.all})</option><option value="public">Public ({counts.public})</option><option value="private">Private ({counts.private})</option><option value="draft">Draft ({counts.draft})</option><option value="archived">Archived ({counts.archived})</option>
                  </select>
                </div>
                <button type="button" className="studio-btn studio-btn-primary" onClick={() => { setEditingSlug(undefined); setEditor({ ...EMPTY }); }}>+ Add project</button>
              </div>
              <div className="studio-card">
                {filtered.length === 0 ? <div className="studio-empty">No projects match this filter.</div> : filtered.map((p) => (
                  <div key={p.slug} className="studio-project">
                    <img src={p.image || "/images/og-shahan-ali.jpg"} alt={`${p.title} preview`} />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 7 }}>
                        <h3>{p.title}</h3>
                        <span className={`studio-status ${p.visibility}`}>{p.visibility}</span>
                        {p.featured && <span className="studio-status draft">Featured</span>}
                      </div>
                      <p>{p.category} · /projects/{p.slug}</p>
                      <p style={{ marginTop: 4 }}>{p.summary.slice(0, 120)}{p.summary.length > 120 ? "…" : ""}</p>
                    </div>
                    <div className="studio-project-actions">
                      <button type="button" className="studio-btn" onClick={() => { setEditingSlug(p.slug); setEditor(p); }}>Edit</button>
                      <button type="button" className="studio-btn" onClick={() => { duplicateProject(p.slug); say("ok", "Project duplicated as a draft."); }}>Duplicate</button>
                      <button type="button" className="studio-btn" onClick={() => moveProject(p.slug, -1)} aria-label={`Move ${p.title} up`}>↑</button>
                      <button type="button" className="studio-btn" onClick={() => moveProject(p.slug, 1)} aria-label={`Move ${p.title} down`}>↓</button>
                      <button type="button" className="studio-btn" onClick={() => toggleFeatured(p.slug)}>{p.featured ? "Unfeature" : "Feature"}</button>
                      <select className="studio-select" style={{ width: "auto", minHeight: 28, padding: "3px 6px", fontSize: 10.5 }} value={p.visibility} onChange={(e) => changeVisibility(p, e.target.value as Visibility)} aria-label={`Visibility for ${p.title}`}>
                        <option value="public">Public</option><option value="private">Private</option><option value="draft">Draft</option><option value="archived">Archived</option>
                      </select>
                      {p.visibility === "archived" && <button type="button" className="studio-btn" onClick={() => { restoreProject(p.slug); say("ok", "Project restored to draft."); }}>Restore</button>}
                      <button type="button" className="studio-btn studio-btn-danger" onClick={() => { if (window.confirm(`Delete “${p.title}” permanently? This cannot be undone.`)) { deleteProject(p.slug); say("ok", "Project deleted."); } }}>Delete</button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === "content" && (
            <div className="studio-card studio-card-pad">
              <div className="studio-form-grid">
                <label className="studio-field"><span className="studio-label">Name</span><input className="studio-input" value={contentDraft.name} onChange={(e) => setContentDraft({ ...contentDraft, name: e.target.value })} /></label>
                <label className="studio-field"><span className="studio-label">Brand</span><input className="studio-input" value={contentDraft.brand} onChange={(e) => setContentDraft({ ...contentDraft, brand: e.target.value })} /></label>
                <label className="studio-field"><span className="studio-label">Professional role</span><input className="studio-input" value={contentDraft.role} onChange={(e) => setContentDraft({ ...contentDraft, role: e.target.value })} /></label>
                <label className="studio-field"><span className="studio-label">Location</span><input className="studio-input" value={contentDraft.location} onChange={(e) => setContentDraft({ ...contentDraft, location: e.target.value })} /></label>
                <label className="studio-field span2"><span className="studio-label">Availability</span><input className="studio-input" value={contentDraft.availability} onChange={(e) => setContentDraft({ ...contentDraft, availability: e.target.value })} /></label>
                <label className="studio-field span2"><span className="studio-label">Hero introduction</span><textarea className="studio-textarea" value={contentDraft.heroDescription} onChange={(e) => setContentDraft({ ...contentDraft, heroDescription: e.target.value })} /></label>
                <label className="studio-field span2"><span className="studio-label">About synopsis</span><textarea className="studio-textarea" value={contentDraft.intro} onChange={(e) => setContentDraft({ ...contentDraft, intro: e.target.value })} /></label>
                <label className="studio-field span2"><span className="studio-label">Profile emphasis</span><input className="studio-input" value={contentDraft.introEmphasis} onChange={(e) => setContentDraft({ ...contentDraft, introEmphasis: e.target.value })} /></label>
                <label className="studio-field span2"><span className="studio-label">About paragraphs <em>separate with a blank line</em></span><textarea className="studio-textarea" style={{ minHeight: 130 }} value={contentDraft.about.join("\n\n")} onChange={(e) => setContentDraft({ ...contentDraft, about: e.target.value.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean) })} /></label>
                <label className="studio-field"><span className="studio-label">Public email</span><input className="studio-input" type="email" value={contentDraft.email} onChange={(e) => setContentDraft({ ...contentDraft, email: e.target.value })} /></label>
                <label className="studio-field"><span className="studio-label">SEO title <em>{contentDraft.seoTitle.length}/160</em></span><input className="studio-input" maxLength={160} value={contentDraft.seoTitle} onChange={(e) => setContentDraft({ ...contentDraft, seoTitle: e.target.value })} /></label>
                <label className="studio-field span2"><span className="studio-label">Meta description <em>{contentDraft.seoDescription.length}/320</em></span><textarea className="studio-textarea" maxLength={320} value={contentDraft.seoDescription} onChange={(e) => setContentDraft({ ...contentDraft, seoDescription: e.target.value })} /></label>
              </div>
              <div className="studio-actions" style={{ marginTop: 14 }}>
                <button type="button" className="studio-btn studio-btn-primary" onClick={() => { updateContent(contentDraft); saveVersion("Content update"); setVersions(getVersions()); say("ok", "Content and metadata saved."); }}>Save content</button>
                <button type="button" className="studio-btn" onClick={() => setContentDraft(state.content)}>Discard edits</button>
              </div>
            </div>
          )}

          {tab === "design" && (
            <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
              <div className="studio-card studio-card-pad">
                <p className="studio-kicker">Existing visual identity</p>
                <h2 style={{ marginTop: 7, fontSize: 16, fontWeight: 650 }}>Small controls, same design</h2>
                <div className="studio-form-grid" style={{ marginTop: 14 }}>
                  <label className="studio-field"><span className="studio-label">Accent <em>{state.settings.accent}</em></span><input type="color" className="studio-input" style={{ height: 40, padding: 4 }} value={state.settings.accent} onChange={(e) => { updateSettings({ accent: e.target.value }); }} /></label>
                  <label className="studio-field"><span className="studio-label">Background <em>{state.settings.background}</em></span><input type="color" className="studio-input" style={{ height: 40, padding: 4 }} value={state.settings.background} onChange={(e) => { updateSettings({ background: e.target.value }); }} /></label>
                </div>
                <div style={{ marginTop: 10 }}>
                  <div className="studio-toggle-row"><span><b>Motion &amp; scroll reveals</b><small>Typewriter, hero fade and section reveals</small></span><button type="button" role="switch" aria-checked={state.settings.motion} className={`studio-switch ${state.settings.motion ? "on" : ""}`} onClick={() => updateSettings({ motion: !state.settings.motion })}><i /></button></div>
                </div>
                <p className="studio-hint" style={{ marginTop: 12 }}>Only accent, background and visibility are exposed. Typography, layout and the original imagery remain the repository design.</p>
                <button type="button" className="studio-btn studio-btn-primary" style={{ marginTop: 12 }} onClick={() => { saveVersion("Design update"); setVersions(getVersions()); say("ok", "Design settings saved."); }}>Save design</button>
              </div>
              <div className="studio-card studio-card-pad">
                <p className="studio-kicker">Homepage sections</p>
                <h2 style={{ marginTop: 7, fontSize: 16, fontWeight: 650 }}>Show or hide</h2>
                <p className="studio-hint" style={{ marginTop: 5 }}>Hidden sections are removed from public navigation and the rendered homepage.</p>
                <div style={{ marginTop: 8 }}>
                  {STUDIO_SECTIONS.map((s) => (
                    <div key={s.id} className="studio-toggle-row">
                      <span><b>{s.label}</b><small>Homepage · #{s.id}</small></span>
                      <button type="button" role="switch" aria-checked={state.settings.sections[s.id]} aria-label={`Show ${s.label}`} className={`studio-switch ${state.settings.sections[s.id] ? "on" : ""}`} onClick={() => updateSettings({ sections: { ...state.settings.sections, [s.id]: !state.settings.sections[s.id] } })}><i /></button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === "visual" && <VisualEditor />}

          {tab === "discovery" && (() => {
            const published = publicDiscoveryProjects(state.projects);
            const sitemap = buildSitemap(state.projects);
            const llms = buildLlms(state.projects);
            const llmsFull = buildLlmsFull(state.projects);
            const routes = sitemapRoutes(state.projects);
            const preview = discoveryPreview === "sitemap" ? sitemap : llms;
            return (
              <div className="studio-grid">
                <div className="studio-stats">
                  <div className="studio-stat"><strong>{published.length}</strong><span>Public projects indexed</span></div>
                  <div className="studio-stat"><strong>{routes.length}</strong><span>Sitemap URLs</span></div>
                  <div className="studio-stat"><strong>{routes.length}</strong><span>llms page links</span></div>
                  <div className="studio-stat"><strong>4</strong><span>Discovery outputs</span></div>
                </div>
                <div className="studio-note">
                  <span aria-hidden="true">◆</span>
                  <div>
                    <b>One source, every destination.</b> A project marked <b>Public</b> appears automatically on the work rails,
                    <code> /projects</code>, its <code>/projects/&lt;slug&gt;</code> page, Person/SoftwareSourceCode JSON-LD,
                    <code> sitemap.xml</code>, <code>llms.txt</code> and <code>llms-full.txt</code>. Draft, private and archived projects are excluded everywhere.
                  </div>
                </div>

                <div className="studio-card">
                  <div className="studio-panel-head">
                    <b>Auto-included projects</b>
                    <span className="studio-status public">Discovery live</span>
                  </div>
                  {published.length === 0 ? (
                    <div className="studio-empty">No public projects yet. Publish a project in the Projects tab.</div>
                  ) : (
                    published.map((project) => (
                      <div key={project.slug} className="studio-project" style={{ gridTemplateColumns: "minmax(0,1fr) auto" }}>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 7 }}>
                            <h3>{project.title}</h3>
                            <span className="studio-status public">Auto-included</span>
                          </div>
                          <p>/projects/{project.slug} · sitemap · llms.txt · llms-full.txt · JSON-LD</p>
                          <p style={{ marginTop: 4 }}>{project.summary.slice(0, 125)}{project.summary.length > 125 ? "…" : ""}</p>
                        </div>
                        <div className="studio-project-actions">
                          <button type="button" className="studio-btn" onClick={async () => {
                            if (await copyText(llmsProjectEntry(project))) say("ok", "llms.txt entry copied.");
                            else say("err", "Clipboard is unavailable in this browser.");
                          }}>Copy AI entry</button>
                          <button type="button" className="studio-btn" onClick={async () => {
                            if (await copyText(`https://proboy.vercel.app/projects/${project.slug}`)) say("ok", "Project URL copied.");
                          }}>Copy URL</button>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  <div className="studio-card studio-card-pad">
                    <p className="studio-kicker">Download discovery</p>
                    <h2 style={{ marginTop: 7, fontSize: 16, fontWeight: 650 }}>Ready for deploy</h2>
                    <p className="studio-hint" style={{ marginTop: 5 }}>Generated from the current public project list. Put <code>sitemap.xml</code>, <code>llms.txt</code> and <code>llms-full.txt</code> in <code>public/</code> and deploy; <code>projects.json</code> is the repository source record.</p>
                    <div className="studio-actions" style={{ marginTop: 12 }}>
                      <button type="button" className="studio-btn studio-btn-primary" onClick={() => { downloadText("sitemap.xml", sitemap, "application/xml;charset=utf-8"); say("ok", "sitemap.xml downloaded."); }}>sitemap.xml</button>
                      <button type="button" className="studio-btn" onClick={() => { downloadText("llms.txt", llms); say("ok", "llms.txt downloaded."); }}>llms.txt</button>
                      <button type="button" className="studio-btn" onClick={() => { downloadText("llms-full.txt", llmsFull); say("ok", "llms-full.txt downloaded."); }}>llms-full.txt</button>
                      <button type="button" className="studio-btn" onClick={() => { downloadText("projects.json", buildProjectsJson(state.projects), "application/json;charset=utf-8"); say("ok", "projects.json downloaded."); }}>projects.json</button>
                    </div>
                  </div>
                  <div className="studio-card studio-card-pad">
                    <p className="studio-kicker">Make it global</p>
                    <h2 style={{ marginTop: 7, fontSize: 16, fontWeight: 650 }}>Publish checklist</h2>
                    <ol className="studio-hint" style={{ marginTop: 8, paddingLeft: 18, display: "grid", gap: 5 }}>
                      <li>Keep the project <b>Public</b> here.</li>
                      <li>Download <code>projects.json</code> and commit it to <code>src/data/projects.json</code>.</li>
                      <li>Run <code>node scripts/generate-discovery.mjs</code> (or download the three files above).</li>
                      <li>Commit <code>public/sitemap.xml</code>, <code>public/llms.txt</code> and <code>public/llms-full.txt</code>.</li>
                      <li>Deploy, then resubmit the sitemap in Search Console.</li>
                    </ol>
                    <p className="studio-hint" style={{ marginTop: 8 }}>Without a commit, your project is still live in this browser and in this studio's exports, but other visitors and crawlers need deployed files.</p>
                  </div>
                </div>

                <div className="studio-card">
                  <div className="studio-panel-head">
                    <b>{discoveryPreview === "sitemap" ? "sitemap.xml preview" : "llms.txt preview"}</b>
                    <div className="studio-actions">
                      <button type="button" className={`studio-btn ${discoveryPreview === "sitemap" ? "studio-btn-primary" : ""}`} onClick={() => setDiscoveryPreview("sitemap")}>Sitemap</button>
                      <button type="button" className={`studio-btn ${discoveryPreview === "llms" ? "studio-btn-primary" : ""}`} onClick={() => setDiscoveryPreview("llms")}>llms.txt</button>
                      <button type="button" className="studio-btn" onClick={async () => {
                        if (await copyText(preview)) say("ok", `${discoveryPreview === "sitemap" ? "sitemap.xml" : "llms.txt"} copied.`);
                        else say("err", "Clipboard is unavailable in this browser.");
                      }}>Copy</button>
                    </div>
                  </div>
                  <div className="studio-card-pad">
                    <pre style={{ maxHeight: 300, overflow: "auto", margin: 0, fontSize: 10.5, lineHeight: 1.6, color: "#a7a6ad", whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{preview.split("\n").slice(0, 42).join("\n")}{preview.split("\n").length > 42 ? "\n…" : ""}</pre>
                  </div>
                </div>
              </div>
            );
          })()}

          {tab === "versions" && (
            <div className="studio-grid">
              <div className="studio-toolbar">
                <div className="studio-actions">
                  <button type="button" className="studio-btn studio-btn-primary" onClick={() => { saveVersion("Manual snapshot"); setVersions(getVersions()); say("ok", "Version saved."); }}>+ Save current version</button>
                  <button type="button" className="studio-btn" onClick={() => { exportStudio(); say("info", "Content export downloaded."); }}>Export JSON</button>
                </div>
                <span className="studio-hint">{versions.length}/{20} snapshots · revision {state.revision}</span>
              </div>
              <div className="studio-versions">
                {versions.length === 0 ? <div className="studio-card studio-empty">No saved versions yet. Save a snapshot before large changes.</div> : versions.map((v) => (
                  <div key={v.id} className="studio-version">
                    <div><b>{v.label}</b><small>{fmt(v.at)} · {v.state.projects.filter((p) => p.visibility === "public").length} public projects · {Object.keys(v.state.patches).length} layout edits</small></div>
                    <div className="studio-actions">
                      <button type="button" className="studio-btn" onClick={() => { restoreVersion(v.id); setVersions(getVersions()); say("ok", `Restored “${v.label}”.`); }}>Restore</button>
                      <button type="button" className="studio-btn studio-btn-danger" onClick={() => { deleteVersion(v.id); setVersions(getVersions()); say("ok", "Snapshot deleted."); }}>Delete</button>
                    </div>
                  </div>
                ))}
              </div>
              <div className="studio-card studio-card-pad">
                <p className="studio-kicker">Reset</p>
                <h2 style={{ marginTop: 7, fontSize: 16, fontWeight: 650 }}>Restore repository defaults</h2>
                <p className="studio-hint" style={{ marginTop: 5 }}>This resets projects, identity content, design settings and visual patches to the values shipped in the repository. Saved snapshots are kept.</p>
                <button type="button" className="studio-btn studio-btn-danger" style={{ marginTop: 12 }} onClick={() => { if (window.confirm("Reset all local content to repository defaults? Saved versions will be kept.")) { resetStudio(); say("ok", "Repository defaults restored."); } }}>Reset local content</button>
              </div>
            </div>
          )}

          {tab === "security" && (
            <div className="grid gap-3 md:grid-cols-2">
              <div className="studio-card studio-card-pad">
                <p className="studio-kicker">Session</p>
                <h2 style={{ marginTop: 7, fontSize: 16, fontWeight: 650 }}>Owner controls</h2>
                <div className="studio-toggle-row"><span><b>Current user</b><small>{sessionOwner()}</small></span><span className="studio-status public">Authenticated</span></div>
                <div className="studio-toggle-row"><span><b>Failed-attempt limit</b><small>5 attempts / 15 minutes in this browser</small></span><span className="studio-status draft">Local</span></div>
                <div className="studio-toggle-row"><span><b>Session lifetime</b><small>8 hours, sessionStorage, cleared on sign-out</small></span><span className="studio-status draft">Local</span></div>
                <div className="studio-actions" style={{ marginTop: 14 }}>
                  <button type="button" className="studio-btn" onClick={() => { saveVersion("Signed-out snapshot"); logoutOwner(); setOwner(null); }}>Lock studio</button>
                </div>
                <div className="studio-note" style={{ marginTop: 14 }}>
                  <span aria-hidden="true">!</span>
                  <div>A static browser login prevents casual access but cannot replace server-side authorization. The repository already includes owner sessions, HttpOnly cookies, rate limits, CSRF/origin checks and protected APIs in <code>server/handler.mjs</code>; those activate only when its environment variables and private storage are configured.</div>
                </div>
              </div>
              <div className="studio-card studio-card-pad">
                <p className="studio-kicker">Credentials</p>
                <h2 style={{ marginTop: 7, fontSize: 16, fontWeight: 650 }}>Change passphrase</h2>
                <div className="grid gap-3" style={{ marginTop: 12 }}>
                  <label className="studio-field"><span className="studio-label">Current passphrase</span><input className="studio-input" type="password" autoComplete="current-password" value={currentPass} onChange={(e) => setCurrentPass(e.target.value)} /></label>
                  <label className="studio-field"><span className="studio-label">New passphrase <em>10+ characters</em></span><input className="studio-input" type="password" autoComplete="new-password" value={nextPass} onChange={(e) => setNextPass(e.target.value)} /></label>
                  {passError && <p className="studio-error">{passError}</p>}
                  <button type="button" className="studio-btn studio-btn-primary" onClick={async () => {
                    setPassError("");
                    try { await changeOwnerPassphrase(currentPass, nextPass); setCurrentPass(""); setNextPass(""); say("ok", "Passphrase updated."); }
                    catch (err) { setPassError(err instanceof Error ? err.message : "Could not change passphrase."); }
                  }}>Update passphrase</button>
                </div>
                <p className="studio-hint" style={{ marginTop: 10 }}>No password or token is included in the frontend bundle. Only the salted hash stays in this browser.</p>
              </div>
            </div>
          )}
        </main>
      </div>

      {editor && <ProjectForm value={editor} onClose={() => { setEditor(null); setEditingSlug(undefined); }} onSave={saveProjectEditor} />}
      <ToastNote toast={toast} />
    </div>
  );
}
