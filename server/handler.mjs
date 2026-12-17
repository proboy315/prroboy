// Platform-neutral API for the PROBOY owner console: (Request, ctx) => Response.
// Wrappers: api/[...path].mjs (Vercel), netlify/functions/api.mjs (Netlify), worker/index.mjs (Cloudflare).
//
// Public:          GET /health, GET /site-config, POST /collect, GET /admin/auth/status, GET /admin/me
// Auth:            POST /admin/auth/login  ->  GET /admin/auth/github/start  ->  GitHub  ->
//                  GET /admin/auth/github/callback (sets an HttpOnly session cookie)
// Owner session:   GET /admin/dashboard|status|activity|sessions|audit
//                  POST /admin/logout|logout-all|repo/commit|repo/backup|analytics/enabled|analytics/clear
//                  GET/PUT/POST /admin/config[/publish|/revert|/reset|/discard]
//                  GET/POST/DELETE /admin/keys[/:id[/rotate]]
//                  GET /admin/repo/{info,branches,tree,file,commits,backups,file/:sha?}
// Scoped bot key:  GET /api/analytics/summary  (Authorization: Bearer pbk_...)
import {
  decryptJson, deriveKey, encryptJson, hmac, isSecureRequest, json, parseCookies, randomId, randomToken,
  safeEqual, serializeCookie, sha256, today,
} from "./lib.mjs";
import { createStore } from "./store.mjs";
import { clearAll, collect, exportAll, summarize } from "./analytics.mjs";
import { DEFAULT_CONFIG, publicConfig, sanitizeConfig } from "../shared/siteConfig.mjs";
import {
  authEnv, buildGitHubAuthorizeUrl, browserLabel, exchangeGitHubCode, fetchGitHubIdentity, identityAllowed,
  normalizeGithubLogin, SESSION_ABSOLUTE_MS, SESSION_IDLE_MS, PENDING_TTL_SEC, LOGIN_WINDOW_SEC, LOGIN_IP_MAX,
  LOGIN_ACCOUNT_MAX, LOGIN_GLOBAL_MAX, validateOwnerRecord, verifyAdminPassword, OAuthError,
} from "./auth.mjs";
import {
  BACKUP_PREFIX, DEFAULT_BRANCH, OFFICIAL_SITE, REPO_FULL, RepoError, createGitHub, repoEnv,
} from "./github.mjs";

export const SCOPES = ["analytics:read"];
const PENDING_COOKIE_PATH = "/api/admin/auth";
const SESSION_INDEX = "auth:sessions";
const runtimeEnv = () => (typeof process !== "undefined" && process.env ? process.env : {});
const reason = (value) => String(value || "").replace(/[^a-z0-9_]/gi, "").slice(0, 40);

