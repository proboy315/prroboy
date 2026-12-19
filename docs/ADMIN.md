# Owner Console — Security, Setup and Limits

> **Status note:** this document describes the retired server-side owner console modules. The active `/admin` page is the GitHub-direct browser console documented in the README section "GitHub-direct owner console"; it requires no environment variables and does not call `/api/admin/*`. The legacy modules and API handlers are retained but are not loaded by the `/admin` route.

The owner console is the private `/admin` interface of this repository. It is not a separate project, CMS or database. It is a server-authenticated control surface over the existing Vite/React build, the existing `src/data/*.json` content, the existing server-side site settings/analytics store, and the actual GitHub repository `proboy315/prroboy`.

This document describes what was implemented, how to configure it, and what remains a real-world limitation. See `.env.example` for the copy-paste environment template.

## 1. Architecture at a glance

| Concern | Implementation |
|---|---|
| Admin password | Argon2id (hash-wasm; 19 MiB, 2 iterations, 32-byte output) stored only as a PHC hash in private server storage (`admin:owner`). No plaintext password exists in env, source, browser storage, logs or API responses. |
| Admin identity | GitHub App OAuth authorization-code flow. The one-time user token is used server-side for `GET /user` and discarded; only the numeric GitHub user ID and login are compared with the stored owner record and optional env allowlists. |
| Session | 256-bit random token in a host-prefixed (`__Host-` on HTTPS) `HttpOnly; Secure; SameSite=Strict; Path=/` cookie. Only its SHA-256 hash is stored. 30-minute idle expiry, 8-hour absolute expiry. |
| CSRF | Same-origin `Origin` check plus a required `X-PB-Admin: 1` custom header on admin mutations; OAuth state is single-use and bound to an `HttpOnly` pending-login cookie. |
| Brute force | Failed attempts are counted for 15 minutes by IP hash, owner account and globally (8 / 20 / 100). Argon2id is run even for a wrong username on well-formed attempts. |
| Revocation | Per-session revoke, logout, `logout-all` (advances `auth:epoch`, invalidating every session and pending login). `npm run admin:setup -- --rotate` also advances the epoch. |
| Browser storage | The console does not use `localStorage` or `sessionStorage` for credentials, tokens, sessions or pending file contents. Pending edits live in React memory only. |
| Audit | Encrypted list (`audit`) of owner actions and repository/SEO/media events, plus encrypted security events (`auth:events`). Passwords, OAuth codes/tokens, session tokens, API-key secrets and file contents are never logged. |
| GitHub access | Server-only GitHub App credentials. Short-lived App JWT → installation token narrowed to Contents: write + Metadata: read. Installation tokens are cached only in function memory until expiry. |
| Git writes | One atomic commit per review via the Git Data API: blobs → tree → optional backup ref → commit → `PATCH` branch ref with `force:false`. |

Relevant server code: `server/auth.mjs`, `server/github.mjs`, `server/handler.mjs`, `server/lib.mjs`.

## 2. GitHub App setup

Create (or update) a GitHub App owned by `proboy315`:

1. **Repository access:** install it **only** on `proboy315/prroboy`.
2. **Repository permissions:** Contents = Read and write; Metadata = Read-only. Add Workflows only if you truly need to edit `.github/workflows` through the API. No account permissions are required for repository management.
3. **OAuth:** in the App settings, add the callback URL:
   `https://shahan.is-a.dev/api/admin/auth/github/callback`
   Enabling "Request user authorization (OAuth) during installation" is optional; the console initiates OAuth itself.
