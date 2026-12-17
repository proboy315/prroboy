// End-to-end API tests with an in-memory auth store and a mocked GitHub API.
// Run: npm run test:server
// No real GitHub credentials or network access are used. Live GitHub App calls are validated separately.
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { createHandler } from "../server/handler.mjs";
import { createStore } from "../server/store.mjs";
import { hashAdminPassword, SESSION_IDLE_MS } from "../server/auth.mjs";

const BASE = "https://shahan.is-a.dev";
const PASSWORD = "correct horse battery staple";
const results = [];
async function test(name, fn) {
  try { await fn(); results.push({ name, ok: true }); console.log(`  ✓ ${name}`); }
  catch (e) { results.push({ name, ok: false, error: e }); console.log(`  ✗ ${name}\n      ${e.message}`); }
}

/* ------------------------------------------------------------------ fake GitHub API */
const SEED = {
  "index.html": `<!doctype html><html><head><title>Shahan Ali</title><link rel="canonical" href="https://shahan.is-a.dev/" /></head><body>ok</body></html>\n`,
  "src/data/info.json": JSON.stringify({ name: "Shahan Ali", brand: "PROBOY", role: "Full-Stack Developer", siteUrl: "https://shahan.is-a.dev", seo: { title: "Shahan Ali (PROBOY)" } }, null, 2) + "\n",
  "src/data/projects.json": JSON.stringify([{ slug: "one", title: "Project One" }, { slug: "two", title: "Project Two" }], null, 2) + "\n",
  "src/data/blog.json": JSON.stringify([{ slug: "hello", title: "Hello" }], null, 2) + "\n",
  "src/entry-server.tsx": `const SITE = "https://shahan.is-a.dev";\nexport default SITE;\n`,
  "public/robots.txt": "User-agent: *\nAllow: /\nDisallow: /admin\nSitemap: https://shahan.is-a.dev/sitemap.xml\n",
  "public/sitemap.xml": `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${["/", "/about", "/projects"].map((p) => `<url><loc>https://shahan.is-a.dev${p}</loc></url>`).join("\n")}\n</urlset>\n`,
  "README.md": "# seed\n",
  "public/images/seed.png": "PNG-SEED-BYTES",
  "src/components/Example.tsx": "export default function Example() { return null; }\n",
};
for (let i = 1; i <= 26; i++) SEED[`bulk/file-${String(i).padStart(2, "0")}.txt`] = `bulk ${i}\n`;

