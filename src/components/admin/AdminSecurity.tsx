import { useCallback, useEffect, useMemo, useState } from "react";
import { api, errorText, fmtDate, timeAgo } from "../../lib/adminApi";
import type { ToastFn } from "./ui";

type Session = { id: string; current: boolean; githubLogin: string; createdAt: number; lastSeen: number; expiresAt: number; userAgent: string; ip: string };
type AuthEvent = { ts: number; type: string; label: string; detail: string; ip: string; ua: string };
type AuditEntry = { ts: number; action: string; detail: string; ip: string };
type ApiKey = { id: string; name: string; scopes: string[]; createdAt: number; expiresAt: number; revoked: boolean; preview: string };

const EVENT_LABEL: Record<string, string> = {
  login_ok: "Signed in", login_failed: "Failed sign-in", password_verified: "Password verified", login_rate_limited: "Rate limited", logout: "Signed out", logout_all: "All sessions ended",
  session_revoked: "Session revoked", github_denied: "GitHub account denied", github_verification_failed: "GitHub verification failed",
};

export default function AdminSecurity({ toast }: { toast: ToastFn }) {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [events, setEvents] = useState<AuthEvent[]>([]);
  const [activity, setActivity] = useState<AuditEntry[]>([]);
  const [keys, setKeys] = useState<ApiKey[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [keyName, setKeyName] = useState("Analytics report bot");
  const [keyDays, setKeyDays] = useState(90);
  const [secret, setSecret] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    const [s, e, a, k] = await Promise.all([api("GET", "/admin/sessions"), api("GET", "/admin/auth/events"), api("GET", "/admin/activity"), api("GET", "/admin/keys")]);
    if (s.unavailable || e.unavailable) { setError(errorText("api_unavailable")); setLoading(false); return; }
    if (s.status === 401 || e.status === 401) { setError(errorText("unauthorized")); setLoading(false); return; }
    if (s.ok) setSessions(s.data.sessions || []); if (e.ok) setEvents(e.data.events || []); if (a.ok) setActivity(a.data.entries || []); if (k.ok) setKeys(k.data.keys || []);
    if (!s.ok) setError(errorText(s.data?.error, s.data?.message));
    setLoading(false);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const q = query.trim().toLowerCase();
  const filteredEvents = useMemo(() => events.filter((e) => !q || `${e.type} ${e.label} ${e.detail} ${e.ua} ${e.ip}`.toLowerCase().includes(q)), [events, q]);
  const filteredActivity = useMemo(() => activity.filter((a) => !q || `${a.action} ${a.detail} ${a.ip}`.toLowerCase().includes(q)), [activity, q]);
  const filteredKeys = useMemo(() => keys.filter((k) => !q || `${k.name} ${k.scopes.join(" ")} ${k.preview}`.toLowerCase().includes(q)), [keys, q]);

  const revoke = async (s: Session) => {
    if (!window.confirm(s.current ? "Revoke your current session? You will be signed out immediately." : `Revoke the session from ${s.userAgent} (${s.ip})?`)) return;
    setBusy(true);
    const r = await api("DELETE", `/admin/sessions/${encodeURIComponent(s.id)}`);
    setBusy(false);
    if (!r.ok) { toast("err", errorText(r.data?.error, r.data?.message)); return; }
    if (s.current || r.data?.signedOut) { window.location.assign("/admin"); return; }
    toast("ok", "Session revoked.");
    await load();
  };

  const logoutAll = async () => {
    if (!window.confirm("Sign out every session, including this one? All admin sessions and trusted browser state for this console will be invalidated.")) return;
    setBusy(true);
    const r = await api("POST", "/admin/logout-all", {});
    setBusy(false);
    if (!r.ok) { toast("err", errorText(r.data?.error, r.data?.message)); return; }
    window.location.assign("/admin");
  };

  const createKey = async () => {
    if (!keyName.trim()) { toast("err", "Enter a name for the key."); return; }
    setBusy(true);
    const r = await api("POST", "/admin/keys", { name: keyName.trim(), scopes: ["analytics:read"], expiresInDays: keyDays });
    setBusy(false);
    if (!r.ok) { toast("err", errorText(r.data?.error, r.data?.message)); return; }
    setSecret(r.data.secret || ""); toast("ok", "Scoped key created. Copy it now — it will not be shown again.");
    await load();
  };
  const rotateKey = async (k: ApiKey) => {
    if (!window.confirm(`Rotate “${k.name}”? The old secret stops working immediately.`)) return;
    setBusy(true); const r = await api("POST", `/admin/keys/${encodeURIComponent(k.id)}/rotate`, {}); setBusy(false);
    if (!r.ok) { toast("err", errorText(r.data?.error, r.data?.message)); return; }
    setSecret(r.data.secret || ""); toast("ok", "Key rotated. The previous secret no longer works.");
  };
  const revokeKey = async (k: ApiKey) => {
    if (!window.confirm(`Revoke “${k.name}”? Any bot using it will stop reading analytics.`)) return;
    setBusy(true); const r = await api("DELETE", `/admin/keys/${encodeURIComponent(k.id)}`); setBusy(false);
    if (!r.ok) { toast("err", errorText(r.data?.error, r.data?.message)); return; }
    toast("ok", "Key revoked."); await load();
  };
  const copy = async (value: string, label: string) => {
    try { await navigator.clipboard.writeText(value); toast("ok", `${label} copied.`); }
    catch { window.prompt(`Copy ${label}:`, value); }
  };

  return (
    <div className="ac-tab">
      <header className="ac-pagehead">
        <div><p className="ac-eyebrow">Access &amp; audit</p><h2>Sessions and security</h2><p>Server-enforced sessions, login history, repository activity and scoped analytics keys. Passwords, OAuth tokens, session tokens and file contents are never written to these logs.</p></div>
        <div className="ac-actions"><button type="button" className="ac-btn" onClick={() => void load()} disabled={loading}>{loading ? "Loading…" : "Refresh"}</button><button type="button" className="ac-btn ac-btn-danger" onClick={() => void logoutAll()} disabled={busy}>Sign out all sessions</button></div>
      </header>

      <div className="ac-alert ac-alert-info">
        <strong>Authentication architecture</strong>
        <p>Argon2id password hash stored only in private server storage · GitHub identity checked by GitHub App OAuth against the stored numeric account ID and login · host-prefixed HttpOnly, Secure, SameSite=Strict session cookie · 30-minute idle timeout and 8-hour absolute expiry · Origin + custom-header CSRF checks · per-IP/account/global login throttling · sessions invalidated by epoch on logout-all or setup rotation.</p>
      </div>

      {error && <div className="ac-alert ac-alert-error" role="alert"><strong>Security data could not be loaded.</strong><p>{error}</p><button type="button" className="ac-btn ac-btn-sm" onClick={() => void load()}>Retry</button></div>}

      <div className="ac-toolbar">
        <label className="ac-search"><span className="sr-only">Search security data</span><input className="ac-input" type="search" placeholder="Search sessions, events, activity, keys…" value={query} onChange={(e) => setQuery(e.target.value)} /></label>
        <span className="ac-muted">{sessions.length} active session{sessions.length === 1 ? "" : "s"} · {events.length} security events · {activity.length} activity entries</span>
      </div>

      <section className="ac-card">
        <div className="ac-card-head"><div><h3>Active sessions</h3><p>Only a SHA-256 hash of each random session token is stored server-side; the token itself exists only in your HttpOnly cookie.</p></div></div>
        {loading ? <div className="ac-empty"><span className="ac-spinner" aria-hidden="true" /> Loading sessions…</div> : sessions.length === 0 ? <p className="ac-muted">No active sessions.</p> : (
          <div className="ac-tablewrap"><table className="ac-table"><thead><tr><th>Device / browser</th><th>GitHub owner</th><th>Signed in</th><th>Last seen</th><th>Expires</th><th>IP hash</th><th /></tr></thead><tbody>
            {sessions.map((s) => (
              <tr key={s.id}>
                <td>{s.userAgent}{s.current && <span className="ac-pill ac-pill-green ac-ml">This session</span>}</td>
                <td>@{s.githubLogin}</td><td title={fmtDate(s.createdAt)}>{timeAgo(s.createdAt)}</td><td title={fmtDate(s.lastSeen)}>{timeAgo(s.lastSeen)}</td><td>{fmtDate(s.expiresAt)}</td><td className="ac-mono">{s.ip || "—"}</td>
                <td className="ac-actionscell"><button type="button" className="ac-btn ac-btn-xs ac-btn-ghost ac-btn-danger" onClick={() => void revoke(s)} disabled={busy}>Revoke</button></td>
              </tr>
            ))}
          </tbody></table></div>
        )}
      </section>

      <div className="ac-grid2">
        <section className="ac-card">
          <div className="ac-card-head"><div><h3>Login &amp; security events</h3><p>Successful sign-ins, failed attempts, GitHub denials, rate limits, logouts and revocations.</p></div></div>
          {filteredEvents.length === 0 ? <p className="ac-muted">No matching security events.</p> : (
            <div className="ac-tablewrap"><table className="ac-table"><thead><tr><th>When</th><th>Event</th><th>Detail</th></tr></thead><tbody>
              {filteredEvents.slice(0, 60).map((e, i) => (
                <tr key={`${e.ts}-${i}`}><td title={fmtDate(e.ts)}>{timeAgo(e.ts)}</td><td><span className={`ac-pill ${e.type === "login_ok" ? "ac-pill-green" : /failed|denied|rate_limited/.test(e.type) ? "ac-pill-danger" : ""}`}>{EVENT_LABEL[e.type] || e.type.replace(/_/g, " ")}</span><div className="ac-meta">{e.label}{e.ua ? ` · ${e.ua}` : ""}</div></td><td className="ac-wrap">{e.detail || "—"}</td></tr>
              ))}
            </tbody></table></div>
          )}
        </section>

        <section className="ac-card">
          <div className="ac-card-head"><div><h3>Admin &amp; repository activity</h3><p>Owner-session actions such as commits, uploads, SEO/source edits and settings publishes.</p></div></div>
          {filteredActivity.length === 0 ? <p className="ac-muted">No matching activity.</p> : (
            <div className="ac-tablewrap"><table className="ac-table"><thead><tr><th>When</th><th>Action</th><th>Detail</th></tr></thead><tbody>
              {filteredActivity.slice(0, 60).map((a, i) => (
                <tr key={`${a.ts}-${i}`}><td title={fmtDate(a.ts)}>{timeAgo(a.ts)}</td><td><span className="ac-pill">{a.action.replace(/_/g, " ")}</span></td><td className="ac-wrap ac-mono">{a.detail || "—"}</td></tr>
              ))}
            </tbody></table></div>
          )}
        </section>
      </div>

      <section className="ac-card">
        <div className="ac-card-head"><div><h3>Scoped analytics keys</h3><p>Read-only, expiring, revocable credentials for your own bots (<code>GET /api/analytics/summary</code>). A key cannot read admin settings, sessions or repository files.</p></div></div>
        <div className="ac-toolbar ac-toolbar-flush">
          <label className="ac-field ac-grow"><span>Key name</span><input className="ac-input" value={keyName} maxLength={60} onChange={(e) => setKeyName(e.target.value)} /></label>
          <label className="ac-field"><span>Expires after</span><select className="ac-input" value={keyDays} onChange={(e) => setKeyDays(Number(e.target.value))}><option value={30}>30 days</option><option value={90}>90 days</option><option value={180}>180 days</option><option value={365}>365 days</option></select></label>
          <button type="button" className="ac-btn ac-btn-primary" onClick={() => void createKey()} disabled={busy}>Create read-only key</button>
        </div>
        {secret && (
          <div className="ac-secretbox" role="status">
            <b>Copy this secret now — it is shown only once.</b>
            <code>{secret}</code>
            <div className="ac-actions"><button type="button" className="ac-btn ac-btn-sm" onClick={() => void copy(secret, "API key")}>Copy secret</button><button type="button" className="ac-btn ac-btn-sm ac-btn-ghost" onClick={() => setSecret("")}>Hide</button></div>
          </div>
        )}
        {filteredKeys.length > 0 && (
          <div className="ac-tablewrap"><table className="ac-table"><thead><tr><th>Name</th><th>Scope</th><th>Created</th><th>Expires</th><th>Status</th><th /></tr></thead><tbody>
            {filteredKeys.map((k) => (
              <tr key={k.id}><td>{k.name}</td><td><code>{k.scopes.join(", ")}</code></td><td>{fmtDate(k.createdAt)}</td><td>{fmtDate(k.expiresAt)}</td><td>{k.revoked ? "revoked" : k.expiresAt < Date.now() ? "expired" : "active"}</td>
                <td className="ac-actionscell">{!k.revoked && <><button type="button" className="ac-btn ac-btn-xs ac-btn-ghost" onClick={() => void rotateKey(k)} disabled={busy}>Rotate</button><button type="button" className="ac-btn ac-btn-xs ac-btn-ghost ac-btn-danger" onClick={() => void revokeKey(k)} disabled={busy}>Revoke</button></>}</td></tr>
            ))}
          </tbody></table></div>
        )}
        <p className="ac-footnote">Send these keys only from a server or bot using <code>Authorization: Bearer …</code>. Never place them in public HTML or a <code>VITE_</code> variable.</p>
      </section>
    </div>
  );
}
