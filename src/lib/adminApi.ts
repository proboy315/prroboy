// Thin client for the owner-only serverless API (/api/admin/*).
// Authentication is a server-issued HttpOnly cookie. This file never stores credentials, tokens
// or session data in localStorage/sessionStorage. The X-PB-Admin header is the CSRF custom-header
// signal required on admin calls; browsers cannot send it from a cross-site HTML form.
export type ApiResult<T = any> = { ok: boolean; status: number; data: T; unavailable?: boolean };

export async function api<T = any>(method: string, path: string, body?: unknown): Promise<ApiResult<T>> {
  const isAdmin = path.startsWith("/admin");
  const headers: Record<string, string> = { Accept: "application/json" };
  if (isAdmin) headers["X-PB-Admin"] = "1";
  if (body !== undefined) headers["Content-Type"] = "application/json";
  try {
    const res = await fetch(`/api${path}`, {
      method,
      credentials: "same-origin",
      cache: "no-store",
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const isJson = (res.headers.get("content-type") || "").includes("json");
    if (!isJson) return { ok: false, status: res.status, data: {} as T, unavailable: true };
    const data = (await res.json()) as T;
    if (res.status === 401 && isAdmin && path !== "/admin/auth/login" && typeof window !== "undefined") {
      window.dispatchEvent(new Event("pb-admin-unauthorized"));
    }
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: {} as T, unavailable: true };
  }
}

const MESSAGES: Record<string, string> = {
  invalid_credentials: "Invalid GitHub username or admin password.",
  too_many_attempts: "Too many failed attempts. Try again in about 15 minutes.",
  owner_not_initialized: "No owner account is configured yet. Run npm run admin:setup against your private store.",
  github_not_configured: "GitHub integration is not configured on the server yet.",
  not_configured: "The server is not configured yet.",
  unauthorized: "Your session has ended. Please sign in again.",
  bad_origin: "Request blocked (origin/CSRF check failed).",
  confirmation_required: "Explicit confirmation is required.",
  bulk_delete_confirmation_required: "Bulk deletion needs the DELETE confirmation. Review the count and type DELETE in the review dialog.",
  recursive_required: "Deleting a folder requires explicit recursive confirmation.",
  expected_sha_required: "Reload the file before saving it again.",
  file_changed: "This file changed in the repository since you reviewed it. Pull latest and review again.",
  path_exists: "A file or folder already exists at that path.",
  conflict: "The branch has newer commits than the version you reviewed. Pull latest and review again.",
  file_missing: "The file no longer exists at the reviewed version.",
  validation_failed: "The change was rejected by the server safety checks.",
  file_too_large: "The file is larger than the configured limit.",
  no_changes: "Nothing would change.",
  no_draft: "There is no saved draft to publish.",
  no_history: "There is no earlier version to restore.",
  api_unavailable: "The admin API is not reachable from this page. This preview may be served as static files only; use the deployed Vercel/Netlify site or a host dev server with the API configured.",
  github_app_not_installed: "The GitHub App is not installed on proboy315/prroboy.",
  github_forbidden: "The GitHub App lacks a required repository permission (Contents: read & write, Metadata: read-only).",
  github_auth_failed: "GitHub App authentication failed. Check the server-side App ID and private key.",
  github_rate_limited: "GitHub rate limit reached. Try again later.",
  github_not_found: "The requested GitHub resource was not found. Check the branch and path.",
  github_error: "GitHub API request failed. Try again shortly.",
  branch_not_found: "That branch was not found in the repository.",
  commit_message_required: "Enter a commit message of at least 3 characters.",
  commit_message_too_long: "The commit message is too long (maximum 4000 characters).",
  nothing_to_commit: "There are no pending changes.",
  invalid_owner: "The GitHub account is not the configured owner.",
  github_identity_failed: "GitHub identity verification failed.",
  oauth_exchange_failed: "GitHub authorization code exchange failed.",
  admin_not_configured: "Admin login is not configured on the server.",
};

/** Prefer the server's safe human message, then a stable local mapping. */
export const errorText = (code?: string, message?: string) =>
  (typeof message === "string" && message.trim()) || MESSAGES[code || ""] || "Something went wrong. Please try again.";

export function fmtDate(ts?: number | string | null) {
  if (!ts) return "—";
  const d = new Date(ts);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export function fmtBytes(bytes?: number | null) {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n < 0) return "—";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export function timeAgo(ts?: number | string | null) {
  if (!ts) return "—";
  const t = new Date(ts).getTime();
  if (!Number.isFinite(t)) return "—";
  const s = Math.max(0, Math.round((Date.now() - t) / 1000));
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 86400 * 30) return `${Math.floor(s / 86400)}d ago`;
  return new Date(t).toLocaleDateString();
}