class FakeGitHub {
  constructor(files = SEED) {
    this.next = 100;
    this.blobs = new Map(); this.trees = new Map(); this.commits = new Map(); this.refs = new Map();
    const map = new Map();
    for (const [path, content] of Object.entries(files)) map.set(path, { sha: this.putBlob(Buffer.from(content)), mode: "100644" });
    const tree = this.putTree(map);
    const c = this.putCommit(tree.sha, "Initial seed commit", []);
    this.refs.set("refs/heads/main", c.sha);
    this.fetch = this.fetch.bind(this);
  }
  sha(prefix = "x") { return crypto.createHash("sha1").update(prefix + ++this.next + Math.random()).digest("hex"); }
  putBlob(buffer) { const sha = this.sha("b"); this.blobs.set(sha, Buffer.from(buffer)); return sha; }
  putTree(map) { const sha = this.sha("t"); this.trees.set(sha, new Map([...map].map(([k, v]) => [k, { ...v }]))); return { sha }; }
  putCommit(tree, message, parents, author = { name: "Seed Bot", email: "seed@example.com", date: new Date().toISOString() }) {
    const sha = this.sha("c"); const c = { sha, tree, message, parents, author }; this.commits.set(sha, c); return c;
  }
  head(branch = "main") { return this.refs.get(`refs/heads/${branch}`); }
  treeOf(ref) { const sha = this.refs.get(`refs/heads/${ref}`) || ref; const c = this.commits.get(sha); return c ? this.trees.get(c.tree) : null; }
  blobText(sha) { return this.blobs.get(sha)?.toString("utf8"); }
  historyFrom(ref) {
    let sha = this.refs.get(`refs/heads/${ref}`) || ref; const out = []; const seen = new Set();
    while (sha && !seen.has(sha) && out.length < 200) { const c = this.commits.get(sha); if (!c) break; out.push(c); seen.add(sha); sha = c.parents[0] || null; }
    return out;
  }
  changed(commit) {
    const cur = this.trees.get(this.commits.get(commit.sha)?.tree || commit.tree) || new Map();
    const parent = commit.parents[0] ? this.commits.get(commit.parents[0]) : null;
    const prev = parent ? this.trees.get(parent.tree) || new Map() : new Map();
    const out = [];
    for (const [p, e] of cur) if (!prev.has(p) || prev.get(p).sha !== e.sha) out.push({ filename: p, status: prev.has(p) ? "modified" : "added", additions: 1, deletions: prev.has(p) ? 1 : 0 });
    for (const p of prev.keys()) if (!cur.has(p)) out.push({ filename: p, status: "removed", additions: 0, deletions: 1 });
    return out;
  }
  async fetch(input, init = {}) {
    const url = new URL(typeof input === "string" ? input : input.url);
    const path = url.pathname; const method = (init.method || "GET").toUpperCase();
    const ok = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", "x-ratelimit-remaining": "4900" } });
    const bad = (status, message) => ok({ message }, status);
    const body = init.body ? JSON.parse(init.body) : {};

    if (url.hostname === "github.com" && path === "/login/oauth/access_token") {
      if (body.client_secret !== "test-client-secret" || body.client_id !== "test-client-id") return bad(401, "bad client");
      if (body.code === "good_code") return ok({ access_token: "ghu_test_user", token_type: "bearer", scope: "" });
      if (body.code === "attacker_code") return ok({ access_token: "ghu_attacker", token_type: "bearer", scope: "" });
      return ok({ error: "bad_verification_code" }, 200);
    }
    if (url.hostname === "api.github.com" && path === "/user") {
      const auth = new Headers(init.headers || {}).get("authorization") || "";
      if (auth === "Bearer ghu_test_user") return ok({ id: 1001, login: "proboy315", name: "Shahan Ali", avatar_url: "" });
      if (auth === "Bearer ghu_attacker") return ok({ id: 2002, login: "attacker", name: "Attacker", avatar_url: "" });
      return bad(401, "Bad credentials");
    }
    if (url.hostname !== "api.github.com") return bad(404, "unexpected host");
    if (path === "/repos/proboy315/prroboy/installation") return ok({ id: 777 });
    if (path === "/app/installations/777/access_tokens" && method === "POST") return ok({ token: "ghs_test_installation", expires_at: new Date(Date.now() + 3600e3).toISOString() });
    const prefix = "/repos/proboy315/prroboy";
    if (!path.startsWith(prefix)) return bad(404, "Not Found");
    const p = path.slice(prefix.length) || "/";
    if (p === "/" && method === "GET") return ok({ owner: { login: "proboy315" }, name: "prroboy", full_name: "proboy315/prroboy", private: false, default_branch: "main", html_url: "https://github.com/proboy315/prroboy", description: "test", permissions: { admin: true, push: true, pull: true }, pushed_at: new Date().toISOString() });
    if (p === "/branches" && method === "GET") return ok([...this.refs.keys()].filter((r) => r.startsWith("refs/heads/")).map((r) => ({ name: r.slice("refs/heads/".length), commit: { sha: this.refs.get(r) }, protected: false })));
    if (p.startsWith("/git/ref/heads/") && method === "GET") {
      const br = decodeURIComponent(p.slice("/git/ref/heads/".length)); const sha = this.refs.get(`refs/heads/${br}`);
      return sha ? ok({ ref: `refs/heads/${br}`, object: { sha } }) : bad(404, "Not Found");
    }
    if (p === "/git/refs" && method === "POST") {
      const ref = body.ref; if (this.refs.has(ref)) return bad(422, "Reference already exists"); if (!this.commits.has(body.sha)) return bad(422, "Object does not exist");
      this.refs.set(ref, body.sha); return ok({ ref, object: { sha: body.sha } }, 201);
    }
    if (p.startsWith("/git/refs/heads/") && method === "PATCH") {
      const br = decodeURIComponent(p.slice("/git/refs/heads/".length)); const current = this.refs.get(`refs/heads/${br}`); const next = this.commits.get(body.sha);
      if (!next) return bad(422, "Object does not exist");
      if (!body.force && next.parents[0] !== current) return bad(422, "Update is not a fast forward");
      this.refs.set(`refs/heads/${br}`, body.sha); return ok({ ref: `refs/heads/${br}`, object: { sha: body.sha } });
    }
    if (p.startsWith("/git/commits/") && method === "GET") {
      const c = this.commits.get(p.slice("/git/commits/".length)); if (!c) return bad(404, "Not Found");
      return ok({ sha: c.sha, tree: { sha: c.tree }, message: c.message, parents: c.parents.map((x) => ({ sha: x })), author: c.author, committer: c.author });
    }
    if (p === "/git/commits" && method === "POST") {
      if (!this.trees.has(body.tree)) return bad(422, "Tree not found"); if (!Array.isArray(body.parents) || !this.commits.has(body.parents[0])) return bad(422, "Parent not found");
      const c = this.putCommit(body.tree, body.message, body.parents); return ok({ sha: c.sha, tree: { sha: c.tree }, message: c.message, parents: c.parents.map((x) => ({ sha: x })) }, 201);
    }
    if (p.startsWith("/git/trees/") && method === "GET") {
      const tree = this.trees.get(p.slice("/git/trees/".length)); if (!tree) return bad(404, "Not Found");
      return ok({ sha: p.slice("/git/trees/".length), tree: [...tree].map(([pa, e]) => ({ path: pa, mode: e.mode, type: "blob", sha: e.sha, size: this.blobs.get(e.sha)?.length || 0 })), truncated: false });
    }
    if (p === "/git/trees" && method === "POST") {
      const base = body.base_tree ? new Map([...(this.trees.get(body.base_tree) || [])].map(([k, v]) => [k, { ...v }])) : new Map();
      for (const e of body.tree || []) { if (e.sha === null) base.delete(e.path); else base.set(e.path, { sha: e.sha, mode: e.mode || "100644" }); }
      return ok({ sha: this.putTree(base).sha }, 201);
    }
    if (p.startsWith("/git/blobs/") && method === "GET") {
      const sha = p.slice("/git/blobs/".length); const b = this.blobs.get(sha); if (!b) return bad(404, "Not Found");
      return ok({ sha, size: b.length, encoding: "base64", content: b.toString("base64") });
    }
    if (p === "/git/blobs" && method === "POST") return ok({ sha: this.putBlob(Buffer.from(body.content, body.encoding === "base64" ? "base64" : "utf8")) }, 201);
    if (p === "/commits" && method === "GET") {
      let list = this.historyFrom(url.searchParams.get("sha") || "main");
      const f = url.searchParams.get("path");
      if (f) list = list.filter((c) => this.changed(c).some((x) => x.filename === f));
      const per = Math.min(50, Number(url.searchParams.get("per_page")) || 20);
      return ok(list.slice(0, per).map((c) => ({ sha: c.sha, html_url: `https://github.com/proboy315/prroboy/commit/${c.sha}`, commit: { message: c.message, author: c.author }, author: { login: "proboy315" }, parents: c.parents.map((x) => ({ sha: x })) })));
    }
    if (p.startsWith("/commits/") && method === "GET") {
      const c = this.commits.get(p.slice("/commits/".length)); if (!c) return bad(404, "Not Found");
      const files = this.changed(c);
      return ok({ sha: c.sha, commit: { message: c.message, author: c.author }, files, stats: { total: files.length }, html_url: `https://github.com/proboy315/prroboy/commit/${c.sha}` });
    }
    return bad(404, "Not Found");
  }
}

