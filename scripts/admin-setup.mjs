#!/usr/bin/env node
// PROBOY owner bootstrap / rotation helper. Run LOCALLY against your private Upstash Redis store.
//
//   UPSTASH_REDIS_REST_URL=... UPSTASH_REDIS_REST_TOKEN=... npm run admin:setup
//   ... npm run admin:setup -- --rotate        (replace an existing owner record)
//
// What it does:
//   1. Resolves the GitHub account through the public GitHub API and stores its stable numeric ID + login.
//   2. Hashes the admin password with Argon2id (hash-wasm). The plaintext password is never written to disk,
//      printed, or sent anywhere except the local hash function.
//   3. Writes ONLY the Argon2id hash + GitHub identity into the private auth store under admin:owner.
//      No admin password, TOTP secret or GitHub token is placed in host environment variables.
//   4. Advances the auth epoch, which invalidates every existing admin session.
//
// The GitHub App private key / OAuth client secret are separate server-side credentials set in host env.
import { existsSync, readFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { stdin, stdout } from "node:process";
import { hashAdminPassword, MIN_PASSWORD_LENGTH, normalizeGithubId, normalizeGithubLogin } from "../server/auth.mjs";

const args = new Set(process.argv.slice(2));
const ROTATE = args.has("--rotate");

function loadDotEnv() {
  if (!existsSync(".env")) return;
  for (const line of readFileSync(".env", "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/.exec(line);
    if (!m || line.trim().startsWith("#") || process.env[m[1]] !== undefined) continue;
    let value = m[2];
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    process.env[m[1]] = value;
  }
}
loadDotEnv();

const fail = (message) => { console.error(`\nSetup stopped: ${message}`); process.exit(1); };

const baseUrl = String(process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || "").replace(/\/+$/, "");
const token = String(process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || "");
if (!baseUrl || !token) fail("UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN (or KV_REST_API_URL/TOKEN) are required in the environment or a local .env file.");

const piped = { lines: [], index: 0, loaded: false };
async function pipedLines() {
  if (piped.loaded) return piped.lines;
  piped.loaded = true;
  piped.lines = await new Promise((resolve, reject) => {
    let data = "";
    stdin.setEncoding("utf8");
    stdin.on("data", (chunk) => (data += chunk));
    stdin.on("end", () => resolve(data.split(/\r?\n/)));
    stdin.on("error", reject);
    stdin.resume();
  });
  return piped.lines;
}
let rl = null;
async function ask(question) {
  if (stdin.isTTY) {
    rl ||= createInterface({ input: stdin, output: stdout });
    return (await new Promise((resolve) => rl.question(question, resolve))).trim();
  }
  stdout.write(`${question}\n`);
  const lines = await pipedLines();
  return (lines[piped.index++] ?? "").trim();
}
function askHidden(question) {
  return new Promise((resolve) => {
    process.stdout.write(question);
    if (!stdin.isTTY) {
      pipedLines().then((lines) => { const v = (lines[piped.index++] ?? "").trim(); process.stdout.write("\n"); resolve(v); });
      return;
    }
    let value = "";
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    const onData = (ch) => {
      if (ch === "\u0003") process.exit(1);
      if (ch === "\r" || ch === "\n") {
        stdin.setRawMode(false);
        stdin.pause();
        stdin.removeListener("data", onData);
        process.stdout.write("\n");
        resolve(value);
      } else if (ch === "\u007f") value = value.slice(0, -1);
      else value += ch;
    };
    stdin.on("data", onData);
  });
}

async function redis(command) {
  let res;
  try {
    res = await fetch(baseUrl, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(command) });
  } catch {
    fail("Could not reach the Upstash REST endpoint. Check the URL and your network.");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data || data.error) fail(`Upstash request failed (${res.status}). Check UPSTASH_REDIS_REST_URL/TOKEN and the store's region.`);
  return data.result;
}

console.log("PROBOY owner bootstrap — private storage only\n");

const login = normalizeGithubLogin(await ask("GitHub username of the ONLY administrator (e.g. proboy315): "));
if (!login || !/^[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?$/.test(login)) fail("That is not a valid GitHub username.");

let github;
try {
  const res = await fetch(`https://api.github.com/users/${encodeURIComponent(login)}`, { headers: { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "proboy-admin-setup" } });
  if (!res.ok) fail(`GitHub has no public account @${login} (HTTP ${res.status}).`);
  github = await res.json();
} catch (e) {
  if (String(e?.message || "").startsWith("Setup stopped")) throw e;
  fail("Could not reach api.github.com to verify the GitHub account. Check your network and retry.");
}
const githubId = normalizeGithubId(github?.id);
const canonicalLogin = normalizeGithubLogin(github?.login);
if (!githubId || !canonicalLogin) fail("GitHub returned an unexpected user record. No changes were made.");

const existingRaw = await redis(["GET", "admin:owner"]);
if (existingRaw && !ROTATE) {
  console.log("\nAn owner record already exists in this store. Nothing was changed.");
  console.log("To rotate the password / GitHub owner, re-run with:  npm run admin:setup -- --rotate");
  process.exit(0);
}
if (existingRaw && ROTATE) {
  const confirm = await ask("Rotate the owner record and sign out every active admin session? Type ROTATE: ");
  if (confirm !== "ROTATE") fail("Rotation cancelled. Nothing was changed.");
}

const password = await askHidden(`Choose a private admin password (minimum ${MIN_PASSWORD_LENGTH} characters): `);
if (password.length < MIN_PASSWORD_LENGTH) fail(`Password too short (minimum ${MIN_PASSWORD_LENGTH} characters). Nothing was changed.`);
if (password.length > 256) fail("Password too long (maximum 256 characters). Nothing was changed.");
const confirmPassword = await askHidden("Repeat the password: ");
if (password !== confirmPassword) fail("Passwords did not match. Nothing was changed.");
rl?.close();

console.log("\nHashing with Argon2id (this takes a moment)…");
const passwordHash = await hashAdminPassword(password);
const now = Date.now();
const record = existingRaw && ROTATE ? { ...JSON.parse(existingRaw), createdAt: Number(JSON.parse(existingRaw).createdAt) || now } : { id: "owner", createdAt: now };
Object.assign(record, {
  githubLogin: canonicalLogin, githubId, name: "Owner", passwordHash,
  updatedAt: now, passwordChangedAt: now, schema: 1,
});

await redis(["SET", "admin:owner", JSON.stringify(record)]);
await redis(["INCR", "auth:epoch"]);
await redis(["DEL", "auth:sessions"]);

console.log("\nOwner record saved to private storage.");
console.log(`  GitHub identity : @${canonicalLogin} (numeric id ${githubId})`);
console.log("  Credential      : Argon2id hash only — no plaintext password, PAT or TOTP secret was stored.");
console.log("  Security epoch  : advanced — all existing admin sessions are now invalid.");
console.log("\nNext: set the server environment variables listed in .env.example (SESSION_SECRET, Upstash, GitHub App id/key, OAuth client id/secret), then sign in at https://shahan.is-a.dev/admin.");
console.log("Sign-in order: GitHub username + admin password → GitHub account authorization → session.");
