import { useCallback, useEffect, useState, type FormEvent } from "react";
import AdminContent from "../components/admin/AdminContent";
import AdminMedia from "../components/admin/AdminMedia";
import AdminOverview, { type AdminTab } from "../components/admin/AdminOverview";
import AdminRepository from "../components/admin/AdminRepository";
import AdminSeo from "../components/admin/AdminSeo";
import AdminSecurity from "../components/admin/AdminSecurity";
import { AnalyticsTab, ControlCenterTab } from "../components/admin/AdminControlCenter";
import Icon from "../components/Icon";
import { api, errorText, fmtDate } from "../lib/adminApi";
import type { RepoCommitResult } from "../lib/githubApi";
import { useRepoWorkspace } from "../lib/repoWorkspace";
import { onLink } from "../lib/router";
import { useSeo } from "../lib/seo";
import { info } from "../lib/data";
import "../styles/admin.css";
import "../styles/admin-console.css";

type Phase = "checking" | "signed_out" | "ready" | "unavailable";
type Toast = { id: number; type: "ok" | "err" | "info"; msg: string };
type ToastFn = (type: "ok" | "err" | "info", msg: string) => void;
type Banner = { type: "ok" | "err" | "info"; message: string };
type Me = {
  authenticated: boolean; configured: boolean; pending?: boolean; step?: string | null; role?: string | null;
  owner?: { login: string; name: string } | null; session?: { id: string; createdAt: number; lastSeen: number; expiresAt: number } | null;
  github?: { configured: boolean; repo: string };
};
type AuthStatus = { configured: boolean; ready: boolean; hasOwner: boolean; missing: string[]; verificationConfigured: boolean; note?: string; repository?: { fullName: string; githubConfigured: boolean }; storage?: { configured: boolean; durable: boolean } };

const TAB_META: Record<AdminTab, { label: string; icon: string; sub: string }> = {
  overview: { label: "Overview", icon: "grid", sub: "Repository status, real statistics, recent changes and quick actions" },
  repository: { label: "Repository", icon: "folder", sub: "Full file manager · browse, edit, review and commit" },
  media: { label: "Media library", icon: "image", sub: "Images, video, audio, documents and public asset URLs" },
  content: { label: "Content", icon: "layers", sub: "Profile, about, skills, projects, services, gallery, blog" },
  seo: { label: "SEO & indexing", icon: "globe", sub: "Titles, canonical origin, robots, sitemap and structured sources" },
  settings: { label: "Site settings", icon: "sliders", sub: "Appearance, motion, sections, announcements and publishing" },
  analytics: { label: "Analytics", icon: "chart", sub: "First-party aggregate traffic reports and privacy controls" },
  security: { label: "Security", icon: "shield", sub: "Sessions, login events, admin activity and scoped API keys" },
};
const NAV_GROUPS: { label: string; items: AdminTab[] }[] = [
  { label: "Workspace", items: ["overview", "repository", "media", "content", "seo"] },
  { label: "Operations", items: ["settings", "analytics", "security"] },
];
const AUTH_MESSAGES: Record<string, string> = {
  complete: "Signed in. Your GitHub identity was verified.",
  denied: "GitHub authorization was denied, expired, or the account is not the configured owner. No session was created.",
  error: "Sign-in could not be completed. Start again from the login form.",
  pending_missing: "The sign-in attempt expired or the browser lost its one-time pending cookie. Enter your password again.",
  github_error: "GitHub identity verification failed. Check the GitHub App OAuth configuration and try again.",
  owner_missing: "No owner record is configured in private storage. Run npm run admin:setup.",
  not_configured: "The admin API is not configured on this server yet.",
  oauth_config: "The OAuth redirect URI is not a secure HTTPS address. Configure GITHUB_OAUTH_REDIRECT_URI.",
};

