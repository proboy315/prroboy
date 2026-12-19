// Browser-side, zero-environment GitHub access for the PROBOY owner console.
//
// The site ships no GitHub credential. The owner enters a GitHub token and a login password in
// /admin; the token is encrypted with AES-256-GCM under a PBKDF2-SHA-256 key made from that
// password. Only the encrypted value is kept in a first-party cookie. The plaintext token exists
// in page memory for the current page life only and is sent only to https://api.github.com.
import { info } from "./data";

const API_BASE = "https://api.github.com";
export const CONNECTION_COOKIE = "pb_github_admin_v1";
export const DEFAULT_OWNER = "proboy315";
export const DEFAULT_REPO = "prroboy";
export const PROJECTS_PATH = "src/data/projects.json";
export const ADMIN_PAGE_TITLE = `GitHub Admin | ${info.brand}`;
export const ADMIN_PAGE_DESCRIPTION =
  "Private, browser-side GitHub owner console for editing files, pushing commits and adding projects. Indexing is disabled.";

const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;
const PBKDF2_ITERATIONS = 310_000;
const MAX_FILE_BYTES = 4_000_000;

export type AdminErrorCode =
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "conflict"
  | "invalid"
  | "network"
  | "crypto"
  | "cookie"
  | "rate_limit"
  | "request_failed";

export class GitHubAdminError extends Error {
  code: AdminErrorCode;
  status: number;
  constructor(message: string, code: AdminErrorCode = "request_failed", status = 0) {
    super(message);
    this.name = "GitHubAdminError";
    this.code = code;
    this.status = status;
  }
}

export function adminErrorText(error: unknown): string {
  if (error instanceof GitHubAdminError) return error.message;
  if (error instanceof Error) return error.message;
  return "Something went wrong. Please try again.";
}

/* ------------------------------------------------------------------ bytes / text */

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(copy).set(bytes);
  return copy;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value.replace(/\s+/g, ""));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function base64UrlFromBytes(bytes: Uint8Array): string {
  return bytesToBase64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function bytesFromBase64Url(value: string): Uint8Array {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (value.length % 4)) % 4);
  return base64ToBytes(padded);
}

/* ------------------------------------------------------------------ connection vault */

export type StoredConnection = {
  v: 1;
  owner: string;
  repo: string;
  branch: string;
  login: string;
  createdAt: number;
  kdf: "PBKDF2-SHA-256";
  iterations: number;
  salt: string;
  iv: string;
  /** AES-GCM ciphertext of the GitHub token, base64url. Never plaintext. */
  token: string;
};

export type ConnectionSummary = Pick<StoredConnection, "owner" | "repo" | "branch" | "login" | "createdAt">;

export const connectionSummary = (connection: StoredConnection): ConnectionSummary => ({
  owner: connection.owner,
  repo: connection.repo,
  branch: connection.branch,
  login: connection.login,
  createdAt: connection.createdAt,
});

function getDocument(): Document | null {
  return typeof document === "undefined" ? null : document;
}

function secureSuffix(): string {
  return typeof location !== "undefined" && location.protocol === "https:" ? "; Secure" : "";
}

function readRawCookie(name: string): string | null {
  const doc = getDocument();
  if (!doc) return null;
  const prefix = `${name}=`;
  for (const part of doc.cookie.split("; ")) {
    if (part.startsWith(prefix)) return part.slice(prefix.length);
  }
  return null;
}

/** True when a first-party cookie can be written and read back in this browser context. */
export function cookieSupport(): boolean {
  const doc = getDocument();
  if (!doc) return false;
  const probe = "pb_gh_cookie_probe";
  const secure = secureSuffix();
  doc.cookie = `${probe}=1; Max-Age=60; Path=/; SameSite=Strict${secure}`;
  const ok = (doc.cookie || "").split("; ").some((part) => part === `${probe}=1`);
  doc.cookie = `${probe}=; Max-Age=0; Path=/; SameSite=Strict${secure}`;
  return ok;
}