/* ------------------------------------------------------------------ app harness */
const HOST = { SESSION_SECRET: "s".repeat(48), DATA_ENCRYPTION_KEY: "d".repeat(32), PROBOY_ALLOW_MEMORY_STORE: "1" };
async function makeApp(files = SEED) {
  const fake = new FakeGitHub(files);
  const { privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
  const env = {
    ...HOST, GITHUB_APP_ID: "12345", GITHUB_APP_PRIVATE_KEY: privateKey.export({ type: "pkcs8", format: "pem" }),
    GITHUB_CLIENT_ID: "test-client-id", GITHUB_CLIENT_SECRET: "test-client-secret", GITHUB_INSTALLATION_ID: "777",
    ADMIN_GITHUB_LOGIN: "proboy315", ADMIN_GITHUB_ID: "1001", SITE_URL: BASE, UPSTASH_REDIS_REST_URL: "", UPSTASH_REDIS_REST_TOKEN: "",
  };
  const store = createStore(env);
  const now = Date.now();
  await store.set("admin:owner", JSON.stringify({ id: "owner", githubLogin: "proboy315", githubId: 1001, name: "Owner", passwordHash: await hashAdminPassword(PASSWORD), createdAt: now, updatedAt: now, passwordChangedAt: now }));
  const handler = createHandler({ env, store, fetchImpl: fake.fetch });
  return { env, store, handler, fake };
}
class Jar {
  constructor() { this.cookies = {}; }
  absorb(res) {
    const list = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : (res.headers.get("set-cookie") ? [res.headers.get("set-cookie")] : []);
    for (const raw of list) {
      const [pair, ...attrs] = raw.split(";"); const i = pair.indexOf("="); if (i < 0) continue; const name = pair.slice(0, i).trim(); const value = pair.slice(i + 1).trim();
      if (attrs.some((a) => /^\s*Max-Age=0\s*$/i.test(a))) delete this.cookies[name]; else this.cookies[name] = value;
    }
  }
  header() { return Object.entries(this.cookies).map(([k, v]) => `${k}=${v}`).join("; "); }
}
async function call(app, method, path, { body, jar, headers = {}, cookie = true } = {}) {
  const h = new Headers(headers);
  if (body !== undefined) h.set("content-type", "application/json");
  if (cookie && jar && Object.keys(jar.cookies).length) h.set("cookie", jar.header());
  if (method !== "GET" && method !== "HEAD") {
    if (path.startsWith("/api/admin/") && !h.has("origin")) h.set("origin", BASE);
    if (path.startsWith("/api/admin/") && !h.has("x-pb-admin")) h.set("x-pb-admin", "1");
  }
  const res = await app.handler(new Request(BASE + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) }));
  jar?.absorb(res);
  return res;
}
const read = async (res) => await res.clone().json().catch(() => ({}));
async function signIn(app, { jar = new Jar(), code = "good_code", username = "proboy315", password = PASSWORD } = {}) {
  let res = await call(app, "POST", "/api/admin/auth/login", { jar, body: { githubUsername: username, password } });
  assert.equal(res.status, 200, "password step should succeed: " + (await res.clone().text()).slice(0, 200));
  assert.equal((await read(res)).next, "github");
  res = await call(app, "GET", "/api/admin/auth/github/start", { jar });
  assert.equal(res.status, 302, "OAuth start should redirect");
  const location = res.headers.get("location") || "";
  assert.ok(location.startsWith("https://github.com/login/oauth/authorize?"), "authorize URL expected");
  const state = new URL(location).searchParams.get("state");
  assert.ok(state, "OAuth state expected");
  res = await call(app, "GET", `/api/admin/auth/github/callback?code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`, { jar });
  assert.equal(res.status, 302, "callback should redirect");
  return { jar, res, location: res.headers.get("location") || "", state };
}
async function tree(app, jar, ref = "main") {
  const r = await call(app, "GET", `/api/admin/repo/tree?ref=${encodeURIComponent(ref)}`, { jar }); assert.equal(r.status, 200);
  return read(r);
}
async function file(app, jar, path, ref = "main") {
  const r = await call(app, "GET", `/api/admin/repo/file?path=${encodeURIComponent(path)}&ref=${encodeURIComponent(ref)}`, { jar }); assert.equal(r.status, 200);
  return read(r);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

console.log("PROBOY admin/API tests (mocked GitHub + in-memory auth store)\n");

/* ------------------------------------------------------------------ auth tests */
await test("auth status is public and reports the configured owner, without secrets", async () => {
  const app = await makeApp();
  const r = await call(app, "GET", "/api/admin/auth/status"); assert.equal(r.status, 200);
  const j = await read(r); assert.equal(j.configured, true); assert.equal(j.hasOwner, true); assert.equal(j.verificationConfigured, true); assert.deepEqual(j.missing, []);
  const raw = JSON.stringify(j); assert.equal(/s{48}|correct horse|ghp_|ghu_|test-client-secret|BEGIN PRIVATE KEY/.test(raw), false);
});
await test("protected endpoints reject anonymous requests", async () => {
  const app = await makeApp();
  for (const p of ["/api/admin/status", "/api/admin/dashboard", "/api/admin/repo/info", "/api/admin/repo/tree?ref=main", "/api/admin/keys", "/api/admin/config", "/api/admin/sessions", "/api/admin/activity"]) {
    const r = await call(app, "GET", p); assert.equal(r.status, 401, p);
  }
});
await test("login CSRF/origin checks and wrong credentials fail without leaking detail", async () => {
  const app = await makeApp(); const jar = new Jar();
  let r = await call(app, "POST", "/api/admin/auth/login", { jar, headers: { origin: "https://evil.example" }, body: { githubUsername: "proboy315", password: PASSWORD } });
  assert.equal(r.status, 403); assert.equal((await read(r)).error, "bad_origin");
  r = await call(app, "POST", "/api/admin/auth/login", { jar, headers: { "x-pb-admin": "" }, body: { githubUsername: "proboy315", password: PASSWORD } });
  assert.equal(r.status, 403);
  r = await call(app, "POST", "/api/admin/auth/login", { jar, body: { githubUsername: "proboy315", password: "wrong password!!" } });
  assert.equal(r.status, 401); assert.equal((await read(r)).error, "invalid_credentials");
  r = await call(app, "POST", "/api/admin/auth/login", { jar, body: { githubUsername: "someoneelse", password: PASSWORD } });
  assert.equal(r.status, 401);
  assert.equal(Object.keys(jar.cookies).length, 0, "no auth cookies on failures");
  r = await call(app, "GET", "/api/admin/auth/events", { jar: new Jar() }); assert.equal(r.status, 401);
});
await test("password step alone does not create a session; GitHub round-trip completes it", async () => {
  const app = await makeApp(); const jar = new Jar();
  let r = await call(app, "POST", "/api/admin/auth/login", { jar, body: { githubUsername: "proboy315", password: PASSWORD } });
  assert.equal(r.status, 200); assert.equal((await read(r)).next, "github");
  assert.equal(jar.cookies.pb_pending !== undefined, true); assert.equal(jar.cookies["__Host-pb_admin"], undefined, "no session before GitHub verification");
  r = await call(app, "GET", "/api/admin/me", { jar }); let j = await read(r); assert.equal(j.authenticated, false); assert.equal(j.pending, true);
  r = await call(app, "GET", "/api/admin/auth/github/start", { jar }); assert.equal(r.status, 302);
  const startLocation = r.headers.get("location") || "";
  assert.ok(startLocation.startsWith("https://github.com/login/oauth/authorize?"), "GitHub authorize URL expected");
  const state = new URL(startLocation).searchParams.get("state");
  assert.ok(state, "OAuth state expected");
  r = await call(app, "GET", `/api/admin/auth/github/callback?code=good_code&state=${encodeURIComponent(state)}`, { jar });
  assert.equal(r.status, 302); assert.ok((r.headers.get("location") || "").includes("/admin?auth=complete"), "complete redirect expected: " + (r.headers.get("location") || ""));
  assert.ok(jar.cookies["__Host-pb_admin"], "host-prefixed session cookie expected over HTTPS");
  r = await call(app, "GET", "/api/admin/me", { jar }); j = await read(r); assert.equal(j.authenticated, true); assert.equal(j.owner.login, "proboy315"); assert.equal(j.role, "owner");
  assert.equal(JSON.stringify(j).includes(PASSWORD), false);
  r = await call(app, "GET", "/api/admin/status", { jar }); assert.equal(r.status, 200); j = await read(r); assert.equal(j.auth.adminConfigured, true);
});
await test("GitHub state/pending cookie binding rejects a callback CSRF attempt", async () => {
  const app = await makeApp(); const jar = new Jar();
  let r = await call(app, "POST", "/api/admin/auth/login", { jar, body: { githubUsername: "proboy315", password: PASSWORD } }); assert.equal(r.status, 200);
  r = await call(app, "GET", "/api/admin/auth/github/start", { jar }); const state = new URL(r.headers.get("location")).searchParams.get("state");
  const other = new Jar();
  r = await call(app, "GET", `/api/admin/auth/github/callback?code=good_code&state=${encodeURIComponent(state)}`, { jar: other });
  assert.equal(r.status, 302); assert.ok((r.headers.get("location") || "").includes("/admin?auth=denied")); assert.equal(other.cookies["__Host-pb_admin"], undefined);
  const me = await read(await call(app, "GET", "/api/admin/me", { jar: other })); assert.equal(me.authenticated, false);
});
await test("a different GitHub account is denied even with the correct password", async () => {
  const app = await makeApp(); const jar = new Jar();
  const s = await signIn(app, { jar, code: "attacker_code" });
  assert.ok((s.location).includes("/admin?auth=denied"), "denied redirect expected: " + s.location);
  assert.equal(jar.cookies["__Host-pb_admin"], undefined, "attacker must not receive a session cookie");
  const me = await read(await call(app, "GET", "/api/admin/me", { jar })); assert.equal(me.authenticated, false);
});
await test("failed password attempts are rate limited", async () => {
  const app = await makeApp(); const jar = new Jar();
  for (let i = 0; i < 8; i++) { const r = await call(app, "POST", "/api/admin/auth/login", { jar, body: { githubUsername: "proboy315", password: "wrong password!!" } }); assert.equal(r.status, 401, `attempt ${i + 1}`); }
  const r = await call(app, "POST", "/api/admin/auth/login", { jar, body: { githubUsername: "proboy315", password: PASSWORD } });
  assert.equal(r.status, 429); assert.equal((await read(r)).error, "too_many_attempts");
  jar.absorb(r); assert.equal(jar.cookies["__Host-pb_admin"], undefined);
});
await test("session idle expiry is enforced server-side", async () => {
  const app = await makeApp(); const { jar } = await signIn(app);
  const token = jar.cookies["__Host-pb_admin"]; const hash = crypto.createHash("sha256").update(token).digest("hex");
  const rec = JSON.parse(await app.store.get(`sess:${hash}`)); rec.lastSeen = Date.now() - SESSION_IDLE_MS - 1000; await app.store.set(`sess:${hash}`, JSON.stringify(rec));
  const me = await read(await call(app, "GET", "/api/admin/me", { jar })); assert.equal(me.authenticated, false);
  const r = await call(app, "GET", "/api/admin/status", { jar }); assert.equal(r.status, 401);
});

/* ------------------------------------------------------------------ repository + admin feature tests */
const app = await makeApp();
const jar = new Jar();
await signIn(app, { jar });
let head = (await tree(app, jar)).commitSha;

await test("repo info/branches/tree expose the current GitHub branch and files", async () => {
  const info = await read(await call(app, "GET", "/api/admin/repo/info", { jar }));
  assert.equal(info.configured, true); assert.equal(info.fullName, "proboy315/prroboy"); assert.equal(info.defaultBranch, "main"); assert.deepEqual(info.branches, ["main"]); assert.ok(info.maxUploadBytes >= 1_000_000);
  const t = await tree(app, jar); assert.equal(t.commitSha, head); assert.ok(t.entries.some((e) => e.path === "src/data/info.json" && e.type === "file"));
  assert.equal(t.entries.some((e) => e.path.includes("..")), false);
});
await test("editing a content file commits to GitHub with message, SHA and recoverable previous version", async () => {
  const f = await file(app, jar, "src/data/info.json");
  const info = JSON.parse(f.text); info.name = "Shahan Ali Updated";
  let r = await call(app, "POST", "/api/admin/repo/commit", { jar, body: { branch: "main", baseSha: head, message: "Update profile name from owner console", confirm: "COMMIT", ops: [{ op: "write", path: "src/data/info.json", content: JSON.stringify(info, null, 2) + "\n", encoding: "utf8", expectedSha: f.sha }] } });
  assert.equal(r.status, 201, (await r.clone().text()).slice(0, 300)); const j = await read(r);
  assert.equal(j.ok, true); assert.equal(j.branch, "main"); assert.ok(/^[0-9a-f]{40}$/.test(j.sha)); assert.equal(j.previousSha, head); assert.equal(j.backup, null); assert.equal(j.changedCount, 1);
  const oldHead = head; head = j.sha; assert.equal(app.fake.head("main"), head);
  const previous = await file(app, jar, "src/data/info.json", oldHead); assert.equal(JSON.parse(previous.text).name, "Shahan Ali Updated".replace(" Updated", ""), "previous commit must still expose old content");
  const current = await file(app, jar, "src/data/info.json"); assert.equal(JSON.parse(current.text).name, "Shahan Ali Updated");
  const commits = await read(await call(app, "GET", "/api/admin/repo/commits?ref=main&path=src/data/info.json&perPage=5", { jar }));
  assert.equal(commits.commits[0].sha, head); assert.equal(commits.commits[0].message.split("\n")[0], "Update profile name from owner console"); assert.ok(commits.commits.length >= 2);
});
await test("no blind commits: confirmation, base SHA, expected SHA and overwrite checks are enforced", async () => {
  const f = await file(app, jar, "src/data/info.json");
  const base = { branch: "main", baseSha: head, confirm: "COMMIT", ops: [{ op: "write", path: "src/data/info.json", content: "{}\n", expectedSha: f.sha }] };
  let r = await call(app, "POST", "/api/admin/repo/commit", { jar, body: { ...base, message: "test", confirm: undefined } }); assert.equal(r.status, 400); assert.equal((await read(r)).error, "confirmation_required");
  r = await call(app, "POST", "/api/admin/repo/commit", { jar, body: { ...base, message: "test", baseSha: "0".repeat(40) } }); assert.equal(r.status, 409); let j = await read(r); assert.equal(j.error, "conflict"); assert.equal(j.currentHead, head);
  r = await call(app, "POST", "/api/admin/repo/commit", { jar, body: { ...base, message: "test", ops: [{ op: "write", path: "src/data/info.json", content: "{}\n" }] } }); assert.equal(r.status, 428); j = await read(r); assert.equal(j.error, "expected_sha_required");
  r = await call(app, "POST", "/api/admin/repo/commit", { jar, body: { ...base, message: "test", ops: [{ op: "write", path: "src/data/info.json", content: "{}\n", expectedSha: null }] } }); assert.equal(r.status, 409); j = await read(r); assert.equal(j.error, "path_exists");
  r = await call(app, "POST", "/api/admin/repo/commit", { jar, body: { ...base, message: "test", ops: [{ op: "write", path: "src/data/info.json", content: "{}\n", expectedSha: "f".repeat(40) }] } }); assert.equal(r.status, 409); j = await read(r); assert.equal(j.error, "file_changed");
  assert.equal(app.fake.head("main"), head, "rejected commits must not move the branch");
});
await test("path traversal is rejected", async () => {
  for (const p of ["../outside.txt", "/etc/passwd", "a/../../b", ".git/config", "bad\\path.txt"]) {
    const r = await call(app, "POST", "/api/admin/repo/commit", { jar, body: { branch: "main", baseSha: head, message: "bad path", confirm: "COMMIT", ops: [{ op: "write", path: p, content: "x", expectedSha: null }] } });
    assert.equal(r.status, 400, p); assert.equal((await read(r)).error, "invalid_path");
  }
  assert.equal(app.fake.head("main"), head);
});
await test("SEO guard rejects the retired domain and broken canonical/JSON before any commit", async () => {
  const idx = await file(app, jar, "index.html"); const canon = new RegExp(idx.text.match(/<link[^>]*canonical[^>]*>/i)[0].replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const at = idx.text.match(canon); assert.ok(at);
  let r = await call(app, "POST", "/api/admin/repo/commit", { jar, body: { branch: "main", baseSha: head, message: "SEO change", confirm: "COMMIT", ops: [{ op: "write", path: "index.html", content: idx.text.replace(at[0], '<link rel="canonical" href="https://proboy.vercel.app/" />'), expectedSha: idx.sha }] } });
  assert.equal(r.status, 422); let j = await read(r); assert.equal(j.error, "validation_failed"); assert.equal(j.path, "index.html");
  const info = await file(app, jar, "src/data/info.json"); const obj = JSON.parse(info.text); obj.siteUrl = "https://proboy.vercel.app";
  r = await call(app, "POST", "/api/admin/repo/commit", { jar, body: { branch: "main", baseSha: head, message: "siteUrl change", confirm: "COMMIT", ops: [{ op: "write", path: "src/data/info.json", content: JSON.stringify(obj), expectedSha: info.sha }] } });
  assert.equal(r.status, 422); j = await read(r); assert.equal(j.error, "validation_failed");
  r = await call(app, "POST", "/api/admin/repo/commit", { jar, body: { branch: "main", baseSha: head, message: "invalid json", confirm: "COMMIT", ops: [{ op: "write", path: "src/data/blog.json", content: "{not json", expectedSha: (await file(app, jar, "src/data/blog.json")).sha }] } });
  assert.equal(r.status, 422);
  assert.equal(app.fake.head("main"), head, "failed guards must not move the branch");
  const backups = await read(await call(app, "GET", "/api/admin/repo/backups", { jar })); assert.equal(backups.backups.length, 0, "guard failures must not create backups");
});
await test("folder creation, new-file write, copy and move work in one atomic commit (.gitkeep removed when files exist)", async () => {
  const robots = await file(app, jar, "public/robots.txt");
  const ops = [
    { op: "mkdir", path: "admin-ops" },
    { op: "write", path: "admin-ops/hello.txt", content: "hello from the owner console\n", encoding: "utf8", expectedSha: null },
    { op: "copy", from: "public/robots.txt", to: "admin-ops/robots.txt", expectedSha: robots.sha },
    { op: "move", from: "admin-ops/hello.txt", to: "admin-ops/welcome.txt" },
  ];
  let r = await call(app, "POST", "/api/admin/repo/commit", { jar, body: { branch: "main", baseSha: head, message: "Create admin-ops folder with reviewed files", confirm: "COMMIT", ops } });
  assert.equal(r.status, 201, (await r.clone().text()).slice(0, 300)); const j = await read(r); head = j.sha;
  const t = await tree(app, jar); const paths = t.entries.map((e) => e.path);
  assert.ok(paths.includes("admin-ops/welcome.txt")); assert.ok(paths.includes("admin-ops/robots.txt")); assert.equal(paths.includes("admin-ops/hello.txt"), false); assert.equal(paths.includes("admin-ops/.gitkeep"), false);
  const w = await file(app, jar, "admin-ops/welcome.txt"); assert.equal(w.text, "hello from the owner console\n");
  assert.equal(j.backup, null);
});
await test("deleting a file requires confirmation, creates a backup ref and leaves the backup untouched", async () => {
  const t = await tree(app, jar); const entry = t.entries.find((e) => e.path === "admin-ops/robots.txt"); assert.ok(entry);
  const backupsBefore = (await read(await call(app, "GET", "/api/admin/repo/backups", { jar }))).backups.length;
  let r = await call(app, "POST", "/api/admin/repo/commit", { jar, body: { branch: "main", baseSha: head, message: "Remove copied robots file", confirm: "COMMIT", ops: [{ op: "delete", path: "admin-ops/robots.txt", expectedSha: entry.sha }] } });
  assert.equal(r.status, 201, (await r.clone().text()).slice(0, 300)); const j = await read(r);
  assert.ok(j.backup && j.backup.name.startsWith("admin-backup/"), "backup ref expected"); assert.equal(j.backup.sha, head); assert.equal(j.backupCreated, true);
  const old = head; head = j.sha; assert.equal(app.fake.refs.get(`refs/heads/${j.backup.name}`), old, "backup ref must point to the pre-delete commit");
  const t2 = await tree(app, jar); assert.equal(t2.entries.some((e) => e.path === "admin-ops/robots.txt"), false);
  const backupsAfter = (await read(await call(app, "GET", "/api/admin/repo/backups", { jar }))).backups; assert.equal(backupsAfter.length, backupsBefore + 1); assert.ok(backupsAfter.some((b) => b.name === j.backup.name && b.sha === old));
  const restored = await file(app, jar, "admin-ops/robots.txt", old); assert.ok(restored.text.includes("Sitemap: https://shahan.is-a.dev/sitemap.xml"));
  const manual = await call(app, "POST", "/api/admin/repo/backup", { jar, body: { branch: "main" } }); assert.equal(manual.status, 201); const mb = await read(manual); assert.ok(mb.backup.name.startsWith("admin-backup/"));
});
await test("bulk folder deletion needs an explicit DELETE confirmation; recursive flag is required", async () => {
  let r = await call(app, "POST", "/api/admin/repo/commit", { jar, body: { branch: "main", baseSha: head, message: "Delete bulk folder", confirm: "COMMIT", ops: [{ op: "delete", path: "bulk" }] } });
  assert.equal(r.status, 400);
  r = await call(app, "POST", "/api/admin/repo/commit", { jar, body: { branch: "main", baseSha: head, message: "Delete bulk folder", confirm: "COMMIT", ops: [{ op: "delete", path: "bulk", recursive: true }] } });
  assert.equal(r.status, 428); let j = await read(r); assert.equal(j.error, "bulk_delete_confirmation_required"); assert.equal(j.count, 26);
  r = await call(app, "POST", "/api/admin/repo/commit", { jar, body: { branch: "main", baseSha: head, message: "Delete generated bulk folder", confirm: "COMMIT", ops: [{ op: "delete", path: "bulk", recursive: true, bulkConfirm: "DELETE" }] } });
  assert.equal(r.status, 201, (await r.clone().text()).slice(0, 300)); j = await read(r); assert.ok(j.backup); head = j.sha;
  assert.equal((await tree(app, jar)).entries.some((e) => e.path.startsWith("bulk/")), false);
});
await test("media upload path validation blocks non-media uploads and executable ext outside public/", async () => {
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64").toString("base64");
  let r = await call(app, "POST", "/api/admin/repo/commit", { jar, body: { branch: "main", baseSha: head, message: "Upload media", confirm: "COMMIT", ops: [{ op: "write", path: "public/images/owner-upload-test.png", content: png, encoding: "base64", expectedSha: null, upload: true }] } });
  assert.equal(r.status, 201, (await r.clone().text()).slice(0, 300)); let j = await read(r); head = j.sha;
  const t = await tree(app, jar); assert.ok(t.entries.some((e) => e.path === "public/images/owner-upload-test.png"));
  r = await call(app, "POST", "/api/admin/repo/commit", { jar, body: { branch: "main", baseSha: head, message: "Bad upload", confirm: "COMMIT", ops: [{ op: "write", path: "public/tool.js", content: "alert(1)", expectedSha: null, upload: true }] } });
  assert.equal(r.status, 422); j = await read(r); assert.equal(j.error, "validation_failed");
  r = await call(app, "POST", "/api/admin/repo/commit", { jar, body: { branch: "main", baseSha: head, message: "Bad upload", confirm: "COMMIT", ops: [{ op: "write", path: "src/evil.png", content: png, encoding: "base64", expectedSha: null, upload: true }] } });
  assert.equal(r.status, 422);
  r = await call(app, "POST", "/api/admin/repo/commit", { jar, body: { branch: "main", baseSha: head, message: "Bad svg", confirm: "COMMIT", ops: [{ op: "write", path: "public/images/x.svg", content: '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>', expectedSha: null, upload: true }] } });
  assert.equal(r.status, 422);
  assert.equal(app.fake.head("main"), head);
});
await test("dashboard reports real repository stats, activity and current branch", async () => {
  const r = await call(app, "GET", "/api/admin/dashboard", { jar }); assert.equal(r.status, 200); const j = await read(r);
  assert.equal(j.repository.fullName, "proboy315/prroboy"); assert.equal(j.github.connected, true); assert.equal(j.stats.totalPages, 3); assert.equal(j.stats.projects, 2); assert.ok(j.stats.media.images >= 2);
  assert.equal(j.repository.currentHead, head); assert.ok(j.repository.recentCommits.length > 0); assert.ok(j.repository.recentChanges.length > 0); assert.ok(j.repository.backups.length >= 2);
  assert.equal(j.admin.githubLogin, "proboy315"); assert.ok(j.activity.length > 0); assert.equal(JSON.stringify(j).includes("ghs_"), false);
});
await test("Control Center config draft/publish still works under the new session", async () => {
  let r = await call(app, "GET", "/api/admin/config", { jar }); assert.equal(r.status, 200); const c = await read(r);
  const next = { ...c.published, ui: { ...c.published.ui, theme: "crimson" } };
  r = await call(app, "PUT", "/api/admin/config", { jar, body: { config: next } }); assert.equal(r.status, 200); const saved = await read(r); assert.equal(saved.draft.ui.theme, "crimson");
  r = await call(app, "POST", "/api/admin/config/publish", { jar, body: {} }); assert.equal(r.status, 200);
  r = await call(app, "GET", "/api/site-config"); const pub = await read(r); assert.equal(pub.ui.theme, "crimson");
});
await test("scoped bot API keys still read analytics only and cannot access admin routes", async () => {
  let r = await call(app, "POST", "/api/admin/keys", { jar, body: { name: "test-bot", scopes: ["analytics:read"], expiresInDays: 30 } }); assert.equal(r.status, 201); const { secret } = await read(r);
  r = await call(app, "GET", "/api/analytics/summary", { headers: { authorization: `Bearer ${secret}` } }); assert.equal(r.status, 200);
  r = await call(app, "GET", "/api/admin/keys", { headers: { authorization: `Bearer ${secret}` } }); assert.equal(r.status, 401);
  r = await call(app, "POST", "/api/admin/config/publish", { headers: { authorization: `Bearer ${secret}` }, body: {} }); assert.equal(r.status, 401, "a bot key is not an owner session");
});
await test("sessions can be listed and revoked; logout-all invalidates every session", async () => {
  const jar2 = new Jar(); const second = await signIn(app, { jar: jar2 }); assert.ok(second.res.headers.get("location").includes("auth=complete"));
  let j = await read(await call(app, "GET", "/api/admin/sessions", { jar })); assert.ok(j.sessions.length >= 2);
  const current = j.sessions.find((s) => s.current); assert.ok(current); const other = j.sessions.find((s) => !s.current); assert.ok(other);
  let r = await call(app, "DELETE", `/api/admin/sessions/${other.id}`, { jar }); assert.equal(r.status, 200);
  assert.equal((await read(await call(app, "GET", "/api/admin/me", { jar: jar2 }))).authenticated, false);
  assert.equal((await read(await call(app, "GET", "/api/admin/me", { jar }))).authenticated, true);
  r = await call(app, "GET", "/api/admin/sessions", { jar }); j = await read(r); assert.ok(j.sessions.length >= 1);
  r = await call(app, "POST", "/api/admin/logout-all", { jar }); assert.equal(r.status, 200);
  assert.equal((await read(await call(app, "GET", "/api/admin/me", { jar }))).authenticated, false);
  assert.equal((await call(app, "GET", "/api/admin/status", { jar })).status, 401);
  // a fresh sign-in after logout-all must work (epoch advanced, no stale lock)
  const again = new Jar(); const s3 = await signIn(app, { jar: again }); assert.ok(s3.location.includes("auth=complete")); assert.equal((await read(await call(app, "GET", "/api/admin/me", { jar: again }))).authenticated, true);
});
await test("logout invalidates the session server-side and clears the cookie", async () => {
  const local = await makeApp(); const j = new Jar(); await signIn(local, { jar: j });
  let r = await call(local, "POST", "/api/admin/logout", { jar: j, body: {} }); assert.equal(r.status, 200); assert.equal(j.cookies["__Host-pb_admin"], undefined);
  r = await call(local, "GET", "/api/admin/status", { jar: j }); assert.equal(r.status, 401);
});
await test("auth events and audit logs never contain passwords, OAuth tokens or session tokens", async () => {
  const local = await makeApp(); const j = new Jar(); await signIn(local, { jar: j });
  const login1 = await read(await call(local, "POST", "/api/admin/auth/login", { jar: j, body: { githubUsername: "proboy315", password: PASSWORD } }));
  assert.equal(login1.next, "github");
  const events = await (await call(local, "GET", "/api/admin/auth/events", { jar: j })).text();
  const audit = await (await call(local, "GET", "/api/admin/activity", { jar: j })).text();
  const combined = events + audit;
  for (const forbidden of [PASSWORD, "ghu_test_user", "ghs_test_installation", "test-client-secret", "BEGIN PRIVATE KEY", j.cookies["__Host-pb_admin"] || "no-session-token"]) {
    if (forbidden === "no-session-token") continue;
    assert.equal(combined.includes(forbidden), false, `log must not contain ${forbidden.slice(0, 12)}…`);
  }
});

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
if (failed.length) { for (const f of failed) console.error(`\nFAILED: ${f.name}\n${f.error?.stack || f.error}`); process.exit(1); }
