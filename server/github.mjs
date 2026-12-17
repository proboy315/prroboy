// Server-only GitHub App integration for the PROBOY owner console.
//
// Credentials: a GitHub App private key + app ID + OAuth client id/secret (server env only).
// Nothing in this module is imported by the browser bundle. Installation tokens are minted
// per handler instance, cached only in memory, and narrowed to Contents: write + Metadata: read.
//
// Every write is one atomic Git Data API commit on an existing branch:
//   verify base commit -> build blobs -> build tree -> (backup ref when destructive/major)
//   -> create commit -> update ref with force:false. A stale base is rejected with 409.
import crypto from "node:crypto";

export const REPO_OWNER = "proboy315";
export const REPO_NAME = "prroboy";
export const REPO_FULL = `${REPO_OWNER}/${REPO_NAME}`;
export const OFFICIAL_SITE = "https://shahan.is-a.dev";
export const OFFICIAL_HOST = "shahan.is-a.dev";
export const DEFAULT_BRANCH = "main";
export const BACKUP_PREFIX = "admin-backup/";
const API = "https://api.github.com";
const API_VERSION = "2022-11-28";
const MAX_EDIT_BYTES = 1_500_000;
const MAX_JSON_BYTES = 4_000_000;
const MAX_OPS = 400;
const MAX_AUTO_DELETE = 25;
const BACKUP_MAJOR_CHANGES = 8;
const BRANCH_RE = /^[A-Za-z0-9][A-Za-z0-9._/-]{0,199}$/;
const SHA_RE = /^[0-9a-f]{40}$/;

