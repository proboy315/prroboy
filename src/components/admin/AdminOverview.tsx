import { useCallback, useEffect, useState } from "react";
import { fmtDate, timeAgo } from "../../lib/adminApi";
import { type RepoDashboard, getRepoDashboard } from "../../lib/githubApi";
import type { RepoWorkspace } from "../../lib/repoWorkspace";
import type { ToastFn } from "./ui";

export type AdminTab = "overview" | "repository" | "media" | "content" | "seo" | "settings" | "analytics" | "security";

type Props = { repo: RepoWorkspace; goTo: (tab: AdminTab) => void; onToast: ToastFn; onReview: () => void };

const fmtBytes = (n?: number | null) => {
  const v = Number(n);
  if (!Number.isFinite(v) || v < 0) return "—";
  if (v < 1024) return `${v} B`;
  if (v < 1024 * 1024) return `${(v / 1024).toFixed(1)} KB`;
  return `${(v / (1024 * 1024)).toFixed(2)} MB`;
};

export default function AdminOverview({ repo, goTo, onToast, onReview }: Props) {
  const [dash, setDash] = useState<RepoDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { setDash(await getRepoDashboard()); }
    catch (e) { setError(e instanceof Error ? e.message : "Dashboard data is unavailable."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load, repo.tree?.commitSha]);

  const d = dash;
  const r = d?.repository || null;
  const s = d?.stats || null;
  const connected = Boolean(d?.github.connected && r);
  const quick = (tab: AdminTab) => () => goTo(tab);

  return (
    <div className="ac-tab">
      <section className="ac-hero">
        <div>
          <p className="ac-eyebrow">Owner console · {d?.site.origin || "https://shahan.is-a.dev"}</p>
          <h2>Welcome back, {d?.admin?.name || "Owner"}.</h2>
          <p className="ac-hero-sub">Repository, media, structured content and SEO are managed through reviewed GitHub commits. Nothing is written to the website until you commit.</p>
        </div>
        <div className="ac-actions">
          <button type="button" className="ac-btn" onClick={() => void load()} disabled={loading}>{loading ? "Refreshing…" : "Refresh data"}</button>
          <button type="button" className="ac-btn ac-btn-primary" onClick={() => goTo("repository")}>Open repository</button>
        </div>
      </section>

      {error && (
        <div className="ac-alert ac-alert-error" role="alert">
          <strong>Dashboard request failed.</strong><p>{error}</p>
          <button type="button" className="ac-btn ac-btn-sm" onClick={() => void load()}>Retry</button>
        </div>
      )}
      {loading && !d && <div className="ac-empty"><span className="ac-spinner" aria-hidden="true" /> Loading real project data…</div>}

      {d && (
        <>
          {!connected && (
            <div className="ac-alert ac-alert-warn">
              <strong>GitHub repository data is unavailable.</strong>
              <p>{d.github.message || "The GitHub App is not configured or could not be reached. Repository-wide statistics are therefore shown as — instead of guessed values."}</p>
              {(d.github.missing || []).length > 0 && <div className="ac-chiplist">{d.github.missing.map((m) => <code key={m}>{m}</code>)}</div>}
              <p className="ac-muted">Set the server-side GitHub App credentials from <code>.env.example</code> and redeploy. This admin never asks for or stores a personal access token in your browser.</p>
            </div>
          )}

          <div className="ac-statgrid">
            <Stat label="Indexable pages" value={s?.totalPages ?? "—"} hint="URLs in the committed sitemap" accent="blue" />
            <Stat label="Projects" value={s?.projects ?? "—"} hint="Items in src/data/projects.json" accent="pink" />
            <Stat label="Media files" value={s?.media.files ?? "—"} hint={s ? `${s.media.images} images · ${s.media.videos} videos · ${s.media.audio} audio` : "Repository unavailable"} accent="violet" />
            <Stat label="Repository files" value={r?.fileCount ?? "—"} hint={r ? `${fmtBytes(r.treeBytes)} in tracked blobs` : "Repository unavailable"} accent="cyan" />
            <Stat label="Current branch" value={repo.branch || r?.defaultBranch || "main"} hint={r?.currentHead ? `HEAD ${r.currentHead.slice(0, 7)}` : "No branch loaded"} accent="amber" small />
            <Stat label="Backup snapshots" value={r ? r.backups.length : "—"} hint="Immutable admin-backup/* refs" accent="green" />
          </div>

          {d.warnings.length > 0 && (
            <div className="ac-alert ac-alert-info">
              <strong>Configuration notes</strong>
              <ul className="ac-list">{d.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
            </div>
          )}

          <div className="ac-grid2">
            <section className="ac-card">
              <div className="ac-card-head"><div><h3>Quick actions</h3><p>Jump straight into the main workspace tools.</p></div></div>
              <div className="ac-quick">
                <button type="button" className="ac-quickbtn" onClick={quick("repository")}><b>Browse &amp; edit code</b><span>Full repository file manager with review + commit</span></button>
                <button type="button" className="ac-quickbtn" onClick={quick("media")}><b>Upload media</b><span>Images, SVG, video, audio and documents</span></button>
                <button type="button" className="ac-quickbtn" onClick={quick("content")}><b>Edit portfolio content</b><span>Profile, projects, services, gallery, blog data</span></button>
                <button type="button" className="ac-quickbtn" onClick={quick("seo")}><b>Manage SEO sources</b><span>Canonical origin, robots, sitemap &amp; route metadata</span></button>
                <button type="button" className="ac-quickbtn" onClick={quick("settings")}><b>Site settings</b><span>Appearance, motion, sections, announcement, maintenance</span></button>
                <button type="button" className="ac-quickbtn" onClick={quick("security")}><b>Sessions &amp; security</b><span>Active sessions, login history, activity, bot keys</span></button>
              </div>
            </section>

            <section className="ac-card">
              <div className="ac-card-head"><div><h3>Repository status</h3><p>Connected branch and recovery information.</p></div></div>
              {r ? (
                <dl className="ac-kv">
                  <div><dt>Repository</dt><dd><a href={r.htmlUrl} target="_blank" rel="noopener noreferrer">{r.fullName}</a>{r.private ? " · private" : " · public"}</dd></div>
                  <div><dt>Default branch</dt><dd>{r.defaultBranch}</dd></div>
                  <div><dt>Branches</dt><dd>{r.branchCount} {r.branches.length > 0 ? `(${r.branches.slice(0, 5).join(", ")}${r.branches.length > 5 ? "…" : ""})` : ""}</dd></div>
                  <div><dt>Last push</dt><dd>{r.pushedAt ? `${fmtDate(r.pushedAt)} · ${timeAgo(r.pushedAt)}` : "—"}</dd></div>
                  <div><dt>Latest commit</dt><dd>{r.recentCommits[0] ? <a href={r.recentCommits[0].htmlUrl} target="_blank" rel="noopener noreferrer">{r.recentCommits[0].sha.slice(0, 7)}</a> : "—"}</dd></div>
                  <div><dt>Backups</dt><dd>{r.backups.length === 0 ? "No snapshots yet. Destructive and large commits create one automatically." : <details><summary>{r.backups.length} snapshot{r.backups.length === 1 ? "" : "s"} (never auto-deleted)</summary><ul className="ac-list">{r.backups.slice(0, 8).map((b) => <li key={b.name}><a href={b.htmlUrl} target="_blank" rel="noopener noreferrer">{b.name}</a> <span className="ac-mono">{b.sha.slice(0, 7)}</span></li>)}</ul></details>}</dd></div>
                  <div><dt>Deployment status</dt><dd className="ac-muted">Not available from this API. No deployment-provider token is stored; your host deploys from GitHub commits. Check your Vercel dashboard for build status.</dd></div>
                </dl>
              ) : <p className="ac-muted">Connect the GitHub App to see branch and backup status.</p>}
            </section>
          </div>

          <div className="ac-grid2">
            <section className="ac-card">
              <div className="ac-card-head"><div><h3>Recent commits</h3><p>Latest commits on {r?.defaultBranch || "the default branch"}.</p></div></div>
              {r && r.recentCommits.length > 0 ? (
                <ul className="ac-commitlist">
                  {r.recentCommits.map((c) => (
                    <li key={c.sha}>
                      <a className="ac-commitmsg" href={c.htmlUrl} target="_blank" rel="noopener noreferrer">{c.message.split("\n")[0]}</a>
                      <span className="ac-meta">{c.authorName} · {timeAgo(c.date)} · <span className="ac-mono">{c.sha.slice(0, 7)}</span></span>
                    </li>
                  ))}
                </ul>
              ) : <p className="ac-muted">No commits loaded.</p>}
            </section>

            <section className="ac-card">
              <div className="ac-card-head"><div><h3>Recent file changes</h3><p>Files touched by the latest commits.</p></div></div>
              {r && r.recentChanges.length > 0 ? (
                <ul className="ac-changelist">
                  {r.recentChanges.slice(0, 12).map((c, i) => (
                    <li key={`${c.sha}-${c.path}-${i}`}>
                      <span className={`ac-status ac-status-${c.status}`}>{c.status}</span>
                      <span className="ac-path">{c.path}</span>
                      <span className="ac-meta"><span className="ac-add">+{c.additions}</span> <span className="ac-del">−{c.deletions}</span></span>
                    </li>
                  ))}
                </ul>
              ) : <p className="ac-muted">No recent changes available.</p>}
            </section>
          </div>

          <section className="ac-card">
            <div className="ac-card-head"><div><h3>Recent admin activity</h3><p>Security-relevant actions recorded by the server. Passwords, tokens and file contents are never logged.</p></div><button type="button" className="ac-btn ac-btn-sm" onClick={() => goTo("security")}>View all</button></div>
            {d.activity.length === 0 ? <p className="ac-muted">No admin activity recorded yet.</p> : (
              <div className="ac-tablewrap"><table className="ac-table"><thead><tr><th>When</th><th>Action</th><th>Detail</th><th>Actor IP hash</th></tr></thead><tbody>
                {d.activity.slice(0, 10).map((a, i) => <tr key={`${a.ts}-${i}`}><td title={fmtDate(a.ts)}>{timeAgo(a.ts)}</td><td><span className="ac-pill">{a.action.replace(/_/g, " ")}</span></td><td className="ac-wrap">{a.detail || "—"}</td><td className="ac-mono">{a.ip || "—"}</td></tr>)}
              </tbody></table></div>
            )}
          </section>

          {repo.pending.length > 0 && (
            <div className="ac-pending-banner">
              <span><b>{repo.pending.length}</b> change{repo.pending.length === 1 ? "" : "s"} waiting for review. Nothing has been committed yet.</span>
              <button type="button" className="ac-btn ac-btn-primary ac-btn-sm" onClick={onReview}>Review &amp; commit</button>
            </div>
          )}
          <p className="ac-footnote">Repository data is read live from GitHub through the server-side GitHub App. Admin identity, sessions and repository actions are handled by the server; <button className="ac-linkbtn" type="button" onClick={() => { onToast("info", "Use Overview → Refresh after a commit to update these figures."); }}>figures update after refresh</button>.</p>
        </>
      )}
    </div>
  );
}

function Stat({ label, value, hint, accent, small = false }: { label: string; value: string | number; hint?: string; accent: string; small?: boolean }) {
  return (
    <div className={`ac-stat ac-stat-${accent}`}>
      <p className="ac-stat-label">{label}</p>
      <p className={`ac-stat-value ${small ? "ac-stat-small" : ""}`}>{value}</p>
      {hint && <p className="ac-stat-hint">{hint}</p>}
    </div>
  );
}
