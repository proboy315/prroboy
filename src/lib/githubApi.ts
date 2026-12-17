// Browser-side repository API client.
// IMPORTANT: this file contains no GitHub credentials and never calls api.github.com directly.
// Every repository read/write goes through the owner-session server routes (/api/admin/repo/*),
// where the GitHub App credentials stay server-side. Pending operations are reviewed and committed
// atomically by the server; nothing here stores credentials in localStorage.
import { api, errorText, fmtBytes, type ApiResult } from "./adminApi";

export { fmtBytes };
export const OFFICIAL_SITE = "https://shahan.is-a.dev";
export const REPO_OWNER = "proboy315";
export const REPO_NAME = "prroboy";

export class ConsoleApiError extends Error {
  code: string;
  status: number;
  data: Record<string, any>;
  constructor(data: any, status: number) {
    super(errorText(data?.error, data?.message));
    this.name = "ConsoleApiError";
    this.code = String(data?.error || "request_failed");
    this.status = status;
    this.data = data || {};
  }
}

async function unwrap<T>(res: ApiResult<T>): Promise<T> {
  if (res.unavailable) throw new ConsoleApiError({ error: "api_unavailable" }, res.status);
  if (!res.ok) throw new ConsoleApiError(res.data, res.status);
  return res.data;
}

/* ------------------------------------------------------------------ types */
export type RepoInfoView = {
  configured: boolean; missing: string[]; maxUploadBytes: number; maxUploadMb: number;
  repo: string; owner: string; repoName?: string; fullName?: string; private?: boolean; defaultBranch?: string; htmlUrl?: string;
  description?: string; pushedAt?: string | null; updatedAt?: string | null; branches?: string[]; backupCount?: number;
  permissions?: { admin?: boolean; push?: boolean; pull?: boolean } | null;
};
export type RepoTreeEntry = { path: string; type: "file" | "dir"; sha: string; size: number; mode: string | null };
export type RepoTree = { ref: string; commitSha: string; treeSha: string; truncated: boolean; entries: RepoTreeEntry[] };
export type RepoFile = {
  path: string; ref: string; branch: string | null; commitSha: string; sha: string; size: number; mode: string; mime: string;
  text: string | null; binary: boolean; tooLarge: boolean;
};
export type RepoCommit = { sha: string; message: string; authorName: string; authorLogin: string | null; date: string; htmlUrl: string; parents: string[] };
export type RepoBackup = { name: string; sha: string; htmlUrl: string; createdAt: number | null; label?: string };
export type RepoCommitResult = {
  ok: true; branch: string; sha: string; previousSha: string; treeSha: string; message: string; htmlUrl: string;
  backup: { name: string; sha: string; htmlUrl: string } | null; backupCreated: boolean;
  changedCount: number; changed: { path: string; change: "added" | "modified" | "deleted"; size?: number }[]; changedTruncated: boolean;
  notes: string[]; deletions: number; uploads: number; destructive: boolean;
};
export type RepoDashboard = {
  repository: null | {
    owner: string; repo: string; fullName: string; private: boolean; defaultBranch: string; htmlUrl: string; description: string;
    pushedAt: string | null; updatedAt: string | null; branchCount: number; branches: string[]; backupCount?: number; currentHead: string;
    treeBytes: number; fileCount: number; recentCommits: RepoCommit[]; recentChanges: RecentChange[]; backups: RepoBackup[];
  };
  stats: null | { totalPages: number | null; projects: number | null; media: { images: number; videos: number; audio: number; documents: number; files: number; totalBytes: number } };
  github: { connected: boolean; error: string | null; message: string | null; missing: string[]; repo: string };
  site: { origin: string; config: { version?: number; publishedAt?: number | null }; storage: { configured: boolean; durable: boolean } };
  warnings: string[]; activity: { ts: number; action: string; detail: string; ip: string }[];
  admin?: { githubLogin: string; name: string };
};
export type RecentChange = { sha: string; shortSha: string; path: string; status: string; additions: number; deletions: number; date: string; message: string };

/* ------------------------------------------------------------------ pending operations */
type PendingBase = { id: string; label?: string };
export type PendingWrite = PendingBase & { op: "write"; path: string; content: string; encoding: "utf8" | "base64"; expectedSha: string | null; upload?: boolean };
export type PendingDelete = PendingBase & { op: "delete"; path: string; expectedSha?: string | null; recursive?: boolean };
export type PendingMove = PendingBase & { op: "move"; from: string; to: string };
export type PendingCopy = PendingBase & { op: "copy"; from: string; to: string };
export type PendingMkdir = PendingBase & { op: "mkdir"; path: string };
export type PendingOp = PendingWrite | PendingDelete | PendingMove | PendingCopy | PendingMkdir;
export type PendingDraft =
  | Omit<PendingWrite, "id"> | Omit<PendingDelete, "id"> | Omit<PendingMove, "id"> | Omit<PendingCopy, "id"> | Omit<PendingMkdir, "id">;

export function newOpId(): string {
  try { return crypto.randomUUID(); } catch { return `op-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`; }
}