function parseStoredConnection(raw: string): StoredConnection | null {
  try {
    const value = JSON.parse(decodeURIComponent(raw)) as Partial<StoredConnection>;
    if (value.v !== 1) return null;
    if (![value.owner, value.repo, value.branch, value.login, value.salt, value.iv, value.token].every((item) => typeof item === "string" && item)) {
      return null;
    }
    if (value.kdf !== "PBKDF2-SHA-256" || typeof value.iterations !== "number" || !Number.isFinite(value.iterations)) return null;
    if (value.iterations < 10_000 || value.iterations > 5_000_000) return null;
    if (typeof value.createdAt !== "number") return null;
    return value as StoredConnection;
  } catch {
    return null;
  }
}

export function loadStoredConnection(): StoredConnection | null {
  const raw = readRawCookie(CONNECTION_COOKIE);
  return raw ? parseStoredConnection(raw) : null;
}

export function saveStoredConnection(connection: StoredConnection): void {
  const doc = getDocument();
  if (!doc) throw new GitHubAdminError("The browser cookie store is not available.", "cookie");
  doc.cookie = `${CONNECTION_COOKIE}=${encodeURIComponent(JSON.stringify(connection))}; Max-Age=${COOKIE_MAX_AGE_SECONDS}; Path=/; SameSite=Strict${secureSuffix()}`;
  if (!readRawCookie(CONNECTION_COOKIE)) {
    throw new GitHubAdminError(
      "The browser blocked the login cookie. Allow first-party cookies for this site and open /admin directly over HTTPS.",
      "cookie",
    );
  }
}

export function clearStoredConnection(): void {
  const doc = getDocument();
  if (!doc) return;
  doc.cookie = `${CONNECTION_COOKIE}=; Max-Age=0; Path=/; SameSite=Strict${secureSuffix()}`;
}

async function subtleOrThrow(): Promise<SubtleCrypto> {
  if (typeof crypto === "undefined" || !crypto.subtle) {
    throw new GitHubAdminError(
      "Browser encryption is unavailable here. Open the admin directly over HTTPS or on localhost.",
      "crypto",
    );
  }
  return crypto.subtle;
}