export function createHandler({ env = runtimeEnv(), store: injected, fetchImpl } = {}) {
  const store = injected === undefined ? createStore(env) : injected;
  const secret = String(env.SESSION_SECRET || "");
  const secretOk = secret.length >= 32;
  const encKey = secretOk ? deriveKey(env.DATA_ENCRYPTION_KEY || secret, "records") : null;
  const auth = authEnv(env);
  const repoCfg = repoEnv(env);
  const github = createGitHub(env, fetchImpl ? { fetchImpl } : {});
  let cfgCache = { at: 0, cfg: null, meta: { version: 0, publishedAt: null } };

  /* ------------------------------------------------------------------ storage helpers */
  const readJson = async (key, fallback) => { try { const v = await store.get(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; } };
  const writeJson = (key, value, ttl) => store.set(key, JSON.stringify(value), ttl);
  const readEnc = async (key, fallback) => (encKey ? decryptJson(encKey, store ? await store.get(key) : null) ?? fallback : fallback);
  const writeEnc = (key, value) => store.set(key, encryptJson(encKey, value));
  const runtimeIp = (request) => clientIpSafe(request);
  const ipHashOf = (request) => sha256(`${runtimeIp(request)}|${secret || "unconfigured"}`).slice(0, 16);

  const cleanDetail = (value) => String(value ?? "").replace(/[\r\n\t]+/g, " ").slice(0, 300);

  async function audit(request, action, detail = "") {
    if (!store || !encKey) return;
    try {
      const list = await readEnc("audit", []);
      list.unshift({ ts: Date.now(), action: String(action).slice(0, 60), detail: cleanDetail(detail), ip: ipHashOf(request) });
      await writeEnc("audit", list.slice(0, 500));
    } catch { /* auditing must not break requests */ }
  }

  async function authEvent(request, type, label = "", detail = "") {
    if (!store || !encKey) return;
    try {
      const list = await readEnc("auth:events", []);
      list.unshift({ ts: Date.now(), type: String(type).slice(0, 50), label: cleanDetail(label), detail: cleanDetail(detail), ip: ipHashOf(request), ua: browserLabel(request) });
      await writeEnc("auth:events", list.slice(0, 300));
    } catch { /* never break login because the event log is unavailable */ }
  }

  async function publishedConfig(force = false) {
    if (!force && cfgCache.cfg && Date.now() - cfgCache.at < 10_000) return cfgCache.cfg;
    const stored = store ? await readJson("cfg:published", null) : null;
    const cfg = sanitizeConfig(stored?.config ?? DEFAULT_CONFIG);
    cfgCache = { at: Date.now(), cfg, meta: stored ? { version: stored.version, publishedAt: stored.publishedAt } : { version: 0, publishedAt: null } };
    return cfg;
  }

  /* ------------------------------------------------------------------ cookies + request guards */
  const cookieNames = (request) => {
    const secure = isSecureRequest(request);
    return { secure, session: secure ? "__Host-pb_admin" : "pb_admin", pending: "pb_pending" };
  };
  const UA = (request) => browserLabel(request);

  function publicOrigin(request) {
    try {
      const h = request.headers;
      const proto = (h.get("x-forwarded-proto") || new URL(request.url).protocol.replace(":", "")).split(",")[0].trim();
      const host = (h.get("x-forwarded-host") || h.get("host") || new URL(request.url).host).split(",")[0].trim();
      return `${proto === "https" ? "https" : "http"}://${host}`;
    } catch { return "https://shahan.is-a.dev"; }
  }

  function sameOrigin(request) {
    try {
      const origin = new URL(request.headers.get("origin") || "");
      const allowed = new Set([publicOrigin(request), new URL(request.url).origin]);
      if (allowed.has(origin.origin)) return true;
      // Host-scoped legacy redirect: only the official host serves the admin.
      return origin.host === (request.headers.get("host") || "");
    } catch { return false; }
  }

  /** CSRF: same-origin + a custom header that simple cross-site HTML forms cannot set. */
  function csrfOk(request) {
    return sameOrigin(request) && request.headers.get("x-pb-admin") === "1" && (!request.headers.get("sec-fetch-site") || ["same-origin", "same-site", "none"].includes(request.headers.get("sec-fetch-site")));
  }

  function redirect(location, cookies = []) {
    const headers = new Headers({ Location: location, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff" });
    for (const c of cookies) headers.append("Set-Cookie", c);
    return new Response(null, { status: 302, headers });
  }
  const adminRedirect = (request, key, cookies = []) => redirect(`${publicOrigin(request)}/admin?auth=${encodeURIComponent(reason(key))}`, cookies);
  const err = (status, code, message, extra = {}) => json({ ok: false, error: code, ...(message ? { message } : {}), ...extra }, status);

  /* ------------------------------------------------------------------ owner + auth */
  async function readOwner() {
    if (!store) return null;
    try { return validateOwnerRecord(JSON.parse((await store.get("admin:owner")) || "null")); } catch { return null; }
  }

  async function currentEpoch() {
    const n = Number(await store.get("auth:epoch"));
    return Number.isFinite(n) && n > 0 ? n : 0;
  }

  async function getPending(request) {
    if (!store || !secretOk) return null;
    const { pending } = cookieNames(request);
    const token = parseCookies(request.headers.get("cookie"))[pending];
    if (!token) return null;
    const hash = sha256(token);
    const rec = await readJson(`auth:pending:${hash}`, null);
    if (!rec || Number(rec.epoch) !== (await currentEpoch()) || Date.now() - Number(rec.createdAt || 0) > PENDING_TTL_SEC * 1000) return null;
    return { hash, token, rec };
  }

  async function issueSession(request, owner) {
    const token = randomToken(32);
    const tokenHash = sha256(token);
    const now = Date.now();
    const epoch = await currentEpoch();
    const rec = {
      sid: randomId().replace(/[_-]/g, "x"), adminId: owner.id, githubLogin: owner.githubLogin, githubId: owner.githubId,
      createdAt: now, lastSeen: now, expiresAt: now + SESSION_ABSOLUTE_MS, epoch, ip: ipHashOf(request), ua: UA(request),
    };
    await store.set(`sess:${tokenHash}`, JSON.stringify(rec), Math.floor(SESSION_IDLE_MS / 1000));
    const index = (await readJson(SESSION_INDEX, [])).filter((x) => x && typeof x.tokenHash === "string");
    index.unshift({ sid: rec.sid, tokenHash, createdAt: now });
    await store.set(SESSION_INDEX, JSON.stringify(index.slice(0, 30)));
    const { session, secure } = cookieNames(request);
    return { rec, cookie: serializeCookie(session, token, { maxAge: SESSION_ABSOLUTE_MS / 1000, secure, sameSite: "Strict" }) };
  }

  async function clearSessionCookie(request) {
    const { session, secure } = cookieNames(request);
    return serializeCookie(session, "", { maxAge: 0, secure, sameSite: "Strict" });
  }

  async function getSession(request) {
    if (!store || !secretOk) return null;
    const token = parseCookies(request.headers.get("cookie"))[cookieNames(request).session];
    if (!token) return null;
    const tokenHash = sha256(token);
    const rec = await readJson(`sess:${tokenHash}`, null);
    if (!rec || !rec.sid || !rec.expiresAt) return null;
    if (Number(rec.epoch) !== (await currentEpoch())) return null;
    const now = Date.now();
    if (now > Number(rec.expiresAt) || now - Number(rec.lastSeen || 0) > SESSION_IDLE_MS) return null;
    rec.lastSeen = now;
    await store.set(`sess:${tokenHash}`, JSON.stringify(rec), Math.floor(SESSION_IDLE_MS / 1000));
    return { ...rec, tokenHash };
  }

  async function loginStep(request) {
    if (!store || !secretOk) return err(503, "not_configured", "The server is not configured yet.");
    const owner = await readOwner();
    if (!owner) return err(503, "owner_not_initialized", "No owner account exists yet. Run npm run admin:setup with your Upstash credentials.");
    if (!auth.oauthConfigured) return err(503, "github_not_configured", "GitHub identity verification is not configured on the server.", { missing: auth.missing });

    const ipKey = `rl:login:ip:${ipHashOf(request)}`;
    const [ipFails, acctFails, allFails] = await Promise.all([ipKey, "rl:login:acct", "rl:login:global"].map(async (k) => Number((await store.get(k)) || 0)));
    if (ipFails >= LOGIN_IP_MAX || acctFails >= LOGIN_ACCOUNT_MAX || allFails >= LOGIN_GLOBAL_MAX) {
      await authEvent(request, "login_rate_limited", "owner", "Too many failed attempts; throttled before verification.");
      return err(429, "too_many_attempts", "Too many failed attempts. Please wait 15 minutes and try again.");
    }
    const failLogin = async (event = "login_failed", detail = "") => {
      await Promise.all([ipKey, "rl:login:acct", "rl:login:global"].map((k) => store.incr(k, LOGIN_WINDOW_SEC)));
      await authEvent(request, event, "owner", detail);
    };

    let body;
    try { body = await request.json(); } catch { return err(400, "bad_json", "Invalid request body."); }
    const login = normalizeGithubLogin(body?.githubUsername);
    const password = String(body?.password ?? "");
    if (!login || login.length > 39 || !/^[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?$/.test(login) || !password || password.length > 256) {
      await failLogin("login_failed", "Malformed username or password.");
      return err(401, "invalid_credentials", "Invalid GitHub username or admin password.");
    }
    // Always run Argon2id for a well-formed attempt, even when the username is wrong.
    const passOk = await verifyAdminPassword(password, owner.passwordHash);
    const loginOk = safeEqual(login, owner.githubLogin);
    if (!passOk || !loginOk) {
      await failLogin("login_failed", "Password or GitHub username mismatch.");
      return err(401, "invalid_credentials", "Invalid GitHub username or admin password.");
    }

    await Promise.all([store.del(ipKey), store.del("rl:login:acct")]);
    const pendingToken = randomToken(24);
    const pendingHash = sha256(pendingToken);
    await writeJson(`auth:pending:${pendingHash}`, {
      adminId: owner.id, login: owner.githubLogin, createdAt: Date.now(), ip: ipHashOf(request), ua: UA(request), epoch: await currentEpoch(),
    }, PENDING_TTL_SEC);
    await authEvent(request, "password_verified", "owner", "Password verified; GitHub identity verification is next.");
    const { pending, secure } = cookieNames(request);
    return json({ ok: true, next: "github", startUrl: "/api/admin/auth/github/start" }, 200, {
      "Set-Cookie": serializeCookie(pending, pendingToken, { maxAge: PENDING_TTL_SEC, secure, sameSite: "Lax", path: PENDING_COOKIE_PATH }),
    });
  }

  async function githubStart(request) {
    if (!store || !secretOk || !auth.oauthConfigured) return adminRedirect(request, "not_configured");
    const pending = await getPending(request);
    if (!pending) return adminRedirect(request, "pending_missing");
    const owner = await readOwner();
    if (!owner || pending.rec.adminId !== owner.id) return adminRedirect(request, "owner_missing");
    const redirectUri = auth.redirectUri || `${publicOrigin(request)}/api/admin/auth/github/callback`;
    if (!/^https:\/\//i.test(redirectUri)) return adminRedirect(request, "oauth_config");
    const state = randomToken(24);
    await writeJson(`auth:state:${sha256(state)}`, {
      pendingHash: pending.hash, redirectUri, createdAt: Date.now(), epoch: await currentEpoch(), adminId: owner.id,
    }, PENDING_TTL_SEC);
    const location = buildGitHubAuthorizeUrl({ clientId: auth.clientId, redirectUri, state });
    return redirect(location);
  }

  async function githubCallback(request, url) {
    const clearPending = () => {
      const { pending, secure } = cookieNames(request);
      return serializeCookie(pending, "", { maxAge: 0, secure, sameSite: "Lax", path: PENDING_COOKIE_PATH });
    };
    try {
      const clear = [clearPending()];
      if (url.searchParams.get("error") || !url.searchParams.get("code") || !url.searchParams.get("state")) {
        await authEvent(request, "github_denied", "owner", "GitHub authorization was cancelled or incomplete.");
        return adminRedirect(request, "denied", clear);
      }
      const code = url.searchParams.get("code");
      const state = url.searchParams.get("state");
      const stateKey = `auth:state:${sha256(state)}`;
      const stateRec = await readJson(stateKey, null);
      await store.del(stateKey);
      const pending = await getPending(request);
      if (!stateRec || !pending || pending.hash !== stateRec.pendingHash || Number(stateRec.epoch) !== (await currentEpoch()) || Date.now() - Number(stateRec.createdAt || 0) > PENDING_TTL_SEC * 1000) {
        await authEvent(request, "github_denied", "owner", "OAuth state or pending login cookie did not match.");
        return adminRedirect(request, "denied", clear);
      }
      const owner = await readOwner();
      if (!owner || !auth.oauthConfigured || stateRec.adminId !== owner.id || pending.rec.adminId !== owner.id) {
        await authEvent(request, "github_denied", "owner", "Owner record or OAuth configuration unavailable.");
        return adminRedirect(request, "denied", clear);
      }
      let identity;
      try {
        const accessToken = await exchangeGitHubCode({ clientId: auth.clientId, clientSecret: auth.clientSecret, code, redirectUri: stateRec.redirectUri, fetchImpl: fetchImpl || fetch });
        identity = await fetchGitHubIdentity(accessToken, fetchImpl || fetch);
      } catch (e) {
        await authEvent(request, "github_verification_failed", "owner", e instanceof OAuthError ? e.code : "GitHub identity request failed.");
        return adminRedirect(request, "github_error", clear);
      }
      if (!identityAllowed(owner, identity, auth)) {
        await authEvent(request, "github_denied", "owner", `GitHub account @${identity.login} (id ${identity.id}) is not the configured owner.`);
        return adminRedirect(request, "denied", clear);
      }
      const { rec, cookie } = await issueSession(request, owner);
      await store.del(`auth:pending:${pending.hash}`);
      await authEvent(request, "login_ok", `@${owner.githubLogin}`, `GitHub identity verified (id ${identity.id}); session ${rec.sid}.`);
      await audit(request, "admin_login", `@${owner.githubLogin}`);
      return adminRedirect(request, "complete", [cookie, ...clear]);
    } catch {
      // Never surface exception text (which might contain upstream details) to the browser.
      try { await authEvent(request, "github_verification_failed", "owner", "Unexpected callback error."); } catch { /* ignore */ }
      return adminRedirect(request, "github_error", [clearPending()]);
    }
  }

  async function logout(request) {
    const session = await getSession(request);
    if (session) {
      await store.del(`sess:${session.tokenHash}`);
      const index = (await readJson(SESSION_INDEX, [])).filter((x) => x && x.tokenHash !== session.tokenHash);
      await store.set(SESSION_INDEX, JSON.stringify(index));
      await authEvent(request, "logout", `@${session.githubLogin}`, `Session ${session.sid} ended.`);
    }
    return json({ ok: true }, 200, { "Set-Cookie": await clearSessionCookie(request) });
  }

  async function logoutAll(request, session) {
    const epoch = (await currentEpoch()) + 1;
    await store.set("auth:epoch", String(epoch));
    const index = await readJson(SESSION_INDEX, []);
    await Promise.all(index.map((x) => x?.tokenHash ? store.del(`sess:${x.tokenHash}`).catch(() => {}) : null));
    await store.set(SESSION_INDEX, "[]");
    await authEvent(request, "logout_all", session.githubLogin ? `@${session.githubLogin}` : "", "All sessions invalidated; authentication epoch advanced.");
    await audit(request, "sessions_revoke_all", "All sessions invalidated.");
    return json({ ok: true }, 200, { "Set-Cookie": await clearSessionCookie(request) });
  }

  async function sessionListView(current) {
    const index = (await readJson(SESSION_INDEX, [])).filter((x) => x && typeof x.tokenHash === "string");
    const epoch = await currentEpoch();
    const now = Date.now();
    const live = [];
    const keep = [];
    for (const item of index) {
      const rec = await readJson(`sess:${item.tokenHash}`, null);
      if (!rec || Number(rec.epoch) !== epoch || now > Number(rec.expiresAt) || now - Number(rec.lastSeen || 0) > SESSION_IDLE_MS) continue;
      keep.push(item);
      live.push({
        id: rec.sid, current: item.tokenHash === current.tokenHash, githubLogin: rec.githubLogin, createdAt: rec.createdAt, lastSeen: rec.lastSeen,
        expiresAt: rec.expiresAt, userAgent: rec.ua || "Browser", ip: rec.ip || "",
      });
    }
    if (keep.length !== index.length) await store.set(SESSION_INDEX, JSON.stringify(keep));
    return live.sort((a, b) => b.createdAt - a.createdAt);
  }

  async function revokeSession(request, current, sid) {
    const index = await readJson(SESSION_INDEX, []);
    const item = index.find((x) => x.sid === sid);
    if (!item) return err(404, "session_not_found", "That session is no longer active.");
    await store.del(`sess:${item.tokenHash}`);
    await store.set(SESSION_INDEX, JSON.stringify(index.filter((x) => x.sid !== sid)));
    await authEvent(request, "session_revoked", current.githubLogin ? `@${current.githubLogin}` : "", `Session ${sid} revoked.`);
    const headers = {};
    if (sid === current.sid) headers["Set-Cookie"] = await clearSessionCookie(request);
    return json({ ok: true, signedOut: sid === current.sid }, 200, headers);
  }

  async function authStatus() {
    const owner = await readOwner();
    return json({
      ok: true, configured: Boolean(store && secretOk && auth.oauthConfigured && owner), ready: Boolean(store && secretOk && auth.oauthConfigured && owner),
      hasOwner: Boolean(owner), storage: { configured: Boolean(store), durable: Boolean(store?.durable) },
      missing: [...auth.missing, ...repoCfg.missing.filter((name) => !auth.missing.includes(name))],
      verificationConfigured: auth.oauthConfigured, repository: { owner: "proboy315", repo: "prroboy", fullName: REPO_FULL, githubConfigured: repoCfg.configured },
      note: owner ? "" : "No owner record found. Run npm run admin:setup against your Upstash store.",
    }, 200, { "Cache-Control": "no-store" });
  }

  async function me(request) {
    const owner = await readOwner();
    const session = await getSession(request);
    const pending = !session && store ? await getPending(request) : null;
    return json({
      ok: true, authenticated: Boolean(session), configured: Boolean(owner && auth.oauthConfigured && store && secretOk), verificationConfigured: auth.oauthConfigured,
      role: session ? "owner" : null, pending: Boolean(pending), step: pending ? "github" : null,
      owner: session ? { login: session.githubLogin, name: owner?.name || "Owner" } : null,
      session: session ? { id: session.sid, createdAt: session.createdAt, lastSeen: session.lastSeen, expiresAt: session.expiresAt } : null,
      github: { configured: repoCfg.configured, repo: REPO_FULL },
    }, 200, { "Cache-Control": "no-store" });
  }

  /* ------------------------------------------------------------------ status + dashboard */
  async function statusData() {
    const cfg = await publishedConfig(true);
    const draft = await readJson("cfg:draft", null);
    const owner = await readOwner();
    const warnings = [];
    if (!store) warnings.push("No private storage configured (set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN).");
    else if (!store.durable) warnings.push("Using the non-durable in-memory store (local development only).");
    if (!owner) warnings.push("No owner account exists. Run npm run admin:setup against the same private storage.");
    if (!auth.oauthConfigured) warnings.push("GitHub identity verification is not configured (GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET).");
    if (!repoCfg.configured) warnings.push(`GitHub repository access is not configured (${repoCfg.missing.join(", ")}).`);
    if (!env.DATA_ENCRYPTION_KEY) warnings.push("DATA_ENCRYPTION_KEY not set: record encryption key is derived from SESSION_SECRET.");
    if (!env.SITE_URL) warnings.push("SITE_URL not set: analytics accepts only the request host as an origin.");
    if (!cfg.analytics.enabled) warnings.push("Analytics is OFF — no new events are being collected.");
    let todayStats = null;
    if (store) { const h = await store.hgetall(`an:d:${today()}`); todayStats = { pageViews: Number(h.pv || 0), visitors: Number(h.vis || 0) }; }
    return {
      storage: { configured: Boolean(store), kind: store?.kind || null, durable: Boolean(store?.durable) },
      auth: { adminConfigured: Boolean(owner && secretOk && auth.oauthConfigured), verificationConfigured: Boolean(auth.oauthConfigured), trustedDeviceDays: 0, githubIdentity: Boolean(auth.oauthConfigured), ownerConfigured: Boolean(owner) },
      analytics: { enabled: cfg.analytics.enabled, consentMode: cfg.analytics.consentMode, retentionDays: cfg.analytics.retentionDays, today: todayStats },
      config: { ...(cfgCache.meta || {}), hasDraft: Boolean(draft) },
      github: { configured: repoCfg.configured, missing: repoCfg.missing, repo: REPO_FULL },
      repo: repoCfg,
      warnings,
    };
  }

  async function dashboardData() {
    let repoResult = { connected: false, error: repoCfg.configured ? null : "github_not_configured", missing: repoCfg.missing };
    if (repoCfg.configured) {
      try {
        const data = await github.dashboard();
        repoResult = { connected: true, ...data };
      } catch (e) {
        if (e instanceof RepoError) repoResult = { connected: false, error: e.code, message: e.message, missing: e.extra?.missing || repoCfg.missing };
        else throw e;
      }
    }
    const status = await statusData();
    const activity = await readEnc("audit", []);
    return {
      repository: repoResult.repository || null, stats: repoResult.stats || null,
      github: { connected: repoResult.connected, error: repoResult.error || null, message: repoResult.message || null, missing: repoResult.missing || [], repo: REPO_FULL },
      site: { origin: OFFICIAL_SITE, config: cfgCache.meta || {}, storage: status.storage },
      warnings: status.warnings, activity: activity.slice(0, 12),
    };
  }

  /* ------------------------------------------------------------------ config / publish (existing features) */
  async function configMeta() { await publishedConfig(true); return cfgCache.meta; }

  async function publishConfig(request, config, action) {
    const clean = sanitizeConfig(config);
    const current = await readJson("cfg:published", null);
    if (current) {
      const history = await readJson("cfg:history", []);
      history.unshift({ config: current.config, version: current.version, publishedAt: current.publishedAt });
      await store.set("cfg:history", JSON.stringify(history.slice(0, 10)));
    }
    await store.set("cfg:published", JSON.stringify({ config: clean, version: (current?.version || 0) + 1, publishedAt: Date.now() }));
    cfgCache.at = 0;
    await audit(request, `config_${action}`, `v${(current?.version || 0) + 1}`);
  }

  async function configRoutes(request, sub) {
    const m = request.method;
    if (m === "GET" && sub === "") {
      const draft = await readJson("cfg:draft", null);
      return json({ ok: true, published: await publishedConfig(true), draft: draft?.config || null, meta: await configMeta(), history: (await readJson("cfg:history", [])).map((h) => ({ version: h.version, publishedAt: h.publishedAt })) });
    }
    let body = {};
    if (m !== "GET" && m !== "DELETE") { try { body = await request.json(); } catch { body = {}; } }
    if (m === "PUT" && sub === "") {
      const base = (await readJson("cfg:draft", null))?.config || (await publishedConfig());
      const clean = sanitizeConfig(body.config, base);
      await store.set("cfg:draft", JSON.stringify({ config: clean, savedAt: Date.now() }));
      return json({ ok: true, draft: clean });
    }
    if (m === "POST" && sub === "/discard") { await store.del("cfg:draft"); return json({ ok: true }); }
    if (m === "POST" && sub === "/publish") {
      const draft = await readJson("cfg:draft", null);
      if (!draft) return err(400, "no_draft", "There is no saved draft to publish.");
      await publishConfig(request, draft.config, "publish");
      await store.del("cfg:draft");
      return json({ ok: true, meta: await configMeta() });
    }
    if (m === "POST" && sub === "/revert") {
      const history = await readJson("cfg:history", []);
      if (!history.length) return err(400, "no_history", "There is no earlier version to restore.");
      const prev = history.shift();
      await store.set("cfg:history", JSON.stringify(history));
      await store.set("cfg:published", JSON.stringify({ config: prev.config, version: prev.version, publishedAt: Date.now() }));
      cfgCache.at = 0;
      await audit(request, "config_revert", `to v${prev.version}`);
      return json({ ok: true, meta: await configMeta() });
    }
    if (m === "POST" && sub === "/reset") {
      if (body.confirm !== "RESET") return err(400, "confirmation_required", "Type RESET to restore defaults.");
      await publishConfig(request, DEFAULT_CONFIG, "reset_defaults");
      await store.del("cfg:draft");
      return json({ ok: true, meta: await configMeta() });
    }
    return err(404, "not_found", "Config route not found.");
  }

  /* ------------------------------------------------------------------ scoped bot API keys (existing feature) */
  async function keyRoutes(request, sub) {
    const keys = await readEnc("apikeys", []);
    const view = (k) => ({ id: k.id, name: k.name, scopes: k.scopes, createdAt: k.createdAt, expiresAt: k.expiresAt, revoked: Boolean(k.revoked), preview: `pbk_${k.id}_…` });
    const mint = () => { const id = randomId().replace(/[_-]/g, "x"); const tok = randomToken(24).replace(/[_-]/g, "x"); return { id, tok, secret: `pbk_${id}_${tok}` }; };
    if (request.method === "GET" && sub === "") return json({ ok: true, keys: keys.map(view), scopes: SCOPES });
    if (request.method === "POST" && sub === "") {
      let b; try { b = await request.json(); } catch { return err(400, "bad_json", "Invalid JSON."); }
      const scopes = (Array.isArray(b.scopes) ? b.scopes : []).filter((s) => SCOPES.includes(s));
      if (!scopes.length) return err(400, "scopes_required", "Choose at least one allowed scope.");
      const { id, tok, secret: s } = mint();
      const days = Math.min(365, Math.max(1, Number(b.expiresInDays) || 90));
      keys.push({ id, name: String(b.name || "Bot").slice(0, 60), hash: sha256(tok), scopes, createdAt: Date.now(), expiresAt: Date.now() + days * 86400000 });
      await writeEnc("apikeys", keys);
      await audit(request, "key_created", `${id} ${scopes.join(",")}`);
      return json({ ok: true, secret: s, note: "Shown once. Store it in your bot's secret manager." }, 201);
    }
    const rot = /^\/([A-Za-z0-9]+)\/rotate$/.exec(sub);
    if (request.method === "POST" && rot) {
      const k = keys.find((x) => x.id === rot[1]);
      if (!k || k.revoked) return err(404, "not_found", "Key not found.");
      const { tok } = mint();
      k.hash = sha256(tok);
      await writeEnc("apikeys", keys);
      await audit(request, "key_rotated", k.id);
      return json({ ok: true, secret: `pbk_${k.id}_${tok}`, note: "Previous secret no longer works." });
    }
    if (request.method === "DELETE" && sub.startsWith("/")) {
      const k = keys.find((x) => x.id === sub.slice(1));
      if (!k) return err(404, "not_found", "Key not found.");
      k.revoked = true;
      await writeEnc("apikeys", keys);
      await audit(request, "key_revoked", k.id);
      return json({ ok: true });
    }
    return err(404, "not_found", "Key route not found.");
  }

  async function bearerAnalyticsAuth(request) {
    const bearer = /^Bearer\s+(pbk_[A-Za-z0-9_-]+)$/.exec(request.headers.get("authorization") || "");
    if (!bearer || !store || !encKey) return null;
    const [, id, tok] = bearer[1].split("_");
    const keys = await readEnc("apikeys", []);
    const k = keys.find((x) => x.id === id);
    if (k && !k.revoked && (!k.expiresAt || k.expiresAt > Date.now()) && tok && safeEqual(sha256(tok), k.hash) && k.scopes.includes("analytics:read")) return k;
    return null;
  }

  /* ------------------------------------------------------------------ GitHub repository API */
  async function repoInfoView() {
    const base = { configured: repoCfg.configured, missing: repoCfg.missing, maxUploadBytes: repoCfg.maxUploadBytes, maxUploadMb: repoCfg.maxUploadMb, repo: REPO_FULL, owner: "proboy315", repoName: "prroboy" };
    if (!repoCfg.configured) return base;
    const info = await github.getRepoInfo();
    const [branches, backups] = await Promise.all([github.listBranches(), github.listBackups()]);
    return { ...base, ...info, branches: branches.filter((b) => !b.name.startsWith(BACKUP_PREFIX)).map((b) => b.name), backupCount: backups.length };
  }

  async function repoRoutes(request, sub, url) {
    if (!repoCfg.configured) return err(503, "github_not_configured", "GitHub repository access is not configured on the server.", { missing: repoCfg.missing });
    const m = request.method;
    if (m === "GET" && sub === "/info") return json({ ok: true, ...(await repoInfoView()) });
    if (m === "GET" && sub === "/branches") {
      const info = await repoInfoView();
      return json({ ok: true, defaultBranch: info.defaultBranch || DEFAULT_BRANCH, branches: info.branches || [], currentBranch: null });
    }
    if (m === "GET" && sub === "/tree") {
      const data = await github.getTree(url.searchParams.get("ref") || DEFAULT_BRANCH);
      return json({ ok: true, ...data });
    }
    if (m === "GET" && sub === "/file") {
      const data = await github.readFile(url.searchParams.get("path") || "", url.searchParams.get("ref") || DEFAULT_BRANCH);
      return json({ ok: true, ...data });
    }
    if (m === "GET" && sub === "/commits") {
      const commits = await github.listCommits({ ref: url.searchParams.get("ref") || DEFAULT_BRANCH, path: url.searchParams.get("path") || "", perPage: Number(url.searchParams.get("perPage")) || 20 });
      return json({ ok: true, commits });
    }
    if (m === "GET" && sub === "/backups") return json({ ok: true, backups: await github.listBackups() });
    if (m === "POST" && sub === "/backup") {
      const body = await request.json().catch(() => ({}));
      const branch = String(body?.branch || DEFAULT_BRANCH);
      const backup = await github.backupNow(branch);
      await audit(request, "repo_backup", `${branch} ${backup.name}`);
      return json({ ok: true, backup }, 201);
    }
    if (m === "GET" && sub === "/dashboard") return json({ ok: true, ...(await dashboardData()) });
    if (m === "POST" && sub === "/commit") {
      let body; try { body = await request.json(); } catch { return err(400, "bad_json", "Invalid JSON body."); }
      const result = await github.commitChanges(body);
      const ops = Array.isArray(body.ops) ? body.ops : [];
      for (const op of ops.slice(0, 60)) {
        const kind = String(op?.op || "");
        const detail = kind === "write" ? String(op.path || "") : kind === "mkdir" ? String(op.path || "") : kind === "delete" ? String(op.path || "") : `${String(op?.from || "")} → ${String(op?.to || "")}`;
        const action = kind === "write" ? (op.upload === true ? "media_upload" : "file_write") : kind === "delete" ? "file_delete" : kind === "move" ? "file_move" : kind === "copy" ? "file_copy" : "folder_create";
        await audit(request, action, detail);
      }
      await audit(request, "repo_commit", `${result.branch} ${result.sha.slice(0, 7)} · ${result.changedCount} file(s) changed${result.backup ? ` · backup ${result.backup.name}` : ""}`);
      if (result.backup) await audit(request, "repo_backup", result.backup.name);
      return json({ ok: true, ...result }, 201);
    }
    return err(404, "not_found", "Repository route not found.");
  }

  /* ------------------------------------------------------------------ main router */
  return async function handle(request, extra = {}) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/^\/api/, "").replace(/\/+$/, "") || "/";
    const m = request.method;
    try {
      if (path === "/health" && m === "GET") return json({ ok: true });

      if (path === "/site-config" && m === "GET") {
        if (!store) return json(publicConfig(DEFAULT_CONFIG), 200, { "X-Config-Source": "default", "Cache-Control": "public, max-age=0, s-maxage=30, stale-while-revalidate=60" });
        if (url.searchParams.get("preview") === "1" && (await getSession(request))) {
          const d = await readJson("cfg:draft", null);
          return json(publicConfig(sanitizeConfig(d?.config || (await publishedConfig()))), 200, { "X-Config-Source": "draft-preview" });
        }
        return json(publicConfig(await publishedConfig()), 200, { "Cache-Control": "public, max-age=0, s-maxage=30, stale-while-revalidate=60", "X-Config-Source": "published" });
      }

      if (path === "/collect" && m === "POST") {
        if (!store || !secretOk) return new Response(null, { status: 204 });
        const selfHosts = [new URL(request.url).host, request.headers.get("host"), request.headers.get("x-forwarded-host")]
          .concat(env.SITE_URL ? [new URL(env.SITE_URL).host, new URL(env.SITE_URL).host.replace(/^www\./, ""), "www." + new URL(env.SITE_URL).host] : []).filter(Boolean);
        const country = (extra.country || request.headers.get("x-vercel-ip-country") || request.headers.get("cf-ipcountry") || "").toUpperCase();
        return collect({ request, store, config: await publishedConfig(), secret, selfHosts, country, rateLimit: async (key, ttl, max) => (await store.incr(key, ttl)) <= max });
      }

      if (path === "/analytics/summary" && m === "GET") {
        let allowed = false;
        if (store && secretOk && (await getSession(request))) allowed = true;
        else if (await bearerAnalyticsAuth(request)) allowed = true;
        if (!allowed) return err(401, "unauthorized", "Analytics access requires the owner session or a scoped bot key.");
        const data = await summarize({ store, from: url.searchParams.get("from"), to: url.searchParams.get("to"), granularity: url.searchParams.get("granularity") });
        return json({ ok: true, ...data }, 200, { "Cache-Control": "private, no-store" });
      }

      // Public auth status/me endpoints must be reachable even before session storage is configured.
      if ((path === "/admin/auth/status" || path === "/admin/auth/status/") && m === "GET") return await authStatus();
      if (path === "/admin/me" && m === "GET") return await me(request);
      if (path === "/admin/auth/github/callback" && m === "GET") return await githubCallback(request, url);

      if (path.startsWith("/admin/")) {
        if (path === "/admin/auth/github/start" && m === "GET") return await githubStart(request);
        if (m !== "GET" && m !== "HEAD" && !csrfOk(request)) return err(403, "bad_origin", "Request blocked (origin/CSRF check failed).");
        if (path === "/admin/auth/login" && m === "POST") return await loginStep(request);
        if (!store || !secretOk) return err(503, "not_configured", "The admin API is not configured on this server yet.");

        const session = await getSession(request);
        if (!session) return err(401, "unauthorized", "Your session has ended. Please sign in again.");

        if (path === "/admin/logout" && m === "POST") return await logout(request);
        if (path === "/admin/logout-all" && m === "POST") return await logoutAll(request, session);
        if (path === "/admin/sessions" && m === "GET") return json({ ok: true, sessions: await sessionListView(session) });
        const sessDel = /^\/admin\/sessions\/([A-Za-z0-9_-]+)$/.exec(path);
        if (sessDel && m === "DELETE") return await revokeSession(request, session, sessDel[1]);
        if (path === "/admin/auth/events" && m === "GET") return json({ ok: true, events: (await readEnc("auth:events", [])).slice(0, 200) });
        if ((path === "/admin/activity" || path === "/admin/audit") && m === "GET") return json({ ok: true, entries: (await readEnc("audit", [])).slice(0, 300) });
        if (path === "/admin/status" && m === "GET") return json({ ok: true, ...(await statusData()) });
        if (path === "/admin/dashboard" && m === "GET") return json({ ok: true, ...(await dashboardData()), admin: { githubLogin: session.githubLogin, name: (await readOwner())?.name || "Owner" } }, 200, { "Cache-Control": "private, no-store" });
        if (path.startsWith("/admin/repo/")) return await repoRoutes(request, path.slice("/admin/repo".length), url);
        if (path.startsWith("/admin/keys")) return await keyRoutes(request, path.slice("/admin/keys".length));
        if (path === "/admin/analytics/enabled" && m === "POST") {
          const b = await request.json().catch(() => ({}));
          if (typeof b.enabled !== "boolean") return err(400, "enabled_required", "Provide enabled: true or false.");
          const base = await publishedConfig(true);
          await publishConfig(request, { ...base, analytics: { ...base.analytics, enabled: b.enabled } }, b.enabled ? "analytics_on" : "analytics_off");
          return json({ ok: true, enabled: b.enabled });
        }
        if (path === "/admin/analytics/export" && m === "GET") { await audit(request, "analytics_export"); return json(await exportAll(store)); }
        if (path === "/admin/analytics/clear" && m === "POST") {
          const b = await request.json().catch(() => ({}));
          if (b.confirm !== "DELETE") return err(400, "confirmation_required", "Type DELETE to clear analytics data.");
          const n = await clearAll(store);
          await audit(request, "analytics_cleared", `${n} days`);
          return json({ ok: true, daysDeleted: n });
        }
        if (path.startsWith("/admin/config")) return await configRoutes(request, path.slice("/admin/config".length));
      }
      return err(404, "not_found", "API route not found.");
    } catch (e) {
      if (e instanceof RepoError) return json({ ok: false, error: e.code, message: e.message, ...e.extra }, e.status);
      if (e instanceof OAuthError) return err(400, e.code, "GitHub identity verification could not be completed.");
      // Never leak internals; detailed exception text stays in server logs.
      console.error("[api]", e?.message || e);
      return err(500, "server_error", "Something went wrong on the server.");
    }
  };
}

/** Minimal IP extractor kept local so this module has no hidden dependency on a hosting provider. */
function clientIpSafe(request) {
  return (
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-nf-client-connection-ip") ||
    request.headers.get("x-vercel-forwarded-for") ||
    (request.headers.get("x-forwarded-for") || "").split(",")[0].trim() ||
    request.headers.get("x-real-ip") ||
    "0.0.0.0"
  );
}

export { hmac };
