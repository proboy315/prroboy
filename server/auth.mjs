// Server-only authentication helpers for the PROBOY owner console.
//
// Credential architecture:
//   - The owner record lives in private server storage (Upstash Redis / host KV), never in this repo.
//   - The password is stored ONLY as an Argon2id (hash-wasm, PHC encoded) one-way hash.
//   - GitHub identity is verified through GitHub App OAuth (authorization code flow). The short-lived
//     GitHub user token is used once to read /user and is discarded; it is never stored or sent to the browser.
//   - No GitHub Personal Access Token and no plaintext admin password is accepted from the browser.
import crypto from "node:crypto";
import { argon2id, argon2Verify } from "hash-wasm";

export const SESSION_ABSOLUTE_MS = 8 * 60 * 60 * 1000;
export const SESSION_IDLE_MS = 30 * 60 * 1000;
export const PENDING_TTL_SEC = 10 * 60;
export const LOGIN_WINDOW_SEC = 15 * 60;
export const LOGIN_IP_MAX = 8;
export const LOGIN_ACCOUNT_MAX = 20;
export const LOGIN_GLOBAL_MAX = 100;
export const MIN_PASSWORD_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 256;

const ARGON2 = Object.freeze({
  iterations: 2,
  parallelism: 1,
  memorySize: 19456, // KiB — OWASP-style Argon2id baseline
  hashLength: 32,
});

export class OAuthError extends Error {
  constructor(code, message = "") {
    super(message || code);
    this.name = "OAuthError";
    this.code = code;
  }
}

/** Hashes a password with Argon2id. Returns a PHC string ($argon2id$...). */
export async function hashAdminPassword(password) {
  const value = String(password ?? "");
  if (value.length < MIN_PASSWORD_LENGTH) throw new Error("password_too_short");
  if (value.length > PASSWORD_MAX_LENGTH) throw new Error("password_too_long");
  const salt = crypto.randomBytes(16);
  return argon2id({ password: value, salt, ...ARGON2, outputType: "encoded" });
}

/** Constant-time Argon2id verification. It never throws for malformed records. */
export async function verifyAdminPassword(password, encodedHash) {
  const value = String(password ?? "");
  if (!value || value.length > PASSWORD_MAX_LENGTH || typeof encodedHash !== "string") return false;
  if (!encodedHash.startsWith("$argon2id$")) return false;
  try {
    return await argon2Verify({ password: value, hash: encodedHash });
  } catch {
    return false;
  }
}

/** GitHub login names are case-insensitive and may be typed with a leading @. */
export const normalizeGithubLogin = (value) => String(value ?? "").trim().replace(/^@+/, "").toLowerCase();

/** Accepts only a positive integer GitHub user ID (account IDs are stable; logins can be renamed). */
export function normalizeGithubId(value) {
  const text = String(value ?? "").trim();
  if (!/^[1-9][0-9]{0,19}$/.test(text)) return null;
  return Number(text);
}