export default function Admin() {
  useSeo({
    title: `Admin Control Panel | ${info.brand}`,
    description: "Private, server-authenticated owner console for repository, media, portfolio content, SEO and site settings.",
    path: "/admin",
    noindex: true,
  });

  const [phase, setPhase] = useState<Phase>("checking");
  const [me, setMe] = useState<Me | null>(null);
  const [appStatus, setAppStatus] = useState<AuthStatus | null>(null);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [tab, setTab] = useState<AdminTab>("overview");
  const [sideOpen, setSideOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const repo = useRepoWorkspace(phase === "ready");

  const pushToast = useCallback<ToastFn>((type, msg) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-3), { id, type, msg }]);
    window.setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 6000);
  }, []);

  const check = useCallback(async () => {
    setPhase("checking");
    const m = await api<Me>("GET", "/admin/me");
    if (m.unavailable) { setPhase("unavailable"); return; }
    setMe(m.data);
    const s = await api<AuthStatus>("GET", "/admin/auth/status");
    if (s.ok) setAppStatus(s.data);
    setPhase(m.data.authenticated ? "ready" : "signed_out");
  }, []);
  useEffect(() => { void check(); }, [check]);

  // OAuth callback status is delivered as a short-lived query marker and immediately stripped.
  useEffect(() => {
    const url = new URL(window.location.href);
    const auth = url.searchParams.get("auth");
    if (!auth) return;
    setBanner({ type: auth === "complete" ? "ok" : "err", message: AUTH_MESSAGES[auth] || AUTH_MESSAGES.error });
    url.searchParams.delete("auth");
    window.history.replaceState({}, "", url.pathname + url.search + url.hash);
  }, []);

  // API calls dispatch this event on a 401 so an expired session returns to the login panel immediately.
  useEffect(() => {
    const onUnauthorized = () => {
      setPhase((p) => {
        if (p !== "ready") return p;
        setBanner({ type: "err", message: errorText("unauthorized") });
        return "signed_out";
      });
    };
    window.addEventListener("pb-admin-unauthorized", onUnauthorized);
    return () => window.removeEventListener("pb-admin-unauthorized", onUnauthorized);
  }, []);

  const signOut = async () => {
    await api("POST", "/admin/logout", {});
    setMe((prev) => (prev ? { ...prev, authenticated: false } : prev));
    setPhase("signed_out"); setTab("overview"); setSideOpen(false); setBanner(null);
    pushToast("info", "Signed out. The server session was invalidated.");
  };

  const goFromLegacyTab = (legacy: string) => {
    const map: Record<string, AdminTab> = { control: "settings", settings: "settings", analytics: "analytics", security: "security", seo: "seo", projects: "content", content: "content", files: "repository", theme: "settings" };
    setTab(map[legacy] || "overview");
  };

  if (phase !== "ready") {
    return <AdminLogin unavailable={phase === "unavailable"} checking={phase === "checking"} me={me} status={appStatus} banner={banner} onRetry={() => void check()} />;
  }

  const openReview = () => setReviewOpen(true);
  const sessionUntil = me?.session?.expiresAt ? fmtDate(me.session.expiresAt) : null;
  const repoLabel = repo.info?.configured && repo.tree ? `${repo.branch} · ${repo.tree.commitSha.slice(0, 7)}` : repo.info?.configured ? repo.branch || "branch" : "GitHub App not configured";

  return (
    <div className="ac-app">
      {sideOpen && <div className="ac-scrim" onClick={() => setSideOpen(false)} aria-hidden="true" />}
      <aside className={`ac-sidebar ${sideOpen ? "open" : ""}`} aria-label="Owner console navigation">
        <div className="ac-brand">
          <div className="ac-brand-mark" aria-hidden="true">P</div>
          <div><p className="ac-brand-name">PROBOY<span>Owner console</span></p><p className="ac-brand-sub">shahan.is-a.dev</p></div>
          <button type="button" className="ac-iconbtn ac-sideclose" onClick={() => setSideOpen(false)} aria-label="Close navigation"><Icon name="close" className="w-4 h-4" /></button>
        </div>
        <nav className="ac-nav" aria-label="Admin sections">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              <p className="ac-nav-section">{group.label}</p>
              {group.items.map((id) => (
                <button type="button" key={id} className={`ac-navitem ${tab === id ? "active" : ""}`} onClick={() => { setTab(id); setSideOpen(false); }} aria-current={tab === id ? "page" : undefined}>
                  <Icon name={TAB_META[id].icon} className="ac-navicon" /><span>{TAB_META[id].label}</span>
                  {id === "repository" && repo.pending.length > 0 && <em className="ac-navbadge">{repo.pending.length}</em>}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <div className="ac-sidefoot">
          <div className="ac-sideuser"><span className="ac-avatar" aria-hidden="true">{(me?.owner?.name || me?.owner?.login || "O").slice(0, 1).toUpperCase()}</span><div><b>@{me?.owner?.login || "owner"}</b><em>{sessionUntil ? `Session until ${sessionUntil}` : "Owner session"}</em></div></div>
          <div className="ac-sidechip" title="Current branch and commit; press Pull latest in Repository to refresh"><Icon name="branch" className="w-3.5 h-3.5" /><span>{repoLabel}</span></div>
          <button type="button" className="ac-btn ac-btn-sm ac-signout" onClick={() => void signOut()}><Icon name="logout" className="w-4 h-4" /> Sign out</button>
          <a href="/" onClick={onLink} className="ac-sitelink">← Back to public site</a>
        </div>
      </aside>

      <div className="ac-main">
        <header className="ac-topbar">
          <div className="ac-topbar-left">
            <button type="button" className="ac-iconbtn ac-menubtn" onClick={() => setSideOpen(true)} aria-label="Open navigation"><Icon name="menu" className="w-5 h-5" /></button>
            <div><p className="ac-eyebrow">{TAB_META[tab].label}</p><h1 className="ac-topbar-title">{TAB_META[tab].sub}</h1></div>
          </div>
          <div className="ac-topbar-right">
            {repo.pending.length > 0 ? (
              <button type="button" className="ac-btn ac-btn-primary ac-btn-sm ac-pendingbtn" onClick={openReview}><span className="ac-dot" aria-hidden="true" />{repo.pending.length} pending · Review &amp; commit</button>
            ) : (
              <span className="ac-pill ac-pill-quiet">No uncommitted changes</span>
            )}
          </div>
        </header>

        <main id="admin-main" className="ac-content" tabIndex={-1}>
          {banner && (
            <div className={`ac-alert ${banner.type === "ok" ? "ac-alert-info" : "ac-alert-warn"}`} role="status">
              <p>{banner.message}</p><button type="button" className="ac-btn ac-btn-xs ac-btn-ghost" onClick={() => setBanner(null)}>Dismiss</button>
            </div>
          )}
          {tab === "overview" && <AdminOverview repo={repo} goTo={setTab} onToast={pushToast} onReview={openReview} />}
          {tab === "repository" && <AdminRepository repo={repo} toast={pushToast} onReview={openReview} />}
          {tab === "media" && <AdminMedia repo={repo} toast={pushToast} onReview={openReview} onNavigate={(t) => setTab(t === "repository" ? "repository" : "overview")} />}
          {tab === "content" && <AdminContent repo={repo} toast={pushToast} onReview={openReview} />}
          {tab === "seo" && <AdminSeo repo={repo} toast={pushToast} onReview={openReview} />}
          {tab === "settings" && <div className="ac-embed"><div className="ac-embedhead"><h2>Site settings &amp; appearance</h2><p>Runtime settings for the public site, stored in your private server infrastructure and published separately from repository commits.</p></div><ControlCenterTab onToast={pushToast} goTo={goFromLegacyTab} /></div>}
          {tab === "analytics" && <div className="ac-embed"><div className="ac-embedhead"><h2>First-party analytics</h2><p>Aggregate, privacy-first traffic reports. Analytics is OFF until you enable it in the controls below.</p></div><AnalyticsTab onToast={pushToast} goTo={goFromLegacyTab} /></div>}
          {tab === "security" && <AdminSecurity toast={pushToast} />}
        </main>
      </div>

      <div className="ac-toasts" aria-live="polite" aria-atomic="false">
        {toasts.map((t) => <div key={t.id} className={`ac-toast ac-toast-${t.type}`} role={t.type === "err" ? "alert" : "status"}><span>{t.msg}</span><button type="button" onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))} aria-label="Dismiss notification">×</button></div>)}
      </div>

      {reviewOpen && <ReviewCommitModal repo={repo} onClose={() => setReviewOpen(false)} onDone={(res) => { pushToast("ok", res.backup ? `Committed ${res.sha.slice(0, 7)} on ${res.branch} (${res.changedCount} files; backup ${res.backup.name}).` : `Committed ${res.sha.slice(0, 7)} on ${res.branch} (${res.changedCount} file${res.changedCount === 1 ? "" : "s"} changed).`); }} />}
    </div>
  );
}

