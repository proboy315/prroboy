import { useCallback, useEffect, useState } from "react";
import { getRepoFile, OFFICIAL_SITE } from "../../lib/githubApi";
import type { RepoFile } from "../../lib/githubApi";
import type { RepoWorkspace } from "../../lib/repoWorkspace";
import CodeEditor from "./CodeEditor";
import JsonForm from "./JsonForm";
import { RepoGate, type ToastFn } from "./ui";

type Props = { repo: RepoWorkspace; toast: ToastFn; onReview: () => void };

const INFO_SOURCE = "info-seo";
const SEO_FILES = [
  { path: "index.html", label: "Document head · index.html", hint: "Default title, description, canonical, Open Graph, Twitter card and static JSON-LD." },
  { path: "public/robots.txt", label: "robots.txt", hint: "Crawl policy and sitemap declaration. Admin and admin API are disallowed." },
  { path: "public/sitemap.xml", label: "sitemap.xml", hint: "Committed sitemap snapshot. The build regenerates sitemap entries from the route inventory." },
  { path: "src/entry-server.tsx", label: "Route metadata · entry-server.tsx", hint: "Per-route titles, descriptions, canonical URLs, Open Graph data and JSON-LD." },
  { path: "src/lib/seo.ts", label: "SEO helpers · seo.ts", hint: "Shared metadata and structured-data helpers." },
  { path: "scripts/generate-discovery.mjs", label: "Discovery generator", hint: "Generates sitemap, llms.txt and llms-full.txt from real site content." },
  { path: "scripts/gen-seo.mjs", label: "SEO generator", hint: "Build-time SEO/discovery generation configuration." },
];
const SOURCES = [{ key: INFO_SOURCE, label: "Global SEO data · info.json → seo", hint: "The seo object in src/data/info.json. siteUrl is fixed to the official origin." }, ...SEO_FILES.map((f) => ({ key: f.path, label: f.label, hint: f.hint }))];