export function validateOwnerRecord(record) {
  if (!record || typeof record !== "object") return null;
  const login = normalizeGithubLogin(record.githubLogin);
  const id = normalizeGithubId(record.githubId);
  if (!login || !/^[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?$/.test(login)) return null;
  if (!id) return null;
  if (typeof record.passwordHash !== "string" || !record.passwordHash.startsWith("$argon2id$")) return null;
  return {
    id: String(record.id || "owner"),
    githubLogin: login,
    githubId: id,
    name: String(record.name || "Owner").slice(0, 80),
    passwordHash: record.passwordHash,
    createdAt: Number(record.createdAt) || Date.now(),
    updatedAt: Number(record.updatedAt) || Date.now(),
    passwordChangedAt: Number(record.passwordChangedAt) || Number(record.createdAt) || Date.now(),
  };
}

/**
 * Explicit environment requirements for authentication.
 * Never returns secret values; `missing` contains variable NAMES only.
 */
export function authEnv(env = {}) {
  const clientId = String(env.GITHUB_CLIENT_ID || env.GITHUB_APP_CLIENT_ID || "").trim();
  const clientSecret = String(env.GITHUB_CLIENT_SECRET || env.GITHUB_APP_CLIENT_SECRET || "").trim();
  const allowLoginRaw = normalizeGithubLogin(env.ADMIN_GITHUB_LOGIN);
  const allowIdRaw = env.ADMIN_GITHUB_ID === undefined || env.ADMIN_GITHUB_ID === "" ? null : normalizeGithubId(env.ADMIN_GITHUB_ID);
  const allowLogin = allowLoginRaw && allowLoginRaw !== "*" ? allowLoginRaw : null;
  const missing = [];
  if (String(env.SESSION_SECRET || "").length < 32) missing.push("SESSION_SECRET");
  if (!clientId) missing.push("GITHUB_CLIENT_ID");
  if (!clientSecret) missing.push("GITHUB_CLIENT_SECRET");
  if (env.ADMIN_GITHUB_ID !== undefined && env.ADMIN_GITHUB_ID !== "" && allowIdRaw === null) missing.push("ADMIN_GITHUB_ID (invalid)");
  return {
    oauthConfigured: Boolean(clientId && clientSecret),
    clientId,
    clientSecret,
    redirectUri: String(env.GITHUB_OAUTH_REDIRECT_URI || "").trim(),
    allowGithubLogin: allowLogin,
    allowGithubId: allowIdRaw,
    missing,
  };
}

/** GitHub username / ID allowlists are optional extra locks on top of the stored owner record. */
export function identityAllowed(record, identity, cfg) {
  if (!record || !identity) return false;
  if (Number(identity.id) !== Number(record.githubId)) return false;
  if (normalizeGithubLogin(identity.login) !== record.githubLogin) return false;
  if (cfg.allowGithubId && Number(cfg.allowGithubId) !== Number(record.githubId)) return false;
  if (cfg.allowGithubLogin && cfg.allowGithubLogin !== record.githubLogin) return false;
  return true;
}

export function buildGitHubAuthorizeUrl({ clientId, redirectUri, state }) {
  const url = new URL("https://github.com/login/oauth/authorize");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("state", state);
  url.searchParams.set("allow_signup", "false");
  return url.toString();
}

/** Exchanges the one-time OAuth code for a user access token. The token is returned to the caller only. */
export async function exchangeGitHubCode({ clientId, clientSecret, code, redirectUri, fetchImpl = fetch }) {
  const res = await fetchImpl("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      "User-Agent": "proboy-admin-oauth",
    },
    body: JSON.stringify({ client_id: clientId, client_secret: clientSecret, code, redirect_uri: redirectUri }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data || data.error || !data.access_token) {
    throw new OAuthError("oauth_exchange_failed");
  }
  return String(data.access_token);
}

/** Reads the GitHub account identity. The token is not logged or persisted. */
export async function fetchGitHubIdentity(accessToken, fetchImpl = fetch) {
  const res = await fetchImpl("https://api.github.com/user", {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${accessToken}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "proboy-admin-oauth",
    },
  });
  if (!res.ok) throw new OAuthError("github_identity_failed");
  const data = await res.json().catch(() => null);
  const id = normalizeGithubId(data?.id);
  const login = normalizeGithubLogin(data?.login);
  if (!id || !login) throw new OAuthError("github_identity_failed");
  return { id, login, avatarUrl: typeof data?.avatar_url === "string" ? data.avatar_url : "", name: String(data?.name || "").slice(0, 80) };
}

/** Short browser label for session lists. No raw user-agent string is stored. */
export function browserLabel(request) {
  const ua = request.headers.get("user-agent") || "";
  const b = /edg/i.test(ua) ? "Edge" : /firefox/i.test(ua) ? "Firefox" : /chrome/i.test(ua) ? "Chrome" : /safari/i.test(ua) ? "Safari" : "Browser";
  const o = /windows/i.test(ua) ? "Windows" : /android/i.test(ua) ? "Android" : /iphone|ipad/i.test(ua) ? "iOS" : /mac os/i.test(ua) ? "macOS" : /linux/i.test(ua) ? "Linux" : "device";
  return `${b} on ${o}`;
}