/* ====================================================================== login */
function AdminLogin({ unavailable, checking, me, status, banner, onRetry }: { unavailable: boolean; checking: boolean; me: Me | null; status: AuthStatus | null; banner: Banner | null; onRetry: () => void }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const configured = Boolean(status?.configured ?? me?.configured);
  const missing = status?.missing || [];
  const pending = Boolean(me?.pending) && configured;
  const ownerMissing = status ? status.hasOwner === false : false;
  const oauthMissing = missing.includes("GITHUB_CLIENT_ID") || missing.includes("GITHUB_CLIENT_SECRET");
  const storageMissing = missing.some((m) => m.startsWith("UPSTASH") || m.startsWith("KV_REST") || m.startsWith("PROBOY_KV"));
  const secretMissing = missing.includes("SESSION_SECRET");

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr("");
    if (!configured) return;
    setBusy(true);
    const r = await api("POST", "/admin/auth/login", { githubUsername: username, password });
    if (!r.unavailable && r.ok && r.data?.next === "github") {
      // Step 2 is a full-page redirect to GitHub. No token is put in a URL by this app.
      window.location.assign(r.data.startUrl || "/api/admin/auth/github/start");
      return;
    }
    setBusy(false); setPassword("");
    setErr(r.unavailable ? errorText("api_unavailable") : errorText(r.data?.error, r.data?.message));
  };

  const continueGitHub = () => window.location.assign("/api/admin/auth/github/start");

  return (
    <div className="ac-login-shell">
      <div className="ac-login-art">
        <a href="/" onClick={onLink} className="ac-login-brand"><span className="ac-brand-mark">P</span><span><b>PROBOY</b><em>Owner console</em></span></a>
        <p className="ac-eyebrow">Private administration</p>
        <h1>One owner.<br />Two locks.<br /><span>No shortcuts.</span></h1>
        <p className="ac-login-lead">A server-side console for the actual portfolio repository. Your admin password is checked against an Argon2id hash; your GitHub account is verified separately with GitHub App OAuth. Access is granted only when both match the owner record.</p>
        <ul className="ac-login-facts">
          <li><Icon name="lock" className="w-4 h-4" /><span><b>Argon2id</b> password hash in private server storage — never an environment variable, never localStorage.</span></li>
          <li><Icon name="github" className="w-4 h-4" /><span><b>GitHub App OAuth</b> with a stable numeric account ID check, not just a typed username.</span></li>
          <li><Icon name="shield" className="w-4 h-4" /><span><b>HttpOnly, Secure, SameSite=Strict</b> session cookie; 30-minute idle timeout, 8-hour absolute expiry, server-side revocation.</span></li>
          <li><Icon name="key" className="w-4 h-4" /><span>Rate limiting, CSRF protection, epoch session invalidation, and encrypted audit logs without passwords, tokens or file contents.</span></li>
        </ul>
        <p className="ac-login-artfoot">Official site <code>https://shahan.is-a.dev</code> · repository <code>proboy315/prroboy</code></p>
      </div>

      <div className="ac-login-panel">
        <div className="ac-login-card">
          <p className="ac-eyebrow">Owner sign-in</p>
          <h2>Open the owner console</h2>
          <ol className="ac-steps" aria-label="Sign-in steps">
            <li className={pending ? "done" : "active"}><b>1</b><span>Admin password</span><em>{pending ? "verified" : "required"}</em></li>
            <li className={pending ? "active" : ""}><b>2</b><span>GitHub identity</span><em>{pending ? "next" : "required"}</em></li>
            <li><b>3</b><span>Owner session</span><em>HttpOnly cookie</em></li>
          </ol>

          {banner && <div className={`ac-alert ${banner.type === "ok" ? "ac-alert-info" : "ac-alert-warn"}`} role="status"><p>{banner.message}</p></div>}

          {unavailable ? (
            <div className="ac-alert ac-alert-error" role="alert">
              <strong>The admin API is not reachable from this preview.</strong>
              <p>{errorText("api_unavailable")}</p>
              <p>The sign-in flow needs the serverless functions at <code>/api/*</code>. On Vercel or Netlify they are deployed from this repository; a purely static preview has no API, so authentication correctly fails closed here.</p>
              <button type="button" className="ac-btn ac-btn-sm" onClick={onRetry}>Try again</button>
            </div>
          ) : checking ? (
            <div className="ac-empty"><span className="ac-spinner" aria-hidden="true" /> Checking server session…</div>
          ) : !configured ? (
            <div className="ac-alert ac-alert-warn">
              <strong>Server-side owner login is not fully configured yet.</strong>
              <p>Nothing can sign in until these server requirements are satisfied. Values are never shown here; only missing variable names are listed.</p>
              {ownerMissing && <p><b>Owner record missing.</b> Run <code>npm run admin:setup</code> locally with your Upstash credentials. It resolves your GitHub account, stores only an Argon2id hash and advances the security epoch.</p>}
              {secretMissing && <p><code>SESSION_SECRET</code> is missing or shorter than 32 characters.</p>}
              {oauthMissing && <p>GitHub identity verification credentials are missing (<code>GITHUB_CLIENT_ID</code>, <code>GITHUB_CLIENT_SECRET</code>).</p>}
              {storageMissing && <p>Private storage is missing (<code>UPSTASH_REDIS_REST_URL</code>, <code>UPSTASH_REDIS_REST_TOKEN</code>).</p>}
              {missing.length > 0 && <div className="ac-chiplist">{missing.map((m) => <code key={m}>{m}</code>)}</div>}
              <p className="ac-muted">Follow <code>docs/ADMIN.md</code> / <code>.env.example</code>, redeploy, then reload this page. No admin password or GitHub token belongs in environment variables.</p>
              <button type="button" className="ac-btn ac-btn-sm" onClick={onRetry}>Check again</button>
            </div>
          ) : (
            <>
              {pending && (
                <div className="ac-alert ac-alert-info">
                  <strong>Password verified. GitHub is the remaining step.</strong>
                  <p>Continue to GitHub and authorize the GitHub App as the configured owner account. The short-lived GitHub token is used once on the server for identity and is never stored or sent to this page.</p>
                  <button type="button" className="ac-btn ac-btn-primary" onClick={continueGitHub}>Continue with GitHub →</button>
                </div>
              )}
              <form className="ac-login-form" onSubmit={submit} autoComplete="off">
                <label className="ac-field"><span>GitHub username</span><input className="ac-input ac-mono" name="github-owner" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="your configured GitHub account" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="off" required disabled={busy || pending} /></label>
                <label className="ac-field"><span>Admin password</span>
                  <span className="ac-passwordrow"><input className="ac-input" name="admin-passphrase" type={show ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="your private admin password" autoComplete="new-password" spellCheck={false} required disabled={busy || pending} /><button type="button" className="ac-btn ac-btn-sm" onClick={() => setShow((v) => !v)} aria-label={show ? "Hide password" : "Show password"}>{show ? "Hide" : "Show"}</button></span>
                </label>
                {err && <p className="ac-error" role="alert">{err}</p>}
                <button type="submit" className="ac-btn ac-btn-primary ac-btn-block" disabled={busy || pending || !username.trim() || !password}>{busy ? "Verifying password…" : "Verify password → GitHub"}</button>
                {pending && <p className="ac-fieldhint">Starting again replaces the pending one-time sign-in attempt.</p>}
                <p className="ac-fieldhint">Step 1 is verified on the server with Argon2id. Only your configured GitHub account passes step 2. If you are not the owner, stop here.</p>
              </form>
              <p className="ac-login-small">No credentials are saved in this browser. Closing the page does not leave a usable login behind; sessions expire after 30 minutes idle (8 hours maximum) or when revoked.</p>
            </>
          )}

          <div className="ac-login-foot"><a href="/" onClick={onLink}>← Back to public site</a><a href="/privacy" onClick={onLink}>Privacy</a></div>
        </div>
      </div>
    </div>
  );
}

/* ====================================================================== review + commit */
function ReviewCommitModal({ repo, onClose, onDone }: { repo: ReturnType<typeof useRepoWorkspace>; onClose: () => void; onDone: (res: RepoCommitResult) => void }) {
  const [message, setMessage] = useState("");
  const [bulk, setBulk] = useState("");
  const [understandDelete, setUnderstandDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = repo.pending;
  const files = (repo.tree?.entries || []).filter((e) => e.type === "file");
  const filesUnder = (p: string) => files.filter((f) => f.path === p || f.path.startsWith(p + "/")).length;
  const hasDeletes = pending.some((op) => op.op === "delete");
  const needsBulk = pending.some((op) => op.op === "delete" && filesUnder(op.path) > 25);
  const totalDeletes = pending.reduce((n, op) => (op.op === "delete" ? n + Math.max(1, filesUnder(op.path)) : n), 0);
  const willBackup = hasDeletes || pending.length > 8;

  const label = (op: (typeof pending)[number]) => (op.op === "move" || op.op === "copy" ? `${op.from} → ${op.to}` : op.path);

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setError("");
    if (message.trim().length < 3) { setError("Enter a commit message (at least 3 characters)."); return; }
    if (hasDeletes && !understandDelete) { setError("Confirm that you understand this commit deletes files."); return; }
    if (needsBulk && bulk.trim() !== "DELETE") { setError("Type DELETE to confirm this bulk deletion."); return; }
    setBusy(true);
    try {
      const res = await repo.commit(message.trim(), needsBulk ? { bulkConfirm: "DELETE" } : undefined);
      onDone(res); onClose();
    } catch (e) { setError(e instanceof Error ? e.message : "The commit failed."); }
    finally { setBusy(false); }
  };

  return (
    <div className="ac-modal-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div className="ac-modal ac-modal-wide" role="dialog" aria-modal="true" aria-labelledby="ac-review-title">
        <div className="ac-modal-head">
          <div><p className="ac-eyebrow">Reviewed GitHub commit</p><h3 id="ac-review-title">Review {pending.length} pending change{pending.length === 1 ? "" : "s"}</h3><p>Target: <code>{repo.info?.fullName || "proboy315/prroboy"}</code> · branch <code>{repo.branch}</code> · base commit <code>{repo.tree?.commitSha.slice(0, 7)}</code></p></div>
          <button type="button" className="ac-iconbtn" onClick={onClose} disabled={busy} aria-label="Close review">×</button>
        </div>
        <form className="ac-modal-body" onSubmit={submit}>
          <div className="ac-alert ac-alert-warn"><strong>Nothing is written until you press the commit button.</strong><p>The server re-checks the base commit and every expected blob SHA. If the branch moved since this tree was loaded, the commit is rejected with a conflict instead of overwriting newer work. All operations below are applied in one atomic GitHub commit.</p></div>
          <ul className="ac-reviewlist">
            {pending.map((op) => (
              <li key={op.id}>
                <span className={`ac-pill ${op.op === "delete" ? "ac-pill-danger" : op.op === "move" || op.op === "copy" ? "ac-pill-blue" : "ac-pill-violet"}`}>{op.op === "write" ? (op.upload ? "upload" : op.expectedSha === null ? "new file" : "edit") : op.op}</span>
                <code>{label(op)}</code>
                {op.op === "write" && op.expectedSha && <span className="ac-meta">replaces blob {op.expectedSha.slice(0, 7)}</span>}
                {op.op === "delete" && filesUnder(op.path) > 0 && <span className="ac-meta">{filesUnder(op.path)} file{filesUnder(op.path) === 1 ? "" : "s"} matched</span>}
              </li>
            ))}
          </ul>
          {repo.tree?.truncated && <div className="ac-alert ac-alert-error"><p>The branch tree was truncated by GitHub, so these operations cannot be committed safely. The server refuses to create the commit.</p></div>}
          <div className="ac-reviewmeta">
            <span><b>{pending.length}</b> operation{pending.length === 1 ? "" : "s"}</span>
            {totalDeletes > 0 && <span><b>{totalDeletes}</b> file deletion{totalDeletes === 1 ? "" : "s"}</span>}
            <span>Backup snapshot: <b>{willBackup ? "will be created automatically" : "previous Git commit is the recovery point"}</b></span>
          </div>
          {hasDeletes && (
            <div className="ac-dangerbox">
              <p><b>Deletion confirmation.</b> A backup branch pointing at <code>{repo.tree?.commitSha.slice(0, 7)}</code> is created before this commit, and it is never auto-deleted. The deleted files remain recoverable from Git history and that snapshot.</p>
              <label className="ac-check"><input type="checkbox" checked={understandDelete} onChange={(e) => setUnderstandDelete(e.target.checked)} /><span>I understand this commit deletes {totalDeletes} file{totalDeletes === 1 ? "" : "s"} and that the backup snapshot is the recovery point.</span></label>
            </div>
          )}
          {needsBulk && (
            <label className="ac-field"><span>Bulk deletion guard — type <code>DELETE</code> to allow deleting folders with more than 25 files</span><input className="ac-input ac-mono" value={bulk} onChange={(e) => setBulk(e.target.value)} placeholder="DELETE" autoComplete="off" spellCheck={false} /></label>
          )}
          <label className="ac-field"><span>Commit message<span className="ac-required" aria-hidden="true"> *</span></span><textarea className="ac-input ac-textarea" rows={3} value={message} onChange={(e) => setMessage(e.target.value)} placeholder={`Describe what changed and why (e.g. “Update projects section with reviewed content”)`} autoComplete="off" required /></label>
          {error && <div className="ac-alert ac-alert-error" role="alert"><p>{error}</p>{/conflict|Pull latest|changed/i.test(error) && <p className="ac-muted">Close this dialog, use <b>Pull latest</b> on the branch, then reapply your changes. Pending operations are still in the queue and have not been committed.</p>}</div>}
          <div className="ac-modal-actions">
            <button type="button" className="ac-btn" onClick={onClose} disabled={busy}>Keep editing</button>
            <button type="submit" className="ac-btn ac-btn-primary" disabled={busy || pending.length === 0 || !message.trim()}>{busy ? "Committing to GitHub…" : `Commit ${pending.length} change${pending.length === 1 ? "" : "s"}`}</button>
          </div>
          <p className="ac-modal-foot">Authorship: the commit is created through the repository-scoped GitHub App installation. Write access is limited to Contents (+ Metadata read). Your admin password and GitHub OAuth token are never part of a commit or its message.</p>
        </form>
      </div>
    </div>
  );
}