export default function AdminSeo({ repo, toast, onReview }: Props) {
  const [selected, setSelected] = useState(INFO_SOURCE);
  const [data, setData] = useState<any>(null); // full info.json when editing info-seo
  const [file, setFile] = useState<RepoFile | null>(null);
  const [text, setText] = useState("");
  const [original, setOriginal] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [dirty, setDirty] = useState(false);
  const [summary, setSummary] = useState<{ canonical: string; canonicalCount: number; robotsSitemap: string; sitemapCount: number; allOfficial: boolean } | null>(null);
  const [summaryError, setSummaryError] = useState("");

  const loadSummary = useCallback(async () => {
    if (!repo.info?.configured || !repo.tree) return;
    setSummaryError("");
    try {
      const [idx, robots, sitemap] = await Promise.all([getRepoFile("index.html", repo.branch), getRepoFile("public/robots.txt", repo.branch), getRepoFile("public/sitemap.xml", repo.branch)]);
      const html = idx.text || "";
      const canonicalTags = [...html.matchAll(/<link\b[^>]*rel=["']canonical["'][^>]*>/gi)].map((m) => m[0]);
      const href = canonicalTags[0] ? /href=["']([^"']+)["']/i.exec(canonicalTags[0])?.[1] || "" : "";
      const smLine = (robots.text || "").split(/\r?\n/).find((l) => /^\s*Sitemap:/i.test(l))?.trim() || "";
      const locs = [...(sitemap.text || "").matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
      setSummary({ canonical: href, canonicalCount: canonicalTags.length, robotsSitemap: smLine, sitemapCount: locs.length, allOfficial: locs.length > 0 && locs.every((u) => u.startsWith(OFFICIAL_SITE + "/") || u === OFFICIAL_SITE) });
    } catch (e) { setSummary(null); setSummaryError(e instanceof Error ? e.message : "SEO summary unavailable."); }
  }, [repo.branch, repo.info?.configured, repo.tree]);

  const load = useCallback(async (key: string, guardDirty = false) => {
    if (guardDirty && dirty && !window.confirm("Discard unsaved edits in this SEO source? Changes already saved to the pending queue are kept.")) return;
    setLoading(true); setError("");
    try {
      if (key === INFO_SOURCE) {
        const f = await getRepoFile("src/data/info.json", repo.branch);
        if (f.text === null) throw new Error("src/data/info.json is not editable as text.");
        const parsed = JSON.parse(f.text);
        setFile(f); setData(parsed); setText(""); setOriginal(""); setSelected(key); setDirty(false);
      } else {
        const f = await getRepoFile(key, repo.branch);
        if (f.text === null) throw new Error(f.tooLarge ? "This source file is too large for the editor." : "This source file is not text.");
        setFile(f); setData(null); setText(f.text); setOriginal(f.text); setSelected(key); setDirty(false);
      }
    } catch (e) { setError(e instanceof Error ? e.message : "The SEO source could not be loaded."); setFile(null); }
    finally { setLoading(false); }
  }, [dirty, repo.branch]);

  useEffect(() => {
    if (!repo.tree || !repo.info?.configured) return;
    void load(selected, false);
    void loadSummary();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repo.tree?.commitSha, repo.branch, repo.info?.configured]);

  const select = (key: string) => { if (key === selected) return; void load(key, true); };

  const save = () => {
    if (!file) return;
    let content = text;
    if (selected === INFO_SOURCE) {
      if (!data || typeof data !== "object") { toast("err", "The SEO data is not an object."); return; }
      if (data.siteUrl !== OFFICIAL_SITE) { toast("err", `siteUrl must stay exactly ${OFFICIAL_SITE}.`); return; }
      if (JSON.stringify(data.seo ?? {}).toLowerCase().includes("proboy.vercel.app")) { toast("err", "The SEO block may not reference the retired domain."); return; }
      content = JSON.stringify(data, null, 2) + "\n";
    }
    if (content === original && selected !== INFO_SOURCE) { toast("info", "There are no unsaved edits in this source."); return; }
    repo.queue([{ op: "write", path: selected === INFO_SOURCE ? "src/data/info.json" : selected, content, encoding: "utf8", expectedSha: file.sha, label: `SEO update · ${selected === INFO_SOURCE ? "src/data/info.json → seo" : selected}` }]);
    setDirty(false);
    if (selected !== INFO_SOURCE) setOriginal(content);
    toast("ok", "SEO source added to the pending queue. Review the diff summary and commit to apply it.");
  };

  const reset = () => {
    if (selected === INFO_SOURCE) { void load(INFO_SOURCE, true); return; }
    if (!dirty) return;
    if (window.confirm("Reset the editor to the loaded file content?")) { setText(original); setDirty(false); }
  };

  return (
    <div className="ac-tab">
      <header className="ac-pagehead">
        <div><p className="ac-eyebrow">Search &amp; discovery</p><h2>SEO and indexing sources</h2><p>Titles, meta descriptions, canonical URLs, Open Graph/Twitter tags, structured data, robots and sitemap generation live in the repository's build sources. This tab edits those real sources with server-side safety checks; there is no parallel SEO database to drift out of sync.</p></div>
        <div className="ac-actions">
          {dirty && <span className="ac-pill ac-pill-warn">Unsaved edits</span>}
          <button type="button" className="ac-btn" onClick={() => void load(selected, true)} disabled={loading || !file}>Reload source</button>
          <button type="button" className="ac-btn" onClick={reset} disabled={!dirty}>Discard edits</button>
          <button type="button" className="ac-btn ac-btn-primary" onClick={save} disabled={loading || !file || !dirty}>Save to pending queue</button>
        </div>
      </header>

      <div className="ac-alert ac-alert-info">
        <strong>Official origin is fixed at <code>{OFFICIAL_SITE}</code>.</strong>
        <p>The commit endpoint blocks the retired domain <code>proboy.vercel.app</code> in SEO-critical files, requires a single canonical link to the official origin in <code>index.html</code>, fixes <code>siteUrl</code> in <code>info.json</code>, and checks sitemap URLs and JSON validity before the branch can change. The retired host remains only as a host-scoped redirect in <code>vercel.json</code>.</p>
      </div>

      <RepoGate repo={repo}>
        <div className="ac-seosources" role="tablist" aria-label="SEO sources">
          {SOURCES.map((s) => <button type="button" role="tab" aria-selected={selected === s.key} key={s.key} className={`ac-seochip ${selected === s.key ? "active" : ""}`} onClick={() => select(s.key)}><b>{s.label}</b><span>{s.hint}</span></button>)}
        </div>

        {summary && !summaryError ? (
          <div className="ac-summarygrid">
            <div className={`ac-summary ${summary.canonical === OFFICIAL_SITE + "/" && summary.canonicalCount === 1 ? "ok" : "warn"}`}><span>Canonical in index.html</span><code>{summary.canonical || "missing"}</code><em>{summary.canonicalCount} canonical tag{summary.canonicalCount === 1 ? "" : "s"}</em></div>
            <div className={`ac-summary ${/^Sitemap:\s*https:\/\/shahan\.is-a\.dev\/sitemap\.xml$/im.test(summary.robotsSitemap) ? "ok" : "warn"}`}><span>Robots sitemap line</span><code>{summary.robotsSitemap || "missing"}</code></div>
            <div className={`ac-summary ${summary.allOfficial ? "ok" : "warn"}`}><span>Sitemap URLs</span><code>{summary.sitemapCount} entries</code><em>{summary.allOfficial ? "All use the official origin" : "Contains a non-official URL"}</em></div>
          </div>
        ) : (summaryError ? <div className="ac-alert ac-alert-warn">SEO summary unavailable: {summaryError}</div> : null)}

        <section className="ac-card ac-seoeditor">
          <div className="ac-card-head">
            <div><h3>{SOURCES.find((s) => s.key === selected)?.label || "SEO source"}</h3><p className="ac-mono ac-pathline">{selected === INFO_SOURCE ? "src/data/info.json → seo" : selected}{file ? ` · blob ${file.sha.slice(0, 7)}` : ""}</p></div>
            {file && <span className="ac-pill">{selected === INFO_SOURCE ? "JSON · SEO block" : file.path.split(".").pop()?.toUpperCase()}</span>}
          </div>
          {loading && <div className="ac-empty"><span className="ac-spinner" aria-hidden="true" /> Loading source from GitHub…</div>}
          {error && <div className="ac-alert ac-alert-error" role="alert"><strong>Could not load this source.</strong><p>{error}</p><button type="button" className="ac-btn ac-btn-sm" onClick={() => void load(selected)}>Retry</button></div>}
          {!loading && !error && file && selected === INFO_SOURCE && data && (
            <>
              <p className="ac-hint">Editing only the <code>seo</code> object. Other fields in <code>src/data/info.json</code> are preserved as loaded. Profile fields are in the Content tab.</p>
              <JsonForm value={data.seo ?? {}} onChange={(seo) => { setData({ ...data, seo }); setDirty(true); }} />
            </>
          )}
          {!loading && !error && file && selected !== INFO_SOURCE && (
            <>
              <p className="ac-hint">{SOURCES.find((s) => s.key === selected)?.hint} Use <kbd>Ctrl/⌘+F</kbd> in the editor for find; the search panel also supports replace. JSON/HTML safety is validated by the server at commit time.</p>
              <CodeEditor value={text} onChange={(v) => { setText(v); setDirty(v !== original); }} path={selected} ariaLabel={`SEO source editor: ${selected}`} />
            </>
          )}
          {file && <div className="ac-editorfoot"><p>Saving only queues a change. Committing creates a real GitHub commit; your host then rebuilds and republishes the static HTML, sitemap and discovery files. Verify escaped output after a production build.</p><span className="ac-muted">{dirty ? "Modified in editor" : "Matches the loaded source"}</span></div>}
          {repo.pending.length > 0 && <div className="ac-inline-actions"><button type="button" className="ac-btn ac-btn-primary ac-btn-sm" onClick={onReview}>Review &amp; commit {repo.pending.length} pending change{repo.pending.length === 1 ? "" : "s"}</button></div>}
        </section>
      </RepoGate>
    </div>
  );
}