async function deriveKey(password: string, salt: Uint8Array, iterations: number): Promise<CryptoKey> {
  const subtle = await subtleOrThrow();
  const material = await subtle.importKey("raw", toArrayBuffer(encoder.encode(password)), "PBKDF2", false, [
    "deriveKey",
  ]);
  return subtle.deriveKey(
    { name: "PBKDF2", salt: toArrayBuffer(salt), iterations, hash: "SHA-256" },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

export async function sealConnectionToken(
  token: string,
  password: string,
): Promise<Pick<StoredConnection, "kdf" | "iterations" | "salt" | "iv" | "token">> {
  if (password.length < 8) throw new GitHubAdminError("Choose a password with at least 8 characters.", "invalid");
  if (!token.trim()) throw new GitHubAdminError("Enter a GitHub token first.", "invalid");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt, PBKDF2_ITERATIONS);
  const subtle = await subtleOrThrow();
  const cipher = await subtle.encrypt(
    { name: "AES-GCM", iv: toArrayBuffer(iv) },
    key,
    toArrayBuffer(encoder.encode(token.trim())),
  );
  return {
    kdf: "PBKDF2-SHA-256",
    iterations: PBKDF2_ITERATIONS,
    salt: base64UrlFromBytes(salt),
    iv: base64UrlFromBytes(iv),
    token: base64UrlFromBytes(new Uint8Array(cipher)),
  };
}

/** Return the plaintext token, or throw a generic credential error when decryption fails. */
export async function openConnectionToken(connection: StoredConnection, password: string): Promise<string> {
  try {
    const salt = bytesFromBase64Url(connection.salt);
    const iv = bytesFromBase64Url(connection.iv);
    const key = await deriveKey(password, salt, connection.iterations);
    const subtle = await subtleOrThrow();
    const plain = await subtle.decrypt(
      { name: "AES-GCM", iv: toArrayBuffer(iv) },
      key,
      toArrayBuffer(bytesFromBase64Url(connection.token)),
    );
    return decoder.decode(plain);
  } catch (error) {
    if (error instanceof GitHubAdminError && error.code === "crypto") throw error;
    throw new GitHubAdminError("Incorrect username or password.", "unauthorized", 401);
  }
}

/* ------------------------------------------------------------------ GitHub REST */

export type GitHubUser = { login: string; name?: string | null; avatar_url?: string };
export type RepoSummary = {
  name: string;
  full_name: string;
  private: boolean;
  default_branch: string;
  html_url: string;
  description?: string | null;
  pushed_at?: string | null;
  owner?: { login?: string };
  permissions?: { admin?: boolean; push?: boolean; pull?: boolean };
};
export type AccessCheck = { repo: RepoSummary; user: GitHubUser; canPush: boolean };

type GitHubInit = { method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE"; body?: unknown };

function apiMessage(data: unknown): string {
  if (data && typeof data === "object" && "message" in data) {
    return String((data as { message?: unknown }).message ?? "").slice(0, 240);
  }
  return "";
}

function toGitHubError(status: number, data: unknown, retryAfter: string | null): GitHubAdminError {
  const detail = apiMessage(data);
  if (status === 401) {
    return new GitHubAdminError(
      "GitHub rejected the token (401). It may be wrong, expired, revoked or not allowed to access this repository.",
      "unauthorized",
      status,
    );
  }
  if (status === 403) {
    if (retryAfter) {
      return new GitHubAdminError(
        `GitHub's API rate limit was reached. Try again in about ${retryAfter} seconds.`,
        "rate_limit",
        403,
      );
    }
    return new GitHubAdminError(
      `GitHub refused the request (403). For a fine-grained token, grant repository access and Contents: Read and write, Metadata: Read (and Workflows: Read and write to edit .github/workflows).${detail ? ` GitHub says: ${detail}` : ""}`,
      "forbidden",
      403,
    );
  }
  if (status === 404) {
    return new GitHubAdminError(
      "GitHub could not find that repository or file (404). Check the owner, repository name, branch and token access.",
      "not_found",
      404,
    );
  }
  if (status === 409 || status === 422) {
    return new GitHubAdminError(
      `GitHub could not apply this change (${status}).${detail ? ` ${detail}` : " The file or branch may have changed."}`,
      "invalid",
      status,
    );
  }
  return new GitHubAdminError(
    `GitHub request failed (${status}).${detail ? ` ${detail}` : ""}`,
    "request_failed",
    status,
  );
}

async function gh<T>(token: string, path: string, init: GitHubInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    Authorization: `Bearer ${token}`,
  };
  if (init.body !== undefined) headers["Content-Type"] = "application/json";
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method: init.method ?? "GET",
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      cache: "no-store",
      credentials: "omit",
      referrerPolicy: "no-referrer",
    });
  } catch {
    throw new GitHubAdminError("Could not reach GitHub. Check your internet connection and try again.", "network");
  }
  const text = await response.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }
  if (!response.ok) {
    let seconds: string | null = null;
    if (response.status === 403) {
      const remaining = response.headers.get("x-ratelimit-remaining");
      const retryAfterHeader = response.headers.get("retry-after");
      const reset = response.headers.get("x-ratelimit-reset");
      if (retryAfterHeader) seconds = retryAfterHeader;
      else if (remaining === "0" && reset) {
        const wait = Number(reset) * 1000 - Date.now();
        seconds = String(Math.max(1, Math.ceil(wait / 1000)));
      }
    }
    // A 403 with remaining quota is a permission problem, not a rate limit; keep it that way.
    throw toGitHubError(response.status, data, seconds);
  }
  return data as T;
}