4. Generate a private key. Store these in your host's private environment (never in this repository, never with a `VITE_` prefix):
   - `GITHUB_APP_ID`
   - `GITHUB_APP_PRIVATE_KEY` (PEM; literal newlines or `\n` escapes)
   - `GITHUB_CLIENT_ID` (the App's client ID)
   - `GITHUB_CLIENT_SECRET` (the App's client secret)
   - optional `GITHUB_INSTALLATION_ID` if installation lookup by owner/repo is not desired
5. Set the callback URL a second time as an OAuth App callback if you use a separate OAuth App for identity. The server exchanges the code, reads `/user`, and never exposes the user token.

If you deploy the admin on another host or preview domain, register that origin's `/api/admin/auth/github/callback` URL too, or set `GITHUB_OAUTH_REDIRECT_URI`. Only run the OAuth flow from a surface GitHub will redirect back to.

The App private key is an unavoidable server-side credential: signing the short-lived App JWT is the only way GitHub lets an installation act on repository contents without a long-lived PAT or a human in the loop. The key grants access only through the installation, and the Admin server narrows each installation token to Contents write + Metadata read. Keep the key in your host secret manager; rotate it from the GitHub App settings if it is ever exposed. This design never asks for, receives, stores or uses your GitHub password or a personal access token.

## 3. Private storage, server secrets and bootstrap

Required host environment (see `.env.example` for the full annotated list):

- `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` (or `KV_REST_API_URL/TOKEN`; Cloudflare KV binding `PROBOY_KV` is also supported by the storage adapter)
- `SESSION_SECRET` — at least 32 random characters
- `DATA_ENCRYPTION_KEY` — recommended, at least 32 random characters, independent of sessions
- `GITHUB_APP_ID`, `GITHUB_APP_PRIVATE_KEY`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`
- optional `ADMIN_GITHUB_ID`, `ADMIN_GITHUB_LOGIN` (must match the stored owner record if set), `GITHUB_OAUTH_REDIRECT_URI`, `ADMIN_MAX_UPLOAD_MB`, `SITE_URL`

Then create/rotate the only owner record:

```sh
UPSTASH_REDIS_REST_URL=... UPSTASH_REDIS_REST_TOKEN=... npm run admin:setup
# change owner/password and invalidate all sessions:
npm run admin:setup -- --rotate
```

`admin:setup` resolves the GitHub account via the public GitHub API, captures the stable numeric ID, hashes the password with Argon2id, writes the record to `admin:owner`, increments `auth:epoch` and clears the session index. It never writes the plaintext password to disk or prints it. Variables may also be provided through a local, gitignored `.env`.

If `ADMIN_GITHUB_ID` / `ADMIN_GITHUB_LOGIN` are also set, both the environment allowlist and the stored record must match the GitHub identity returned by OAuth.

Sign in at `https://shahan.is-a.dev/admin`:

1. Enter the configured GitHub username and admin password (verified against the Argon2id hash).
2. Continue to GitHub and authorize the configured account. Only the stored numeric GitHub user ID + login pass. A correct password with a different GitHub account does not receive a session.
3. The server sets the host-prefixed session cookie and redirects to `/admin?auth=complete`; that marker is stripped from the URL before the console renders.

`/admin` remains `noindex, follow`. It is not in the sitemap. The API fails closed without private storage and `SESSION_SECRET`.

## 4. Repository and media handling

- **Full repository file manager:** folder tree, breadcrumbs, search across the branch, sorting by name/size/type, create file/folder, edit text/code (CodeMirror 6 with line numbers, syntax highlighting, find/replace), rename/move, copy, delete (with confirmation), directory deletion (recursive + typed `DELETE` for more than 25 files), downloads, commit history per file, previous-version preview, restore-into-draft, and backup snapshots.
- **Draft flow:** editing never commits immediately. Files and structured content are saved to a pending queue in memory. The review dialog lists every operation and requires a commit message plus explicit delete confirmations. Only then does the server apply the reviewed operations.
- **Conflict protection:** every commit carries the reviewed base commit SHA and every write/delete carries an expected blob SHA. A moved branch or changed file is rejected (HTTP 409/428) without changing the branch. Clients cannot express arbitrary raw Git updates: the server resolves branch names, builds blobs/trees/commits itself, uses `force:false`, and validates paths against traversal, absolute paths, `.git`, backslashes and NUL/control characters.
- **Backups:** commits containing deletions, or more than 8 changed files, first create a ref at `refs/heads/admin-backup/<UTC timestamp>`. A failed backup aborts the operation. Manual backups are also available. Snapshot refs are never auto-deleted; recovery instructions are shown in the Backups dialog and the README/docs. Previous Git commits remain the recovery point for ordinary edits.
- **Guards before the branch moves:** changed `src/data/**.json` files must parse as JSON; `index.html` must keep exactly one canonical pointing at `https://shahan.is-a.dev/`; `siteUrl` in `info.json` is fixed to that origin; `robots.txt` must keep its sitemap declaration; sitemap URLs and SEO-critical source files may not reintroduce `proboy.vercel.app` (which remains only as a host-scoped redirect in `vercel.json`); SVGs with script/foreignObject/iframe/object/embed, inline event handlers, unsafe URL schemes or DOCTYPE/ENTITY are rejected. Source code (JS/TS/TSX/MJS) is not compiled by the commit API; verify the host build after such commits.
- **Media uploads:** binary uploads are restricted to `public/**` and to the media/document extension allow-list (raster image, SVG, video, audio, PDF/office/text documents). Uploads are encoded in the commit request body, so **host request-body limits apply**. The default per-commit upload budget is 3 MB (`ADMIN_MAX_UPLOAD_MB` caps at 20 MB in the server); Vercel functions cap request bodies around 4.5 MB, Netlify synchronous functions around 6 MB. The UI enforces a combined pending budget for the queue. For larger files, use Git/Git LFS outside this console or a direct repository upload; the file can then be listed, previewed, renamed, replaced (within the same limit) or deleted here.
- **Previews/downloads:** previews are rendered from `raw.githubusercontent.com` at the exact reviewed commit. This works because `proboy315/prroboy` is public. If the repository later becomes private, raw previews/downloads will stop working until a server-proxied binary streaming path is added; editing through the App still works. The media modal also labels the public asset URL on the official domain and that URL resolves after the commit is deployed.
- **Attachment and secrets hygiene:** GitHub App private keys, OAuth secrets, session secrets and API-key secrets exist only on the server/private store. There is no personal access token anywhere in the browser bundle. The old client-vault admin tabs were removed rather than left as a weaker alternative.

## 5. Content and SEO management

There is no new CMS. `src/data/info.json`, `projects.json`, `services.json`, `images.json`, `blog.json`, `demos.json` and `showcase.json` are edited as structured JSON and committed to their real paths. The site's next build reads those files.

The SEO tab inspects the live canonical, robots sitemap line, sitemap URL count/official-host status, and edits the real sources: `src/data/info.json → seo`, `index.html`, `public/robots.txt`, `public/sitemap.xml`, `src/entry-server.tsx`, `src/lib/seo.ts`, `scripts/generate-discovery.mjs` and `scripts/gen-seo.mjs`. Route-level titles/descriptions and JSON-LD remain code-generated from those sources (there are no per-page SEO forms on top of code that would silently override them). Committing does not deploy immediately: the host must build and publish, so verify the new HTML/meta after deployment. The site receives no SEO-database writes from this feature.

## 6. Deployment and hosting notes

- Vercel/Netlify/Cloudflare wrappers call the same core. Vercel and Netlify Node functions are the tested path (unit/integration tests run under Node 20). Cloudflare Workers require `nodejs_compat`; workers/Pages with WASM support are needed for Argon2id (hash-wasm). Cloudflare deployment was not exercised here.
- Set private environment variables in the host dashboard and redeploy after changes. Static hosting of `dist/` alone cannot authenticate: the console correctly reports that the admin API is unreachable in a static preview.
- The server responds to large or slow GitHub operations within the host's function limits. A commit may perform several GitHub API calls (compare, blobs, tree, commit, ref, guards). Large trees or many queued operations can exceed a short serverless timeout; the UI reports failures and nothing is committed unless the final ref update succeeds. Backups created before a later failure are harmless and retained.
- There are no deployment-provider credentials in this implementation, so build/deployment status is not shown; the dashboard links commits to GitHub and points you to your Vercel dashboard for deploy status.

## 7. Verification in this workspace

- `npx tsc --noEmit` passes.
- `npm run test:server` passes 23/23 with an in-memory store and a mocked GitHub API covering: auth status, anonymous rejection, CSRF/origin checks, wrong credentials, two-step sign-in, OAuth state/pending-cookie binding, different-account denial, Argon2id round-trip, rate limiting, idle expiry, session listing/revocation/logout-all, repository browsing, commits, stale-base and expected-SHA conflicts, path traversal, SEO guards, folder/file/copy/move operations, backup refs, bulk-delete confirmation, media upload restrictions, dashboard stats, config draft/publish, scoped bot keys, and log redaction.
- `npm run build` succeeds and still emits 88 route documents / 84 sitemap URLs; `/admin` is noindex and absent from the sitemap. No credentials are present in the admin bundle.
- Not tested live here: real GitHub App installation/OAuth calls, a real Vercel/Netlify deployment, real-time multi-user branch races, Cloudflare deployment, and browser-level end-to-end interaction. Those require your credentials/host and should be verified after deployment.
- Known scope limits: directory listing does not offer a modified-date sort (per-file commit dates are available in History); uploads have no byte-level progress bar because files are sent in one reviewed commit request (queued state/budget is shown instead); text editing is limited to files ≤1.5 MB and binary files are not editable as text; uploads are limited by the host body cap and media/document allow-list; no per-page SEO form overrides code-generated metadata.
