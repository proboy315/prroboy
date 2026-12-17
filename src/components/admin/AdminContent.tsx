import { useCallback, useEffect, useState } from "react";
import { getRepoFile, OFFICIAL_SITE } from "../../lib/githubApi";
import type { RepoFile } from "../../lib/githubApi";
import type { RepoWorkspace } from "../../lib/repoWorkspace";
import JsonForm from "./JsonForm";
import { RepoGate, type ToastFn } from "./ui";

type Props = { repo: RepoWorkspace; toast: ToastFn; onReview: () => void };

const CONTENT = [
  { path: "src/data/info.json", label: "Profile, about & links", hint: "Name, hero, about, skills, social links, contact details and the global SEO block." },
  { path: "src/data/projects.json", label: "Projects", hint: "Portfolio projects: cards, details, technologies, links and screenshots." },
  { path: "src/data/services.json", label: "Services", hint: "Service pages, deliverables, FAQs and related projects." },
  { path: "src/data/images.json", label: "Certificates & gallery", hint: "Certificate and gallery entries with alt text, captions and ordering." },
  { path: "src/data/blog.json", label: "Engineering notes", hint: "Blog posts, sections and metadata." },
  { path: "src/data/demos.json", label: "Demos", hint: "Demo directory entries shown on the public site." },
  { path: "src/data/showcase.json", label: "Showcase", hint: "Showcase page content data." },
];

export default function AdminContent({ repo, toast, onReview }: Props) {
  const [selected, setSelected] = useState(CONTENT[0].path);
  const [data, setData] = useState<any>(null);
  const [file, setFile] = useState<RepoFile | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [dirty, setDirty] = useState(false);

  const load = useCallback(async (path: string, { guardDirty = false } = {}) => {
    if (guardDirty && dirty && !window.confirm("Discard unsaved edits in the form? Changes already saved to the pending queue are kept.")) return;
    setLoading(true); setError("");
    try {
      const f = await getRepoFile(path, repo.branch);
      if (f.text === null) throw new Error(f.tooLarge ? "This data file is too large for the structured editor." : "This file is not text and cannot be edited here.");
      const parsed = JSON.parse(f.text);
      setFile(f); setData(parsed); setDirty(false); setSelected(path);
    } catch (e) {
      setError(e instanceof Error ? e.message : "The file could not be loaded.");
      setFile(null); setData(null);
    } finally { setLoading(false); }
  }, [dirty, repo.branch]);

  // Load the selected data file whenever the branch tree changes (mount, branch switch, commit, pull).
  useEffect(() => {
    if (!repo.tree || !repo.info?.configured) return;
    void load(selected, { guardDirty: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repo.tree?.commitSha, repo.branch, repo.info?.configured]);

  const select = (path: string) => { if (path === selected) return; void load(path, { guardDirty: true }); };

  const save = () => {
    if (!file || data === null) return;
    if (selected === "src/data/info.json") {
      if (data.siteUrl !== OFFICIAL_SITE) { toast("err", `siteUrl must stay exactly ${OFFICIAL_SITE}.`); return; }
      if (JSON.stringify(data.seo ?? {}).toLowerCase().includes("proboy.vercel.app")) { toast("err", "The SEO block may not reference the retired domain."); return; }
    }
    let text: string;
    try { text = JSON.stringify(data, null, 2) + "\n"; } catch { toast("err", "The content could not be serialised to JSON."); return; }
    repo.queue([{ op: "write", path: selected, content: text, encoding: "utf8", expectedSha: file.sha, label: `Update ${selected}` }]);
    setDirty(false);
    toast("ok", `${selected} added to the pending queue. Use Review & commit to actually save it to GitHub.`);
  };

  return (
    <div className="ac-tab">
      <header className="ac-pagehead">
        <div><p className="ac-eyebrow">Structured content</p><h2>Portfolio content</h2><p>Edit the JSON data files the website builds from. Saving here only queues a change; nothing updates the live site until you review and commit, and your host rebuilds.</p></div>
        <div className="ac-actions">
          {dirty && <span className="ac-pill ac-pill-warn">Unsaved form edits</span>}
          <button type="button" className="ac-btn" onClick={() => void load(selected, { guardDirty: true })} disabled={loading || !file}>Reload file</button>
          <button type="button" className="ac-btn ac-btn-primary" onClick={save} disabled={!dirty || loading || !file}>Save to pending queue</button>
        </div>
      </header>

      <RepoGate repo={repo}>
        <div className="ac-contentgrid">
          <nav className="ac-card ac-datalist" aria-label="Content data files">
            <h3>Data sources</h3>
            <p className="ac-muted">No separate CMS or database. These are the real files in your repository.</p>
            {CONTENT.map((c) => (
              <button type="button" key={c.path} className={`ac-dataitem ${selected === c.path ? "active" : ""}`} onClick={() => select(c.path)} aria-current={selected === c.path ? "true" : undefined}>
                <b>{c.label}</b><code>{c.path}</code><span>{c.hint}</span>
              </button>
            ))}
            {repo.pending.length > 0 && <button type="button" className="ac-btn ac-btn-primary ac-btn-sm ac-datareview" onClick={onReview}>Review &amp; commit {repo.pending.length} change{repo.pending.length === 1 ? "" : "s"}</button>}
          </nav>

          <section className="ac-card ac-dataeditor">
            <div className="ac-card-head">
              <div>
                <h3>{CONTENT.find((c) => c.path === selected)?.label || "Content file"}</h3>
                <p className="ac-mono ac-pathline">{selected}{file ? ` · ${file.size.toLocaleString()} bytes · blob ${file.sha.slice(0, 7)}` : ""}</p>
              </div>
              {file && <span className="ac-pill">JSON</span>}
            </div>
            {loading && <div className="ac-empty"><span className="ac-spinner" aria-hidden="true" /> Loading {selected} from GitHub…</div>}
            {error && <div className="ac-alert ac-alert-error" role="alert"><strong>Could not load this data file.</strong><p>{error}</p><button type="button" className="ac-btn ac-btn-sm" onClick={() => void load(selected)}>Retry</button></div>}
            {!loading && !error && data !== null && <JsonForm value={data} onChange={(next) => { setData(next); setDirty(true); }} />}
            {file && (
              <div className="ac-editorfoot">
                <p>Changes are validated again by the server (valid JSON, official siteUrl, no retired domain in SEO data) when you commit. A failed validation never changes the branch.</p>
                <span className="ac-muted">Since last save from the repository: {dirty ? "modified in this form" : "unchanged"}</span>
              </div>
            )}
          </section>
        </div>
      </RepoGate>
    </div>
  );
}