export class RepoError extends Error {
  constructor(status, code, message = "", extra = {}) {
    super(message || code);
    this.name = "RepoError";
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

const lower = (v) => String(v).toLowerCase();
const extOf = (p) => {
  const base = String(p).split("/").pop() || "";
  const i = base.lastIndexOf(".");
  return i > 0 ? lower(base.slice(i + 1)) : "";
};

/* ------------------------------------------------------------------ file types */
const IMAGE_EXT = new Set(["png", "jpg", "jpeg", "gif", "webp", "avif", "svg", "ico", "bmp", "tif", "tiff"]);
const VIDEO_EXT = new Set(["mp4", "webm", "mov", "m4v", "ogv", "avi", "mkv"]);
const AUDIO_EXT = new Set(["mp3", "wav", "ogg", "m4a", "flac", "aac"]);
const DOC_EXT = new Set(["pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "txt", "md", "rtf", "csv"]);
const TEXT_EXT = new Set([
  "html", "htm", "css", "scss", "js", "mjs", "cjs", "jsx", "ts", "tsx", "json", "md", "mdx", "xml", "svg", "yaml", "yml",
  "txt", "toml", "ini", "cfg", "conf", "env", "example", "gitignore", "gitattributes", "properties", "gradle", "sh", "bash", "zsh",
  "py", "rb", "go", "rs", "java", "c", "h", "cpp", "hpp", "cs", "php", "sql", "graphql", "gql", "vue", "svelte", "astro", "csv", "tsv",
  "lock", "map", "webmanifest", "htaccess", "editorconfig", "babelrc", "npmrc", "nvmrc", "wrangler", "txt",
]);
const MEDIA_EXT = new Set([...IMAGE_EXT, ...VIDEO_EXT, ...AUDIO_EXT, ...DOC_EXT]);
export function mediaKind(path) {
  const e = extOf(path);
  if (IMAGE_EXT.has(e)) return "image";
  if (VIDEO_EXT.has(e)) return "video";
  if (AUDIO_EXT.has(e)) return "audio";
  if (DOC_EXT.has(e)) return "document";
  return null;
}

export function mimeFor(path) {
  const e = extOf(path);
  const map = {
    html: "text/html; charset=utf-8", htm: "text/html; charset=utf-8", css: "text/css; charset=utf-8", js: "text/javascript; charset=utf-8",
    mjs: "text/javascript; charset=utf-8", json: "application/json; charset=utf-8", md: "text/markdown; charset=utf-8", xml: "application/xml; charset=utf-8",
    svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", avif: "image/avif", ico: "image/x-icon",
    mp4: "video/mp4", webm: "video/webm", mov: "video/quicktime", mp3: "audio/mpeg", wav: "audio/wav", ogg: "audio/ogg", m4a: "audio/mp4", flac: "audio/flac",
    pdf: "application/pdf", txt: "text/plain; charset=utf-8", yml: "text/yaml; charset=utf-8", yaml: "text/yaml; charset=utf-8", webmanifest: "application/manifest+json",
  };
  return map[e] || "application/octet-stream";
}

/* ------------------------------------------------------------------ path + content guards */
export function validateRepoPath(value, label = "path") {
  if (typeof value !== "string") throw new RepoError(400, "invalid_path", `${label} must be a string.`);
  const p = value;
  if (!p || p.length > 500) throw new RepoError(400, "invalid_path", `${label} must be 1–500 characters.`);
  if (p.startsWith("/") || p.endsWith("/") || p.includes("\\")) throw new RepoError(400, "invalid_path", `${label} must be a relative path without leading/trailing slashes or backslashes.`);
  if (/[\u0000-\u001f\u007f]/.test(p)) throw new RepoError(400, "invalid_path", `${label} contains control characters.`);
  const parts = p.split("/");
  if (parts.length > 50) throw new RepoError(400, "invalid_path", `${label} has too many path segments.`);
  for (const part of parts) {
    if (!part || part === "." || part === "..") throw new RepoError(400, "invalid_path", `${label} contains an empty or traversal segment.`);
    if (part.toLowerCase() === ".git") throw new RepoError(400, "invalid_path", `${label} may not reference .git.`);
  }
  return p;
}

export function assertBranch(branch, { write = false } = {}) {
  const b = String(branch || "");
  if (!BRANCH_RE.test(b) || b.includes("..") || b.includes("//") || b.endsWith("/") || b.endsWith(".lock")) {
    throw new RepoError(400, "invalid_branch", "Select a valid branch.");
  }
  if (write && b.startsWith(BACKUP_PREFIX)) throw new RepoError(403, "read_only_branch", "Backup snapshots are read-only.");
  return b;
}

export function validateCommitMessage(value) {
  const m = String(value ?? "").replace(/\r\n/g, "\n").trim();
  if (m.length < 3) throw new RepoError(400, "commit_message_required", "Enter a commit message (at least 3 characters).");
  if (m.length > 4000) throw new RepoError(400, "commit_message_too_long", "Commit message is too long (maximum 4000 characters).");
  return m;
}

function safeDecodeText(buffer) {
  return Buffer.isBuffer(buffer) ? buffer.toString("utf8") : Buffer.from(String(buffer ?? ""), "utf8");
}

function reject(reason, path) {
  throw new RepoError(422, "validation_failed", `${path ? path + ": " : ""}${reason}`, path ? { path } : {});
}

/** Conservative SVG active-content filter. Not a general sanitizer, but it blocks the obvious script vectors. */
export function assertSafeSvg(text, path = "SVG") {
  const s = String(text);
  if (/<\s*(script|foreignObject|iframe|object|embed)\b/i.test(s)) reject("SVG contains active embedded content (script/foreignObject/iframe/object/embed), which is not allowed.", path);
  if (/\son[a-z][a-z0-9_-]*\s*=/i.test(s)) reject("SVG contains inline event-handler attributes, which are not allowed.", path);
  if (/(?:javascript|vbscript)\s*:/i.test(s) || /data\s*:\s*text\/html/i.test(s)) reject("SVG contains an unsafe URL scheme.", path);
  if (/<!DOCTYPE|<!ENTITY/i.test(s)) reject("SVG may not contain a DOCTYPE or ENTITY declaration.", path);
}

const SEO_GUARDED = new Set([
  "index.html", "src/entry-server.tsx", "src/lib/seo.ts", "scripts/gen-seo.mjs", "scripts/generate-discovery.mjs",
  "src/data/info.json", "public/robots.txt", "public/sitemap.xml",
]);

/**
 * Validates the final content of SEO-critical files before a commit is created.
 * Canonical origin is fixed: https://shahan.is-a.dev. The retired host proboy.vercel.app is only allowed
 * in hosting redirect configuration (not in these files).
 */
export function validateGuardedContent(path, buffer) {
  const text = safeDecodeText(buffer);
  if (SEO_GUARDED.has(path) && /proboy\.vercel\.app/i.test(text)) {
    reject("The retired domain proboy.vercel.app may not appear in an SEO-critical file. Use https://shahan.is-a.dev.", path);
  }
  if (path.startsWith("src/data/") && path.endsWith(".json")) {
    try {
      JSON.parse(text);
    } catch {
      reject("This file must remain valid JSON; JSON.parse failed.", path);
    }
  }
  if (path === "index.html") {
    const canonical = /<link\b[^>]*\brel=["']canonical["'][^>]*>/i.exec(text)?.[0] || "";
    if (!canonical) reject("index.html must keep a self-referential canonical link to https://shahan.is-a.dev/.", path);
    const href = /\bhref=["']([^"']+)["']/i.exec(canonical)?.[1] || "";
    if (!href.startsWith("https://shahan.is-a.dev/")) reject("The canonical URL in index.html must use https://shahan.is-a.dev/.", path);
    if ((text.match(/rel=["']canonical["']/gi) || []).length !== 1) reject("index.html must contain exactly one canonical link.", path);
  }
  if (path === "src/data/info.json") {
    let info;
    try { info = JSON.parse(text); } catch { reject("info.json must be valid JSON.", path); }
    if (info?.siteUrl !== OFFICIAL_SITE) reject(`siteUrl must remain exactly ${OFFICIAL_SITE}.`, path);
    if (/proboy\.vercel\.app/i.test(JSON.stringify(info?.seo ?? {}))) reject("The SEO block may not reference the retired domain.", path);
  }
  if (path === "public/robots.txt") {
    if (!/^\s*User-agent:\s*\*/im.test(text)) reject("robots.txt must keep a User-agent: * group.", path);
    if (!/^\s*Sitemap:\s*https:\/\/shahan\.is-a\.dev\/sitemap\.xml\s*$/im.test(text)) reject("robots.txt must keep Sitemap: https://shahan.is-a.dev/sitemap.xml.", path);
  }
  if (path === "public/sitemap.xml") {
    const locs = [...text.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    if (!locs.length) reject("sitemap.xml must contain at least one <loc> entry.", path);
    const bad = locs.find((u) => !u.startsWith(OFFICIAL_SITE + "/") && u !== OFFICIAL_SITE);
    if (bad) reject("Every sitemap URL must use https://shahan.is-a.dev/.", path);
  }
  if (path.startsWith("public/") && extOf(path) === "svg") assertSafeSvg(text, path);
}

/* ------------------------------------------------------------------ GitHub helpers */
function encodeRef(value) {
  return String(value).split("/").map(encodeURIComponent).join("/");
}
function b64urlJson(obj) {
  return Buffer.from(JSON.stringify(obj), "utf8").toString("base64url");
}
function isObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

export function repoEnv(env = {}) {
  const rawKey = String(env.GITHUB_APP_PRIVATE_KEY || "").replace(/\\n/g, "\n").trim();
  const appIdRaw = String(env.GITHUB_APP_ID || "").trim();
  const appId = /^[1-9][0-9]{0,19}$/.test(appIdRaw) ? Number(appIdRaw) : null;
  const keyLooksValid = /-----BEGIN (RSA )?PRIVATE KEY-----/.test(rawKey) && /-----END (RSA )?PRIVATE KEY-----/.test(rawKey);
  const instRaw = String(env.GITHUB_INSTALLATION_ID || "").trim();
  const installationId = /^[1-9][0-9]{0,19}$/.test(instRaw) ? Number(instRaw) : null;
  const rawMb = Number(env.ADMIN_MAX_UPLOAD_MB);
  const maxUploadMb = Number.isFinite(rawMb) && rawMb > 0 ? Math.min(20, Math.max(1, Math.floor(rawMb))) : 3;
  const missing = [];
  if (!appId) missing.push("GITHUB_APP_ID");
  if (!keyLooksValid) missing.push("GITHUB_APP_PRIVATE_KEY");
  return {
    appId,
    privateKey: keyLooksValid ? rawKey : "",
    installationId,
    maxUploadBytes: maxUploadMb * 1024 * 1024,
    maxUploadMb,
    configured: Boolean(appId && keyLooksValid),
    missing,
  };
}

class GitHubRepo {
  constructor(env = {}, { fetchImpl = fetch, now = () => Date.now() } = {}) {
    this.env = env;
    this.cfg = repoEnv(env);
    this.fetchImpl = fetchImpl;
    this.now = now;
    this.installationId = this.cfg.installationId;
    this.token = null;
    this.tokenExpiresAt = 0;
  }

  get configured() {
    return this.cfg.configured;
  }
  requireApp() {
    if (!this.cfg.configured) {
      throw new RepoError(503, "github_not_configured", "The GitHub App is not configured on this server.", { missing: this.cfg.missing });
    }
  }

  #appJwt() {
    const nowSec = Math.floor(this.now() / 1000);
    const header = b64urlJson({ alg: "RS256", typ: "JWT" });
    const payload = b64urlJson({ iat: nowSec - 30, exp: nowSec + 480, iss: this.cfg.appId });
    const signer = crypto.createSign("RSA-SHA256");
    signer.update(`${header}.${payload}`);
    signer.end();
    let signature;
    try {
      signature = signer.sign(this.cfg.privateKey).toString("base64url");
    } catch {
      throw new RepoError(503, "github_app_key_invalid", "The GitHub App private key could not be loaded. Check GITHUB_APP_PRIVATE_KEY.");
    }
    return `${header}.${payload}.${signature}`;
  }

  async #appJson(path, { method = "GET", body } = {}) {
    const res = await this.fetchImpl(API + path, {
      method,
      headers: {
        Accept: "application/vnd.github+json", "X-GitHub-Api-Version": API_VERSION, "User-Agent": "proboy-admin",
        Authorization: `Bearer ${this.#appJwt()}`, ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) throw this.#upstreamError(res, data, path);
    return data;
  }

  async #resolveInstallation() {
    if (this.installationId) return this.installationId;
    let data;
    try {
      data = await this.#appJson(`/repos/${REPO_OWNER}/${REPO_NAME}/installation`);
    } catch (e) {
      if (e instanceof RepoError && e.status === 404) {
        throw new RepoError(503, "github_app_not_installed", "Install the GitHub App on proboy315/prroboy (only that repository) and try again.");
      }
      throw e;
    }
    this.installationId = data.id;
    this.cfg = { ...this.cfg, installationId: data.id };
    return data.id;
  }

  async #accessToken() {
    this.requireApp();
    if (this.token && this.tokenExpiresAt - 30_000 > this.now()) return this.token;
    const installationId = await this.#resolveInstallation();
    let data;
    try {
      data = await this.#appJson(`/app/installations/${installationId}/access_tokens`, {
        method: "POST",
        body: { permissions: { contents: "write", metadata: "read" } },
      });
    } catch (e) {
      if (e instanceof RepoError && e.status === 404) throw new RepoError(503, "github_app_not_installed", "The GitHub App installation was not found for this repository.");
      throw e;
    }
    this.token = data.token;
    this.tokenExpiresAt = data.expires_at ? Date.parse(data.expires_at) : this.now() + 55 * 60 * 1000;
    return this.token;
  }

  #upstreamError(res, data, context = "") {
    const remaining = res.headers.get("x-ratelimit-remaining");
    const msg = String(data?.message || "").slice(0, 260);
    if (res.status === 401) return new RepoError(502, "github_auth_failed", "GitHub rejected the GitHub App credentials. Check the App ID, private key and installation.");
    if (res.status === 403 && remaining === "0") return new RepoError(429, "github_rate_limited", "GitHub API rate limit reached. Try again later.");
    if (res.status === 403) return new RepoError(403, "github_forbidden", msg || "The GitHub App is missing a required permission (Contents: read & write, Metadata: read-only).");
    if (res.status === 404) return new RepoError(404, "github_not_found", msg || "The repository resource was not found.");
    if (res.status === 429) return new RepoError(429, "github_rate_limited", "GitHub secondary rate limit reached. Try again shortly.");
    if (res.status === 409 || res.status === 422) return new RepoError(409, "github_conflict", msg || "GitHub rejected the update because the branch moved or the request was invalid.");
    return new RepoError(502, "github_error", msg || "GitHub API request failed.");
  }

  async #api(path, { method = "GET", body, allow404 = false } = {}) {
    this.requireApp();
    for (let attempt = 0; attempt < 2; attempt++) {
      const token = await this.#accessToken();
      const res = await this.fetchImpl(API + path, {
        method,
        headers: {
          Accept: "application/vnd.github+json", "X-GitHub-Api-Version": API_VERSION, "User-Agent": "proboy-admin",
          Authorization: `Bearer ${token}`, ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      if (res.status === 401 && attempt === 0) { this.token = null; this.tokenExpiresAt = 0; continue; }
      if (allow404 && res.status === 404) return null;
      const data = res.status === 204 ? null : await res.json().catch(() => null);
      if (!res.ok) throw this.#upstreamError(res, data, path);
      return data;
    }
    throw new RepoError(502, "github_auth_failed", "GitHub App authentication failed.");
  }

  /* ---------------- read API ---------------- */
  async getRepoInfo() {
    const data = await this.#api(`/repos/${REPO_OWNER}/${REPO_NAME}`);
    return {
      owner: data.owner?.login || REPO_OWNER, repo: data.name || REPO_NAME, fullName: data.full_name || REPO_FULL,
      private: Boolean(data.private), defaultBranch: data.default_branch || DEFAULT_BRANCH, htmlUrl: data.html_url || `https://github.com/${REPO_FULL}`,
      description: data.description || "", permissions: data.permissions || null, pushedAt: data.pushed_at || null, updatedAt: data.updated_at || null,
    };
  }

  async listBranches() {
    const data = await this.#api(`/repos/${REPO_OWNER}/${REPO_NAME}/branches?per_page=100`);
    return (Array.isArray(data) ? data : []).map((b) => ({ name: b.name, sha: b.commit?.sha || null, protected: Boolean(b.protected) })).filter((b) => b.name);
  }

  async getBranchHead(branch) {
    const b = assertBranch(branch);
    const data = await this.#api(`/repos/${REPO_OWNER}/${REPO_NAME}/git/ref/heads/${encodeRef(b)}`, { allow404: true });
    if (!data) throw new RepoError(404, "branch_not_found", `Branch “${b}” was not found.`);
    const ref = Array.isArray(data) ? data.find((r) => r.ref === `refs/heads/${b}`) || data[0] : data;
    if (!ref?.object?.sha) throw new RepoError(404, "branch_not_found", `Branch “${b}” was not found.`);
    return ref.object.sha;
  }

  async #resolveCommit(ref) {
    const r = String(ref || "");
    if (SHA_RE.test(r)) return r;
    return this.getBranchHead(r);
  }

  async getSnapshot(ref) {
    const commitSha = await this.#resolveCommit(ref);
    const commit = await this.#api(`/repos/${REPO_OWNER}/${REPO_NAME}/git/commits/${commitSha}`);
    const tree = await this.#api(`/repos/${REPO_OWNER}/${REPO_NAME}/git/trees/${commit.tree.sha}?recursive=1`);
    return { commitSha, treeSha: commit.tree.sha, truncated: Boolean(tree.truncated), raw: tree.tree || [] };
  }

  async getBlobBuffer(sha) {
    const data = await this.#api(`/repos/${REPO_OWNER}/${REPO_NAME}/git/blobs/${sha}`);
    if (!data) throw new RepoError(404, "file_not_found", "Blob not found.");
    if (data.encoding === "base64") return Buffer.from(String(data.content || "").replace(/\s+/g, ""), "base64");
    return Buffer.from(String(data.content || ""), "utf8");
  }

  async getTree(ref = DEFAULT_BRANCH) {
    const snapshot = await this.getSnapshot(ref);
    const entries = snapshot.raw.filter((e) => e.type === "blob" || e.type === "tree").map((e) => ({
      path: e.path, type: e.type === "tree" ? "dir" : "file", sha: e.sha, size: e.type === "blob" ? Number(e.size || 0) : 0, mode: e.mode || null,
    }));
    return { ref, commitSha: snapshot.commitSha, treeSha: snapshot.treeSha, truncated: snapshot.truncated, entries };
  }

  async listCommits({ ref = DEFAULT_BRANCH, path = "", perPage = 20 } = {}) {
    const n = Math.min(50, Math.max(1, Number(perPage) || 20));
    const cleanPath = path ? validateRepoPath(path) : "";
    const r = String(ref || "");
    if (!SHA_RE.test(r)) assertBranch(r);
    const q = new URLSearchParams({ sha: r, per_page: String(n) });
    if (cleanPath) q.set("path", cleanPath);
    const data = await this.#api(`/repos/${REPO_OWNER}/${REPO_NAME}/commits?${q.toString()}`);
    return (Array.isArray(data) ? data : []).map((c) => ({
      sha: c.sha, message: String(c.commit?.message || ""), authorName: c.commit?.author?.name || c.author?.login || "Unknown",
      authorLogin: c.author?.login || null, date: c.commit?.author?.date || c.commit?.committer?.date || "", htmlUrl: c.html_url || `https://github.com/${REPO_FULL}/commit/${c.sha}`,
      parents: (c.parents || []).map((p) => p.sha),
    }));
  }

  async #commitDetail(sha) {
    if (!SHA_RE.test(sha)) throw new RepoError(400, "invalid_ref", "Invalid commit SHA.");
    return this.#api(`/repos/${REPO_OWNER}/${REPO_NAME}/commits/${sha}`);
  }

  #snapshotMap(snapshot) {
    const map = new Map();
    for (const e of snapshot.raw) if (e.type === "blob") map.set(e.path, { mode: e.mode || "100644", sha: e.sha, size: Number(e.size || 0) });
    return map;
  }

  #findEntry(snapshot, path) {
    const p = validateRepoPath(path);
    return snapshot.raw.find((e) => e.type === "blob" && e.path === p) || null;
  }

  decodeFile(path, buffer) {
    const e = extOf(path);
    const binaryExt = (IMAGE_EXT.has(e) && e !== "svg") || VIDEO_EXT.has(e) || AUDIO_EXT.has(e) || ["pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "zip", "gz", "tar", "woff", "woff2", "ttf", "otf", "eot", "jar", "exe", "bin", "wasm"].includes(e);
    const sample = buffer.subarray(0, 8192);
    const hasNul = sample.includes(0);
    const binary = binaryExt || (!TEXT_EXT.has(e) && hasNul);
    if (binary) return { text: null, binary: true, tooLarge: false };
    if (buffer.length > MAX_EDIT_BYTES) return { text: null, binary: false, tooLarge: true };
    const text = buffer.toString("utf8");
    return { text, binary: false, tooLarge: false };
  }

  async readFile(path, ref = DEFAULT_BRANCH) {
    const p = validateRepoPath(path);
    const snapshot = await this.getSnapshot(ref);
    const entry = this.#findEntry(snapshot, p);
    if (!entry) throw new RepoError(404, "file_not_found", `“${p}” was not found on ${String(ref).slice(0, 40)}.`);
    const buffer = await this.getBlobBuffer(entry.sha);
    return {
      path: p, ref: String(ref), branch: SHA_RE.test(String(ref)) ? null : String(ref), commitSha: snapshot.commitSha, sha: entry.sha, size: buffer.length, mode: entry.mode,
      mime: mimeFor(p), ...this.decodeFile(p, buffer),
    };
  }

  async downloadFile(path, ref = DEFAULT_BRANCH) {
    const p = validateRepoPath(path);
    const snapshot = await this.getSnapshot(ref);
    const entry = this.#findEntry(snapshot, p);
    if (!entry) throw new RepoError(404, "file_not_found", `“${p}” was not found.`);
    const buffer = await this.getBlobBuffer(entry.sha);
    if (buffer.length > 20 * 1024 * 1024) throw new RepoError(413, "file_too_large", "This file is too large for the API download path. Use the GitHub raw URL from the repository view.");
    return { buffer, name: p.split("/").pop(), mime: mimeFor(p), sha: entry.sha, commitSha: snapshot.commitSha };
  }

  /* ---------------- backup snapshots ---------------- */
  async listBackups() {
    const branches = await this.listBranches();
    return branches.filter((b) => b.name.startsWith(BACKUP_PREFIX)).sort((a, b) => (a.name < b.name ? 1 : -1)).map((b) => ({
      name: b.name, sha: b.sha, htmlUrl: `https://github.com/${REPO_FULL}/tree/${b.name}`, createdAt: this.#backupTime(b.name),
    }));
  }

  #backupTime(name) {
    const m = /^admin-backup\/(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})Z/.exec(name);
    if (!m) return null;
    return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6]));
  }

  async createBackup(branch, sha, { label = "" } = {}) {
    assertBranch(branch);
    const d = new Date(this.now());
    const iso = d.toISOString();
    const base = `${BACKUP_PREFIX}${iso.slice(0, 10).replace(/-/g, "")}-${iso.slice(11, 19).replace(/:/g, "")}Z`;
    let lastErr = null;
    for (let n = 0; n < 8; n++) {
      const name = n === 0 ? base : `${base}-${n}`;
      try {
        await this.#api(`/repos/${REPO_OWNER}/${REPO_NAME}/git/refs`, { method: "POST", body: { ref: `refs/heads/${name}`, sha } });
        return { name, sha, htmlUrl: `https://github.com/${REPO_FULL}/tree/${name}`, label: label || "Manual backup", createdAt: this.now() };
      } catch (e) {
        lastErr = e;
        if (!(e instanceof RepoError && e.status === 409)) throw e;
      }
    }
    throw lastErr || new RepoError(409, "backup_failed", "Could not allocate a unique backup ref name.");
  }

  async backupNow(branch = DEFAULT_BRANCH) {
    assertBranch(branch);
    const head = await this.getBranchHead(branch);
    return this.createBackup(branch, head, { label: "Manual backup" });
  }

  /* ---------------- commit engine ---------------- */
  #normalizeOp(raw, i) {
    if (!isObject(raw)) throw new RepoError(400, "invalid_operation", `Operation ${i + 1} is not an object.`);
    const kind = String(raw.op || raw.type || "");
    if (!["write", "delete", "move", "copy", "mkdir"].includes(kind)) throw new RepoError(400, "invalid_operation", `Operation ${i + 1} has an unsupported type.`);
    return { kind, raw };
  }

  #conflict(code, message, extra = {}) {
    return new RepoError(409, code, message, extra);
  }

  #notFound(message) {
    return new RepoError(404, "not_found", message);
  }

  #children(map, dir) {
    return [...map.keys()].filter((k) => k.startsWith(dir + "/"));
  }

  /** Returns [filePaths] when path is a file, or all blobs under a directory path. Empty if absent. */
  #subtreeFiles(map, path) {
    if (map.has(path)) return [path];
    return [...map.keys()].filter((k) => k.startsWith(path + "/"));
  }

  #ancestorCollision(map, path) {
    const parts = path.split("/");
    for (let i = 1; i < parts.length; i++) {
      const ancestor = parts.slice(0, i).join("/");
      if (map.has(ancestor)) return ancestor;
    }
    return null;
  }

  #destinationQuestions(map, to, { exclude = [] } = {}) {
    const ex = new Set(exclude);
    if (ex.has(to)) return null;
    const prefix = to + "/";
    for (const [key, entry] of map) {
      if (ex.has(key)) continue;
      if (key === to) return { kind: "file", key, entry };
      if (key.startsWith(prefix)) return { kind: "dir", key };
    }
    const ancestor = this.#ancestorCollision(map, to);
    if (ancestor && !ex.has(ancestor)) return { kind: "ancestor", key: ancestor };
    return null;
  }

  /**
   * Atomically applies reviewed operations to a branch.
   * input: { branch, baseSha, message, confirm:"COMMIT", ops:[...], bulkConfirm?, createBackup? }
   */
  async commitChanges(input) {
    this.requireApp();
    if (!isObject(input)) throw new RepoError(400, "bad_request", "Missing commit request body.");
    const branch = assertBranch(input.branch, { write: true });
    if (input.confirm !== "COMMIT") throw new RepoError(400, "confirmation_required", "Commit confirmation is required.");
    const message = validateCommitMessage(input.message);
    if (!Array.isArray(input.ops) || input.ops.length === 0) throw new RepoError(400, "nothing_to_commit", "There are no changes to commit.");
    if (input.ops.length > MAX_OPS) throw new RepoError(400, "too_many_operations", `A single commit is limited to ${MAX_OPS} queued operations.`);
    const baseSha = String(input.baseSha || "");
    if (!SHA_RE.test(baseSha)) throw new RepoError(428, "base_sha_required", "Reload the repository before committing so the base version is known.");

    const currentHead = await this.getBranchHead(branch);
    if (currentHead !== baseSha) {
      throw new RepoError(409, "conflict", "The branch has newer commits than the version you reviewed. Pull the latest changes, review again and recommit.", { currentHead, expectedBase: baseSha });
    }

    const snapshot = await this.getSnapshot(baseSha);
    if (snapshot.truncated) throw new RepoError(503, "tree_too_large", "This repository tree is too large to edit atomically through the API.");
    const baseMap = this.#snapshotMap(snapshot);
    const map = new Map([...baseMap].map(([k, v]) => [k, { ...v }]));
    const placeholders = [];
    const notes = [];
    let destructive = false;
    let deletedCount = 0;
    let uploadedCount = 0;

    for (let i = 0; i < input.ops.length; i++) {
      const { kind, raw } = this.#normalizeOp(input.ops[i], i);

      if (kind === "mkdir") {
        const dir = validateRepoPath(raw.path);
        if (map.has(dir)) throw this.#conflict("path_exists", `A file already exists at “${dir}”.`);
        if (this.#children(map, dir).length || this.#subtreeFiles(map, dir).length) continue; // folder already exists
        const ancestor = this.#ancestorCollision(map, dir + "/.gitkeep");
        if (ancestor) throw this.#conflict("path_exists", `“${ancestor}” is a file, so “${dir}” cannot be created as a folder.`);
        const ph = `${dir}/.gitkeep`;
        map.set(ph, { mode: "100644", sha: null, size: 0, placeholder: true, pendingBuffer: Buffer.alloc(0), explicitKeep: true });
        placeholders.push({ dir, ph });
        notes.push(`Created folder ${dir} with a .gitkeep placeholder (Git cannot store empty folders).`);
        continue;
      }

      if (kind === "write") {
        const path = validateRepoPath(raw.path);
        if (!Buffer.isBuffer(raw.content) && typeof raw.content !== "string") throw new RepoError(400, "invalid_content", `Operation ${i + 1}: missing file content.`);
        const encoding = raw.encoding === "base64" ? "base64" : "utf8";
        const buffer = encoding === "base64" ? Buffer.from(raw.content, "base64") : Buffer.from(String(raw.content), "utf8");
        const existing = map.get(path);
        const expect = raw.expectedSha === null ? null : (typeof raw.expectedSha === "string" && /^[0-9a-f]{40}$/i.test(raw.expectedSha) ? raw.expectedSha.toLowerCase() : undefined);
        if (expect === undefined) throw new RepoError(428, "expected_sha_required", `Operation ${i + 1} (${path}) must include expectedSha: the blob SHA you reviewed, or null for a new file.`);
        if (existing && existing.mode === "120000") throw this.#conflict("unsupported_file", `“${path}” is a symbolic link; editing links is not supported here.`);
        if (expect === null) {
          if (existing) throw this.#conflict("path_exists", `“${path}” already exists. Reload it and confirm replacement explicitly.`);
          const ancestor = this.#ancestorCollision(map, path);
          if (ancestor) throw this.#conflict("path_exists", `“${ancestor}” is a file, so “${path}” cannot be created beneath it.`);
        } else if (!existing) {
          throw this.#conflict("file_missing", `“${path}” no longer exists at the reviewed version.`);
        } else if (existing.sha !== expect) {
          throw this.#conflict("file_changed", `“${path}” differs from the version you reviewed. Pull the latest version and review again.`);
        }
        const isUpload = raw.upload === true;
        const limit = isUpload ? this.cfg.maxUploadBytes : MAX_EDIT_BYTES;
        if (buffer.length > limit) {
          const mb = (limit / (1024 * 1024)).toFixed(1);
          throw new RepoError(413, "file_too_large", `“${path}” is larger than the ${isUpload ? `${mb} MB upload limit` : `${mb} MB edit limit`}.`);
        }
        if (isUpload) {
          if (!path.startsWith("public/")) throw reject("Uploads through the media library must be inside public/.", path);
          if (!MEDIA_EXT.has(extOf(path))) throw reject("This file type is not an allowed media/document upload. Use the code editor to create source files.", path);
          if (extOf(path) === "svg") assertSafeSvg(buffer.toString("utf8"), path);
          uploadedCount++;
        }
        map.set(path, { mode: existing?.mode === "100755" ? "100755" : "100644", sha: null, size: buffer.length, pendingBuffer: buffer });
        continue;
      }

      if (kind === "delete") {
        const path = validateRepoPath(raw.path);
        const files = this.#subtreeFiles(map, path);
        if (!files.length) throw this.#notFound(`“${path}” no longer exists in the reviewed tree.`);
        const isDir = !map.has(path);
        if (isDir && files.length && raw.recursive !== true) throw new RepoError(400, "recursive_required", `“${path}” is a folder; confirm recursive deletion.`);
        if (files.length > MAX_AUTO_DELETE && raw.bulkConfirm !== "DELETE") {
          throw new RepoError(428, "bulk_delete_confirmation_required", `Deleting “${path}” removes ${files.length} files. Type DELETE to confirm this bulk deletion.`, { count: files.length });
        }
        if (!isDir && raw.expectedSha !== undefined && raw.expectedSha !== null) {
          const cur = map.get(path);
          if (cur?.sha !== raw.expectedSha) throw this.#conflict("file_changed", `“${path}” differs from the version you reviewed.`);
        }
        for (const f of files) map.delete(f);
        destructive = true;
        deletedCount += files.length;
        notes.push(`Deleted ${isDir ? `folder ${path} (${files.length} files)` : path}.`);
        continue;
      }

      if (kind === "move" || kind === "copy") {
        const from = validateRepoPath(raw.from);
        const to = validateRepoPath(raw.to);
        if (from === to) throw new RepoError(400, "invalid_operation", `Source and destination are the same for “${from}”.`);
        if (to.startsWith(from + "/")) throw new RepoError(400, "invalid_move", `“${to}” cannot be placed inside its own source “${from}”.`);
        const files = this.#subtreeFiles(map, from);
        if (!files.length) throw this.#notFound(`Source “${from}” no longer exists in the reviewed tree.`);
        const isDir = !map.has(from);
        const entries = files.map((f) => ({ f, entry: map.get(f), dest: isDir ? to + f.slice(from.length) : to, prefix: isDir }));
        for (const item of entries) validateRepoPath(item.dest);
        // Destination checks happen against the tree with the source removed, so case-only renames are possible.
        const probe = new Map(map);
        for (const f of files) probe.delete(f);
        for (const item of entries) {
          const q = this.#destinationQuestions(probe, item.dest);
          if (q) {
            if (kind === "copy" || q.kind !== "file" || raw.overwrite !== true) {
              throw this.#conflict("path_exists", `Destination “${item.dest}” already exists. Choose a new path or confirm a single-file replacement explicitly.`);
            }
            if (raw.overwriteConfirm !== "REPLACE") throw new RepoError(428, "replace_confirmation_required", `Replacing “${item.dest}” requires the explicit REPLACE confirmation.`);
          }
          // Check ancestors inside the probe map as well.
          const anc = this.#ancestorCollision(probe, item.dest);
          if (anc) throw this.#conflict("path_exists", `“${anc}” is a file, so “${item.dest}” cannot be created beneath it.`);
        }
        if (kind === "move" && raw.overwrite === true) {
          for (const item of entries) if (probe.has(item.dest)) { probe.delete(item.dest); destructive = true; }
        }
        for (const item of entries) map.delete(item.f);
        for (const item of entries) {
          map.set(item.dest, { ...item.entry });
          if (kind === "move" && item.dest.startsWith("public/") && MEDIA_EXT.has(extOf(item.dest)) === false) notes.push(`Moved ${item.f} to ${item.dest} (non-media path).`);
        }
        notes.push(`${kind === "move" ? "Moved" : "Copied"} ${isDir ? `folder ${from} (${files.length} files)` : from} to ${to}.`);
        continue;
      }
    }

    // Drop placeholders for folders that received real files later in the same commit.
    for (const { dir, ph } of placeholders) {
      const entry = map.get(ph);
      if (!entry?.placeholder) continue;
      const others = [...map.keys()].filter((k) => k !== ph && k.startsWith(dir + "/"));
      if (others.length) map.delete(ph);
    }

    // Validate every changed guarded file against its final content.
    for (const [p, entry] of map) {
      const base = baseMap.get(p);
      const changed = !base || base.sha !== entry.sha || base.mode !== entry.mode || entry.pendingBuffer !== undefined || entry.placeholder;
      if (!changed) continue;
      const mustGuard = SEO_GUARDED.has(p) || (p.startsWith("src/data/") && p.endsWith(".json")) || (p.startsWith("public/") && extOf(p) === "svg");
      if (!mustGuard) continue;
      const buffer = entry.pendingBuffer !== undefined ? entry.pendingBuffer : await this.getBlobBuffer(entry.sha);
      validateGuardedContent(p, buffer);
    }

    // Create blobs for pending content (including copied/moved pending entries).
    for (const entry of new Set(map.values())) {
      if (entry.pendingBuffer === undefined) continue;
      const data = await this.#api(`/repos/${REPO_OWNER}/${REPO_NAME}/git/blobs`, { method: "POST", body: { content: entry.pendingBuffer.toString("base64"), encoding: "base64" } });
      entry.size = entry.pendingBuffer.length;
      delete entry.pendingBuffer;
      entry.sha = data.sha;
    }

    const treeEntries = [];
    const changed = [];
    for (const [p, entry] of map) {
      const base = baseMap.get(p);
      if (!base || base.sha !== entry.sha || base.mode !== entry.mode) {
        treeEntries.push({ path: p, mode: entry.mode || "100644", type: "blob", sha: entry.sha });
        changed.push({ path: p, change: base ? "modified" : "added", size: entry.size });
      }
    }
    for (const [p, base] of baseMap) {
      if (!map.has(p)) {
        treeEntries.push({ path: p, mode: base.mode || "100644", type: "blob", sha: null });
        changed.push({ path: p, change: "deleted", size: base.size });
      }
    }
    if (!treeEntries.length) throw new RepoError(400, "nothing_to_commit", "These operations do not change the reviewed tree.");
    if (changed.length > 2000) throw new RepoError(413, "commit_too_large", "This commit would change more than 2000 files. Split it into smaller commits.");
    changed.sort((a, b) => a.path.localeCompare(b.path));

    const major = changed.length > BACKUP_MAJOR_CHANGES;
    let backup = null;
    if (destructive || major || input.createBackup === true) {
      backup = await this.createBackup(branch, baseSha, { label: destructive ? "Automatic pre-delete backup" : major ? "Automatic pre-major-change backup" : "Requested pre-commit backup" });
    }

    const newTree = await this.#api(`/repos/${REPO_OWNER}/${REPO_NAME}/git/trees`, { method: "POST", body: { base_tree: snapshot.treeSha, tree: treeEntries } });
    const newCommit = await this.#api(`/repos/${REPO_OWNER}/${REPO_NAME}/git/commits`, { method: "POST", body: { message, tree: newTree.sha, parents: [baseSha] } });
    try {
      await this.#api(`/repos/${REPO_OWNER}/${REPO_NAME}/git/refs/heads/${encodeRef(branch)}`, { method: "PATCH", body: { sha: newCommit.sha, force: false } });
    } catch (e) {
      let newest = null;
      try { newest = await this.getBranchHead(branch); } catch { /* ignore */ }
      throw new RepoError(409, "conflict", "GitHub rejected the branch update because it moved while you were committing. Pull the latest changes and review again.", { currentHead: newest, backup: backup?.name || null });
    }

    return {
      ok: true, branch, sha: newCommit.sha, previousSha: baseSha, treeSha: newTree.sha, message,
      htmlUrl: `https://github.com/${REPO_FULL}/commit/${newCommit.sha}`, backup, backupCreated: Boolean(backup),
      changedCount: changed.length, changed: changed.slice(0, 300), changedTruncated: changed.length > 300,
      notes: [...notes, ...(backup ? [`Backup snapshot created at ${backup.name} (points at ${baseSha.slice(0, 7)}).`] : [])],
      deletions: deletedCount, uploads: uploadedCount, destructive,
    };
  }

  /* ---------------- dashboard ---------------- */
  async dashboard() {
    this.requireApp();
    const info = await this.getRepoInfo();
    const [branches, snapshot, commits, backups] = await Promise.all([
      this.listBranches(), this.getSnapshot(info.defaultBranch), this.listCommits({ ref: info.defaultBranch, perPage: 6 }), this.listBackups(),
    ]);
    const baseMap = this.#snapshotMap(snapshot);
    const readText = async (p) => {
      const e = baseMap.get(p);
      if (!e) return null;
      const buf = await this.getBlobBuffer(e.sha);
      return buf.toString("utf8");
    };
    let sitemapUrls = null;
    try {
      const xml = await readText("public/sitemap.xml");
      if (xml) sitemapUrls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).filter((u) => u.startsWith(OFFICIAL_SITE)).length;
    } catch { /* optional */ }
    let projectCount = null;
    try {
      const json = await readText("src/data/projects.json");
      if (json) { const p = JSON.parse(json); if (Array.isArray(p)) projectCount = p.length; }
    } catch { /* optional */ }
    const media = { images: 0, videos: 0, audio: 0, documents: 0, totalBytes: 0, files: 0 };
    for (const [p, e] of baseMap) {
      if (!p.startsWith("public/")) continue;
      const k = mediaKind(p);
      if (!k) continue;
      media.files++;
      media[k === "document" ? "documents" : k === "image" ? "images" : k === "video" ? "videos" : "audio"]++;
      media.totalBytes += Number(e.size || 0);
    }
    const recentChanges = [];
    for (const c of commits.slice(0, 4)) {
      try {
        const detail = await this.#commitDetail(c.sha);
        for (const f of detail.files || []) recentChanges.push({ sha: c.sha, shortSha: c.sha.slice(0, 7), path: f.filename, status: f.status, additions: f.additions, deletions: f.deletions, date: c.date, message: c.message.split("\n")[0] });
      } catch { /* optional per-commit detail */ }
    }
    return {
      repository: {
        ...info, branchCount: branches.length, branches: branches.filter((b) => !b.name.startsWith(BACKUP_PREFIX)).map((b) => b.name),
        currentHead: snapshot.commitSha, treeSha: snapshot.treeSha, treeBytes: [...baseMap.values()].reduce((n, e) => n + Number(e.size || 0), 0), fileCount: baseMap.size,
        recentCommits: commits, recentChanges: recentChanges.slice(0, 24), backups,
      },
      stats: { totalPages: sitemapUrls, projects: projectCount, media },
    };
  }
}

export function createGitHub(env = {}, options = {}) {
  return new GitHubRepo(env, options);
}

export { MAX_EDIT_BYTES, MAX_OPS, MAX_AUTO_DELETE, BACKUP_MAJOR_CHANGES };