function repoBase(owner: string, repo: string): string {
  return `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
}

function encodePath(value: string): string {
  return value.split("/").map(encodeURIComponent).join("/");
}

function checkRepoPart(value: string, label: string): string {
  const clean = value.trim();
  if (!clean || /[\s/\\]/.test(clean)) throw new GitHubAdminError(`Enter a valid GitHub ${label}.`, "invalid");
  return clean;
}

/** Verify that a token can read the repository and report whether it can push. */
export async function verifyGitHubAccess(token: string, owner: string, repo: string): Promise<AccessCheck> {
  const cleanToken = token.trim();
  if (!cleanToken) throw new GitHubAdminError("Enter a GitHub token.", "invalid");
  const cleanOwner = checkRepoPart(owner, "owner");
  const cleanRepo = checkRepoPart(repo, "repository name");
  const user = await gh<GitHubUser>(cleanToken, "/user");
  const repository = await gh<RepoSummary>(
    cleanToken,
    `${repoBase(cleanOwner, cleanRepo)}`,
  );
  return { repo: repository, user, canPush: repository.permissions?.push !== false };
}

async function listPages<T>(token: string, path: string, signal: AbortSignal) {
  const items: T[] = [];
  for (let page = 1; ; page++) {
    signal.throwIfAborted();
    const batch = await gh<T[]>(token, `${path}${path.includes('?') ? '&' : '?'}per_page=100&page=${page}`);
    items.push(...batch);
    if (batch.length < 100) return items;
  }
}

export function listRepositories(token: string, signal: AbortSignal) {
  return listPages<RepoSummary>(token, '/user/repos?sort=full_name&direction=asc', signal);
}

export function listBranches(token: string, owner: string, repo: string, signal: AbortSignal) {
  return listPages<{name: string}>(token, `${repoBase(owner, repo)}/branches`, signal);
}

/* ------------------------------------------------------------------ repository snapshot */

export type GitHubTreeFile = { path: string; sha: string; size: number; mode: string };

export type GitHubSnapshot = {
  owner: string;
  repo: string;
  branch: string;
  headSha: string;
  treeSha: string;
  entries: GitHubTreeFile[];
};

type TreeApiEntry = { path?: string; mode?: string; type?: string; sha?: string; size?: number };
type TreeApiResponse = { sha?: string; truncated?: boolean; tree?: TreeApiEntry[] };
type RefResponse = { object?: { sha?: string } };
type CommitResponse = { sha?: string; tree?: { sha?: string } };
type BlobResponse = { sha?: string; size?: number; content?: string; encoding?: string };

/** Read the branch, its head commit and the complete recursive file list in a few API calls. */
export async function loadSnapshot(token: string, connection: StoredConnection, regularOnly = false): Promise<GitHubSnapshot> {
  const base = repoBase(connection.owner, connection.repo);
  const ref = await gh<RefResponse>(token, `${base}/git/ref/heads/${encodePath(connection.branch)}`);
  const headSha = ref.object?.sha;
  if (!headSha) throw new GitHubAdminError("GitHub did not return a head commit for this branch.", "invalid");
  const commit = await gh<CommitResponse>(token, `${base}/git/commits/${headSha}`);
  const treeSha = commit.tree?.sha;
  if (!treeSha) throw new GitHubAdminError("GitHub did not return a tree for this commit.", "invalid");
  const tree = await gh<TreeApiResponse>(token, `${base}/git/trees/${treeSha}?recursive=1`);
  if (tree.truncated) {
    throw new GitHubAdminError(
      "GitHub truncated this repository tree, so the browser file manager cannot display it completely.",
      "invalid",
    );
  }
  if (!Array.isArray(tree.tree) || (regularOnly && tree.tree.some(item => item.type === "commit" || item.mode === "120000"))) {
    throw new GitHubAdminError("Bulk update requires a complete tree without submodules or symbolic links.", "invalid");
  }
  const entries: GitHubTreeFile[] = tree.tree
    .filter((item) => item.type === "blob" && typeof item.path === "string" && typeof item.sha === "string")
    .map((item) => ({
      path: item.path as string,
      sha: item.sha as string,
      size: typeof item.size === "number" ? item.size : 0,
      mode: item.mode === "100755" ? "100755" : "100644",
    }))
    .sort((a, b) => a.path.localeCompare(b.path));
  return {
    owner: connection.owner,
    repo: connection.repo,
    branch: connection.branch,
    headSha,
    treeSha,
    entries,
  };
}

export function dirnameOf(path: string): string {
  const index = path.lastIndexOf("/");
  return index < 0 ? "" : path.slice(0, index);
}

export function basenameOf(path: string): string {
  const index = path.lastIndexOf("/");
  return index < 0 ? path : path.slice(index + 1);
}

export function extOf(path: string): string {
  const base = basenameOf(path);
  const index = base.lastIndexOf(".");
  return index > 0 ? base.slice(index + 1).toLowerCase() : "";
}

export function joinRepoPath(dir: string, name: string): string {
  return [dir.replace(/^\/+|\/+$/g, ""), name.replace(/^\/+|\/+$/g, "")].filter(Boolean).join("/");
}

const IMAGE_MIME: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  avif: "image/avif",
  svg: "image/svg+xml",
  ico: "image/x-icon",
  bmp: "image/bmp",
  tif: "image/tiff",
  tiff: "image/tiff",
};

const EXTRA_MIME: Record<string, string> = {
  woff: "font/woff",
  woff2: "font/woff2",
  ttf: "font/ttf",
  otf: "font/otf",
  eot: "application/vnd.ms-fontobject",
  wasm: "application/wasm",
  pdf: "application/pdf",
  zip: "application/zip",
  gz: "application/gzip",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  ogg: "audio/ogg",
  m4a: "audio/mp4",
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
};

const BINARY_EXTENSIONS = new Set([
  "png", "jpg", "jpeg", "gif", "webp", "avif", "ico", "bmp", "tif", "tiff",
  "woff", "woff2", "ttf", "otf", "eot",
  "pdf", "zip", "gz", "rar", "7z", "bz2", "xz", "tar",
  "wasm", "mp3", "wav", "ogg", "oga", "m4a", "flac", "aac",
  "mp4", "webm", "mov", "m4v", "ogv", "avi", "mkv",
  "xlsx", "xls", "docx", "doc", "pptx", "ppt", "psd", "ai", "ttc",
]);

export function isImagePath(path: string): boolean {
  return Boolean(IMAGE_MIME[extOf(path)]);
}

export function mimeForPath(path: string): string {
  const ext = extOf(path);
  return IMAGE_MIME[ext] || EXTRA_MIME[ext] || "text/plain; charset=utf-8";
}

function looksBinary(bytes: Uint8Array): boolean {
  const limit = Math.min(bytes.length, 2048);
  let control = 0;
  for (let i = 0; i < limit; i += 1) {
    const byte = bytes[i];
    if (byte === 0) return true;
    if (byte < 7 || (byte > 13 && byte < 32)) control += 1;
  }
  return limit > 0 && control / limit > 0.15;
}

export type RepoFileContent = {
  path: string;
  sha: string;
  size: number;
  binary: boolean;
  image: boolean;
  mime: string;
  text: string | null;
  base64: string | null;
  tooLarge: boolean;
};

/** Load a blob. Files over 4 MB are not copied into browser memory; images under that limit preview. */
export async function loadFileContent(
  token: string,
  connection: StoredConnection,
  entry: GitHubTreeFile,
  maxBytes = MAX_FILE_BYTES,
): Promise<RepoFileContent> {
  const image = isImagePath(entry.path);
  const mime = mimeForPath(entry.path);
  if (entry.size > maxBytes) {
    return { path: entry.path, sha: entry.sha, size: entry.size, binary: true, image, mime, text: null, base64: null, tooLarge: true };
  }
  const base = repoBase(connection.owner, connection.repo);
  const data = await gh<BlobResponse>(token, `${base}/git/blobs/${entry.sha}`);
  if (data.encoding !== "base64" || typeof data.content !== "string") {
    throw new GitHubAdminError("GitHub returned file content in an unexpected format.", "invalid");
  }
  const raw = data.content.replace(/\s+/g, "");
  let bytes: Uint8Array;
  try {
    bytes = base64ToBytes(raw);
  } catch {
    throw new GitHubAdminError("GitHub returned unreadable file content.", "invalid");
  }
  const binary = image || BINARY_EXTENSIONS.has(extOf(entry.path)) || looksBinary(bytes);
  return {
    path: entry.path,
    sha: entry.sha,
    size: entry.size || bytes.length,
    binary,
    image,
    mime,
    text: binary ? null : decoder.decode(bytes),
    base64: raw,
    tooLarge: false,
  };
}

/** Read a UTF-8 text file from a known snapshot (used by the project composer). */
export async function readTextFile(
  token: string,
  connection: StoredConnection,
  snapshot: GitHubSnapshot,
  path: string,
): Promise<string> {
  const entry = snapshot.entries.find((item) => item.path === path);
  if (!entry) throw new GitHubAdminError(`File not found in this commit: ${path}`, "not_found", 404);
  const content = await loadFileContent(token, connection, entry);
  if (content.text === null) throw new GitHubAdminError(`${path} is not a UTF-8 text file.`, "invalid");
  return content.text;
}

/* ------------------------------------------------------------------ safe paths */

/** Normalise a repository-relative path and reject anything that could escape the tree. */
export function normalizeRepoPath(input: string): string {
  const raw = String(input ?? "").trim().replace(/\\/g, "/");
  if (!raw) throw new GitHubAdminError("Enter a path inside the repository.", "invalid");
  if (raw.startsWith("/")) throw new GitHubAdminError("Use a relative path without a leading slash.", "invalid");
  if (raw.length > 500) throw new GitHubAdminError("That path is too long.", "invalid");
  if (/[\u0000-\u001f\u007f]/.test(raw)) throw new GitHubAdminError("That path contains control characters.", "invalid");
  const withoutTrailing = raw.replace(/\/+$/g, "");
  const parts = withoutTrailing.split("/");
  if (parts.length > 50) throw new GitHubAdminError("That path has too many segments.", "invalid");
  for (const part of parts) {
    if (!part) throw new GitHubAdminError("Paths cannot contain empty segments.", "invalid");
    if (part === "." || part === "..") throw new GitHubAdminError("Paths cannot contain '.' or '..'.", "invalid");
    if (part.toLowerCase() === ".git") throw new GitHubAdminError("Paths inside .git are not allowed.", "invalid");
  }
  return parts.join("/");
}

/* ------------------------------------------------------------------ commits */

export type CommitOp =
  | { op: "write"; path: string; content: string }
  | { op: "upload"; path: string; base64: string; executable?: boolean }
  | { op: "delete"; path: string }
  | { op: "copy"; from: string; to: string }
  | { op: "move"; from: string; to: string };

export type CommitChangeAction = "added" | "updated" | "deleted" | "copied" | "moved";

export type CommitResult = {
  sha: string;
  htmlUrl: string;
  message: string;
  changed: { path: string; action: CommitChangeAction }[];
};

type TreeWrite = { path: string; mode: string; sha: string; action: CommitChangeAction };
type TreeEntry = { path: string; mode: string; type: "blob"; sha: string | null };

function overlaps(a: string, b: string): boolean {
  return a === b || a.startsWith(`${b}/`) || b.startsWith(`${a}/`);
}

function isSameMode(a: string, b: string): boolean {
  return (a === "100755" ? "100755" : "100644") === (b === "100755" ? "100755" : "100644");
}

/**
 * Apply one or more file operations as a single commit on the configured branch.
 *
 * The new tree is built on the snapshot's base tree, so untouched files are preserved. The branch
 * ref is updated without force; if someone pushed in the meantime GitHub rejects the update and a
 * conflict is shown instead of overwriting their work. Folder copy/move/delete expands to every
 * file below the folder; Git itself has no empty folders.
 */
export async function commitChanges(
  token: string,
  connection: StoredConnection,
  snapshot: GitHubSnapshot,
  message: string,
  ops: CommitOp[],
  onProgress?: (path: string) => void,
): Promise<CommitResult> {
  const commitMessage = String(message ?? "").trim();
  if (commitMessage.length < 3) throw new GitHubAdminError("Enter a commit message with at least 3 characters.", "invalid");
  if (commitMessage.length > 2000) throw new GitHubAdminError("The commit message is too long.", "invalid");
  if (!Array.isArray(ops) || ops.length === 0) throw new GitHubAdminError("There are no changes to push.", "invalid");

  const base = repoBase(connection.owner, connection.repo);
  // GitHub reads one reference with /git/ref/... but updates it through /git/refs/....
  const refReadPath = `${base}/git/ref/heads/${encodePath(connection.branch)}`;
  const refWritePath = `${base}/git/refs/heads/${encodePath(connection.branch)}`;
  const ref = await gh<RefResponse>(token, refReadPath);
  const remoteHead = ref.object?.sha;
  if (!remoteHead) throw new GitHubAdminError("GitHub did not return the branch head.", "invalid");
  if (remoteHead !== snapshot.headSha) {
    throw new GitHubAdminError(
      "The branch changed on GitHub since the files were loaded. Refresh the file list first, then apply your change again.",
      "conflict",
      409,
    );
  }

  const baseFiles = new Map(snapshot.entries.map((entry) => [entry.path, entry] as const));
  const dirs = new Set<string>();
  for (const entry of snapshot.entries) {
    const parts = entry.path.split("/");
    for (let i = 1; i < parts.length; i += 1) dirs.add(parts.slice(0, i).join("/"));
  }

  const writes = new Map<string, TreeWrite>();
  const deletes = new Map<string, { path: string; mode: string }>();
  const roots: string[] = [];

  const reserve = (candidate: string[]) => {
    for (const path of candidate) {
      for (const root of roots) {
        if (overlaps(path, root)) {
          throw new GitHubAdminError("These operations overlap. Apply them one at a time.", "invalid");
        }
      }
    }
    roots.push(...candidate);
  };

  const ancestorIsFile = (path: string): boolean => {
    const parts = path.split("/");
    let current = "";
    for (let i = 0; i < parts.length - 1; i += 1) {
      current = current ? `${current}/${parts[i]}` : parts[i];
      if (baseFiles.has(current)) return true;
    }
    return false;
  };

  const under = (root: string): GitHubTreeFile[] =>
    snapshot.entries.filter((entry) => entry.path === root || entry.path.startsWith(`${root}/`));

  const ensureDestinationFree = (destination: string) => {
    if (baseFiles.has(destination)) {
      throw new GitHubAdminError(`A file already exists at "${destination}". Choose another destination.`, "invalid");
    }
    if (dirs.has(destination)) {
      throw new GitHubAdminError(`A folder already exists at "${destination}". Choose another destination.`, "invalid");
    }
    if (ancestorIsFile(destination)) {
      throw new GitHubAdminError(`"${destination}" is inside an existing file. Choose another destination.`, "invalid");
    }
  };

  const blobs = async (contentBase64: string): Promise<string> => {
    const blob = await gh<BlobResponse>(token, `${base}/git/blobs`, {
      method: "POST",
      body: { content: contentBase64, encoding: "base64" },
    });
    if (!blob.sha) throw new GitHubAdminError("GitHub did not return an id for the new file content.", "invalid");
    return blob.sha;
  };

  for (const op of ops) {
    onProgress?.("path" in op ? op.path : op.to);
    if (op.op === "write") {
      const path = normalizeRepoPath(op.path);
      reserve([path]);
      if (dirs.has(path)) throw new GitHubAdminError(`"${path}" is a folder, not a file.`, "invalid");
      if (ancestorIsFile(path)) throw new GitHubAdminError(`"${path}" is inside an existing file.`, "invalid");
      const existing = baseFiles.get(path);
      const mode = existing?.mode ?? "100644";
      const sha = await blobs(bytesToBase64(encoder.encode(op.content)));
      if (existing && isSameMode(existing.mode, mode) && existing.sha === sha) continue;
      writes.set(path, { path, mode, sha, action: existing ? "updated" : "added" });
      continue;
    }

    if (op.op === "upload") {
      const path = normalizeRepoPath(op.path);
      const base64 = String(op.base64 ?? "").replace(/\s+/g, "");
      if (!base64 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) {
        throw new GitHubAdminError("The selected file could not be encoded for upload.", "invalid");
      }
      reserve([path]);
      if (dirs.has(path)) throw new GitHubAdminError(`"${path}" is a folder, not a file.`, "invalid");
      if (ancestorIsFile(path)) throw new GitHubAdminError(`"${path}" is inside an existing file.`, "invalid");
      const existing = baseFiles.get(path);
      const mode = existing?.mode ?? (op.executable ? "100755" : "100644");
      const sha = await blobs(base64);
      if (existing && isSameMode(existing.mode, mode) && existing.sha === sha) continue;
      writes.set(path, { path, mode, sha, action: existing ? "updated" : "added" });
      continue;
    }

    if (op.op === "delete") {
      const path = normalizeRepoPath(op.path);
      const targets = under(path);
      if (targets.length === 0) throw new GitHubAdminError(`No file exists at "${path}".`, "invalid");
      reserve([path]);
      for (const target of targets) deletes.set(target.path, { path: target.path, mode: target.mode });
      continue;
    }

    if (op.op === "copy" || op.op === "move") {
      const from = normalizeRepoPath(op.from);
      const to = normalizeRepoPath(op.to);
      const moving = op.op === "move";
      if (from === to) throw new GitHubAdminError("The source and destination are the same path.", "invalid");
      if (to.startsWith(`${from}/`)) {
        throw new GitHubAdminError("A folder cannot be copied or moved inside itself.", "invalid");
      }
      const sourceFile = baseFiles.get(from);
      const sourceMembers = snapshot.entries.filter((entry) => entry.path.startsWith(`${from}/`));
      if (!sourceFile && sourceMembers.length === 0) {
        throw new GitHubAdminError(`Source not found: "${from}".`, "invalid");
      }
      reserve([from, to]);
      ensureDestinationFree(to);
      if (sourceFile) {
        writes.set(to, { path: to, mode: sourceFile.mode, sha: sourceFile.sha, action: moving ? "moved" : "copied" });
        if (moving) deletes.set(from, { path: from, mode: sourceFile.mode });
      } else {
        for (const member of sourceMembers) {
          const destination = `${to}${member.path.slice(from.length)}`;
          ensureDestinationFree(destination);
          writes.set(destination, {
            path: destination,
            mode: member.mode,
            sha: member.sha,
            action: moving ? "moved" : "copied",
          });
          if (moving) deletes.set(member.path, { path: member.path, mode: member.mode });
        }
      }
      continue;
    }

    throw new GitHubAdminError("Unsupported file operation.", "invalid");
  }

  if (writes.size === 0 && deletes.size === 0) throw new GitHubAdminError("There are no file changes to push.", "invalid");

  const tree: TreeEntry[] = [];
  for (const [path, info] of deletes) {
    if (!writes.has(path)) tree.push({ path, mode: info.mode, type: "blob", sha: null });
  }
  for (const [path, info] of writes) tree.push({ path, mode: info.mode, type: "blob", sha: info.sha });
  if (tree.length === 0) throw new GitHubAdminError("There are no file changes to push.", "invalid");

  const createdTree = await gh<{ sha?: string }>(token, `${base}/git/trees`, {
    method: "POST",
    body: { base_tree: snapshot.treeSha, tree },
  });
  if (!createdTree.sha) throw new GitHubAdminError("GitHub did not return the new tree id.", "invalid");
  if (createdTree.sha === snapshot.treeSha) throw new GitHubAdminError("There are no file changes to push.", "invalid");

  const createdCommit = await gh<{ sha?: string }>(token, `${base}/git/commits`, {
    method: "POST",
    body: { message: commitMessage, tree: createdTree.sha, parents: [remoteHead] },
  });
  if (!createdCommit.sha) throw new GitHubAdminError("GitHub did not return the new commit id.", "invalid");

  try {
    await gh<RefResponse>(token, refWritePath, {
      method: "PATCH",
      body: { sha: createdCommit.sha, force: false },
    });
  } catch (error) {
    if (error instanceof GitHubAdminError && (error.status === 409 || error.status === 422)) {
      throw new GitHubAdminError(
        "The branch changed while pushing. Refresh the file list and try again; this change was not saved.",
        "conflict",
        409,
      );
    }
    throw error;
  }

  const changed: { path: string; action: CommitChangeAction }[] = [];
  for (const write of writes.values()) changed.push({ path: write.path, action: write.action });
  for (const removal of deletes.values()) {
    if (!writes.has(removal.path)) changed.push({ path: removal.path, action: "deleted" });
  }

  return {
    sha: createdCommit.sha,
    htmlUrl: `https://github.com/${connection.owner}/${connection.repo}/commit/${createdCommit.sha}`,
    message: commitMessage,
    changed,
  };
}