/* ------------------------------------------------------------------ repository API */
export async function getRepoInfo(): Promise<RepoInfoView> {
  return unwrap(await api<RepoInfoView>("GET", "/admin/repo/info"));
}
export async function getRepoTree(ref: string): Promise<RepoTree> {
  return unwrap(await api<RepoTree>("GET", `/admin/repo/tree?ref=${encodeURIComponent(ref)}`));
}
export async function getRepoFile(path: string, ref: string): Promise<RepoFile> {
  return unwrap(await api<RepoFile>("GET", `/admin/repo/file?path=${encodeURIComponent(path)}&ref=${encodeURIComponent(ref)}`));
}
export async function getRepoCommits(ref: string, path = "", perPage = 20): Promise<RepoCommit[]> {
  const q = new URLSearchParams({ ref, perPage: String(perPage) });
  if (path) q.set("path", path);
  const data = await unwrap<{ commits: RepoCommit[] }>(await api("GET", `/admin/repo/commits?${q.toString()}`));
  return data.commits;
}
export async function getRepoBackups(): Promise<RepoBackup[]> {
  const data = await unwrap<{ backups: RepoBackup[] }>(await api("GET", "/admin/repo/backups"));
  return data.backups;
}
export async function createRepoBackup(branch: string): Promise<RepoBackup> {
  const data = await unwrap<{ backup: RepoBackup }>(await api("POST", "/admin/repo/backup", { branch }));
  return data.backup;
}
export async function commitRepoChanges(payload: Record<string, unknown>): Promise<RepoCommitResult> {
  return unwrap(await api<RepoCommitResult>("POST", "/admin/repo/commit", payload));
}
export async function getRepoDashboard(): Promise<RepoDashboard> {
  return unwrap(await api<RepoDashboard>("GET", "/admin/dashboard"));
}

/* ------------------------------------------------------------------ paths, media types, helpers */
export function extOf(path: string): string {
  const base = String(path).split("/").pop() || "";
  const i = base.lastIndexOf(".");
  return i > 0 ? base.slice(i + 1).toLowerCase() : "";
}
export const IMAGE_EXTENSIONS = ["png", "jpg", "jpeg", "gif", "webp", "avif", "svg", "ico", "bmp", "tif", "tiff"];
export const VIDEO_EXTENSIONS = ["mp4", "webm", "mov", "m4v", "ogv", "avi", "mkv"];
export const AUDIO_EXTENSIONS = ["mp3", "wav", "ogg", "m4a", "flac", "aac"];
export const DOCUMENT_EXTENSIONS = ["pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "txt", "md", "rtf", "csv"];
export const MEDIA_EXTENSIONS = new Set([...IMAGE_EXTENSIONS, ...VIDEO_EXTENSIONS, ...AUDIO_EXTENSIONS, ...DOCUMENT_EXTENSIONS]);
export type MediaKind = "image" | "video" | "audio" | "document";
export function mediaKind(path: string): MediaKind | null {
  const e = extOf(path);
  if (IMAGE_EXTENSIONS.includes(e)) return "image";
  if (VIDEO_EXTENSIONS.includes(e)) return "video";
  if (AUDIO_EXTENSIONS.includes(e)) return "audio";
  if (DOCUMENT_EXTENSIONS.includes(e)) return "document";
  return null;
}
export function formatBytes(n?: number | null): string {
  return fmtBytes(n);
}
export function cleanPath(input: string): string {
  return String(input || "").trim().replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
}
/** Client-side mirror of the server's relative-path rules (the server remains authoritative). */
export function pathProblem(path: string): string | null {
  if (!path) return "Enter a repository path.";
  if (path.length > 500) return "Path is too long.";
  if (path.startsWith("/") || path.endsWith("/") || path.includes("\\")) return "Use a relative path without leading/trailing slashes or backslashes.";
  if (/[\u0000-\u001f\u007f]/.test(path)) return "Path contains control characters.";
  const parts = path.split("/");
  if (parts.length > 50) return "Path has too many segments.";
  for (const part of parts) {
    if (!part || part === "." || part === "..") return "Path cannot contain empty, '.' or '..' segments.";
    if (part.toLowerCase() === ".git") return "Paths inside .git are not allowed.";
  }
  return null;
}
export function joinPath(dir: string, name: string): string {
  return [cleanPath(dir), cleanPath(name)].filter(Boolean).join("/");
}
export function dirnameOf(path: string): string {
  const i = path.lastIndexOf("/");
  return i < 0 ? "" : path.slice(0, i);
}
export function basenameOf(path: string): string {
  const i = path.lastIndexOf("/");
  return i < 0 ? path : path.slice(i + 1);
}
export function buildRawUrl(info: RepoInfoView | null, commitSha: string, path: string): string {
  // The configured repository is public; GitHub's raw host serves public files without credentials.
  if (!info || info.private !== false) return "";
  return `https://raw.githubusercontent.com/${REPO_OWNER}/${REPO_NAME}/${commitSha}/${path.split("/").map(encodeURIComponent).join("/")}`;
}
export function officialAssetUrl(path: string): string {
  return path.startsWith("public/") ? `${OFFICIAL_SITE}/${path.slice("public/".length).split("/").map(encodeURIComponent).join("/")}` : "";
}
export function fileToBase64(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const value = String(reader.result || "");
      const i = value.indexOf(",");
      resolve(i >= 0 ? value.slice(i + 1) : value);
    };
    reader.onerror = () => reject(new Error("Could not read that local file."));
    reader.readAsDataURL(file);
  });
}
/** Returns an error string when an SVG contains the active-content patterns the server rejects. */
export function unsafeSvgMessage(text: string): string | null {
  if (/<\s*(script|foreignObject|iframe|object|embed)\b/i.test(text)) return "SVG contains active embedded content, which is not allowed.";
  if (/\son[a-z][a-z0-9_-]*\s*=/i.test(text)) return "SVG contains inline event handlers, which are not allowed.";
  if (/(?:javascript|vbscript)\s*:/i.test(text) || /data\s*:\s*text\/html/i.test(text)) return "SVG contains an unsafe URL scheme.";
  if (/<!DOCTYPE|<!ENTITY/i.test(text)) return "SVG may not contain a DOCTYPE or ENTITY declaration.";
  return null;
}
