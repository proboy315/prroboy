# Shahan Ali / PROBOY Portfolio

## Build and deployment (read this first)

`npm run build` (`scripts/build.mjs`) produces a prerendered, code-split static site from the repository root:

- One HTML document per public app route (`dist/about.html`, `dist/blog/.../index.html`, ...), each with its own
  title, description, canonical URL, robots directive, Open Graph/Twitter tags and JSON-LD. The build currently
  emits 88 documents: 84 indexable sitemap URLs and 4 intentional noindex pages.
- Fingerprinted JS/CSS under `dist/assets/`; the entry bundle is an external module instead of being inlined.
  `public/` is copied through, and a real `dist/404.html` is emitted for unknown paths.
- The build regenerates `dist/sitemap.xml`, `dist/feed.xml` and `dist/llms-full.txt` from the same route
  inventory, generates `_redirects`, and keeps the privacy guard (`preserved-data/`) active.
- `npm run preview -- --port 4180` serves the built files with clean URLs, 301/308 redirects and real 404s.
  No SPA fallback or catch-all redirect to the homepage is used.

Deploy the generated `dist/` with Vercel (`vercel.json`, `cleanUrls: true`), Cloudflare Workers/Pages
(`wrangler.jsonc`) or Netlify (`netlify.toml`). The optional `/api/*` Worker (`worker/index.mjs`) still needs the
environment variables listed in `.env.example`; nothing is preconfigured.

## Privacy guard and preserved data

`npm run build` now **preserves** flagged visitor/session/verification files automatically. Before Vite runs, it moves
these paths out of `public/` into `preserved-data/` without altering their bytes:

- `public/sessions/**`
- `public/connections.json`
- `public/otp.json`
- `public/bot/*/sessions.json`

`public/bot/ids.json` is intentionally **not** in this list. It is the public newsletter channel list that
ProBoy-MD bots and external sites poll (see "Bot data JSONs" below); the guard used to quarantine it, which
made `https://proboy.vercel.app/bot/ids.json` return 404 for every consumer. It contains no credentials.

Nothing is deleted, and no file contents are read or printed. `preserved-data/` is outside `public/` and outside the
deployed `dist/` output. Both `scripts/build.mjs` and the Vite privacy plugin perform this check, so a direct
`vite build` is also protected. The build fails if a file cannot be moved or if `dist/` still contains a flagged path.

`scripts/private-paths.mjs` is the single path-only guard. `scripts/prune-private-public.mjs` is now an optional
compatibility command that preserves bytes rather than deleting them; the normal build needs no manual step:

```sh
node scripts/prune-private-public.mjs            # dry run, lists paths and destinations
node scripts/prune-private-public.mjs --apply    # preserve now (build does this automatically)
node scripts/prune-private-public.mjs --check    # confirm public/ is clean
```

Do not copy these paths back into `public/`, `dist/`, a static host or a public remote. If any session or OTP material
was live, revoke/rotate it and purge it from Git history and host caches as well.

## Bot data JSONs (public API)

These files are public configuration data — never put credentials in them. Other websites and the ProBoy-MD bots
fetch them directly over HTTPS, so every URL below must resolve after a deploy:

| File in repo | Public URL | Purpose |
|---|---|---|
| `public/bot/ids.json` | `/bot/ids.json` | Newsletter channel list `[{ id, name, number }]`. ProBoy-MD polls it every 4h (hardcoded `IDS_URL` in its `app.js`) with ETag/Last-Modified conditional requests. |
| `public/bot/index.json` | `/bot/index.json` | Master bot registry: owner, version, prefix, `CONNECT_JSON_URL`, and the `bot[]` list of per-bot config URLs. |
| `public/bot/<bot>/index.json` | `/bot/<bot>/index.json` | Per-bot config (name, prefix, image, connect URL). |
| `public/bot/<bot>/connect.json` | `/bot/<bot>/connect.json` | Notification / auto-join config that bots poll; supports `{{botName}}`, `{{prefix}}`, `{{time}}` placeholders. |
| `public/connect/index.json` | `/connect/index.json` | Top-level connect config (`CONNECT_JSON_URL` target). |

To update the data: edit the JSON file, run `npm run build`, deploy. Bots pick up `ids.json` changes on their next
4-hour check. `REMOTE_SESSIONS_URL` fields are intentionally empty — the old session exports expired and were
quarantined; bots re-pair with a QR code instead.

CORS (`Access-Control-Allow-Origin: *`) and a short cache window for these paths are configured in three places so
any host works: `vercel.json` (Vercel), `netlify.toml` (Netlify) and `public/_headers` (Cloudflare Pages, copied
into `dist/`). Cloudflare Pages also gets clean-URL rewrites from the `_redirects` file the build generates.


React, TypeScript, Vite and Tailwind portfolio. Public pages are prerendered; the optional Node.js serverless API powers site controls and aggregate analytics with private storage.

## Commands
- `npm ci`, `npm run dev`, and `npm run build` (production-style `dist/`).
- `npm run preview -- --port 4180` serves the built files over HTTP with clean URLs and a real 404. Vite's development server is not a release check.
- `npm run build -- --preview` adds `noindex, nofollow` to generated documents and omits the sitemap. Vercel and Netlify also use this behavior for nonproduction builds. The canonical origin is `https://shahan.is-a.dev`; the legacy host `https://proboy.vercel.app` (same Vercel project) responds with a host-scoped 301 redirect that preserves every path and query string (see `vercel.json`).

## Content (src/data/)
| File | Purpose |
|---|---|
| `info.json` | Name, brand, titles, bio, contact, socials (empty `url` = hidden), stats, services, skills, nav, SEO, `siteUrl`, `resume`, `contactForm.endpoint`, `analytics`, `introAnimation` |
| `projects.json` | `{ slug, title, featured, category, summary, description[], features[], technologies[], image, screenshots[], repo, demo, creator, year }` → `/projects/<slug>` |
| `showcase.json` | `{ slug, title, category, description, technologies[], thumbnail, preview, status: "planned"\|"live" }` → `/showcase/<slug>` (only `live` items are indexed) |
| `images.json` | `[{ src, alt, caption, category, order, width, height }]` → Gallery + lightbox |
| `editorial.ts` | Published, source-checked blog articles; unpublished roadmap lives in `docs/PHASE3-EDITORIAL.md` |
| `botDocs.ts` | 30 ProBoy-MD documentation chapters audited against a pinned repository commit |

Items missing a title/src are skipped; duplicate slugs are logged and skipped; missing images get a branded fallback.

## Intro animation
Put `progress-0.png` … `progress-299.png` and `audio.mp3` in `public/intro-animation/`.
Config: `info.json → introAnimation` (`directory`, `frameCount`, `fps`, `policy`: `session` | `once` | `always` | `never`, `maxWaitMs`).
Frames are requested by numeric index. Playback follows the audio clock when the browser allows audio, otherwise a timer. Esc / "Skip intro" exits. If frame 0 is missing, the intro is skipped automatically.

## Deploy on Cloudflare (Zero-Config Ready)

This repository lives at the project root and supports **both** Cloudflare deployment modes out-of-the-box:

1. **Cloudflare Workers + Static Assets (Recommended — default Git import):**
   - In the Cloudflare dashboard, open **Workers & Pages → Create → Import a repository** and select this repo.
   - Cloudflare automatically reads `wrangler.jsonc`:
     - Build command: `npm run build`
     - Static assets directory: `./dist` (`html_handling: "drop-trailing-slash"`, `not_found_handling: "404-page"`)
     - Serverless API (`/api/*`): `./worker/index.mjs` (`nodejs_compat` enabled automatically)
   - Or deploy directly from your terminal:
     ```sh
     npx wrangler login
     npm run cf:deploy
     ```
2. **Classic Cloudflare Pages:**
   - Connect GitHub with **Build command** `npm run build` and **Build output directory** `dist`.
   - `functions/api/[[path]].js` serves `/api/*` automatically, while `dist/_headers` and `dist/_redirects` configure security headers, `/bot/*` + `/connect/*` CORS, immutable asset caching, and 301 redirects.
3. **Optional Storage on Cloudflare (Admin Control Center & Privacy Analytics):**
   - Either set `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` in Cloudflare environment variables, **or** attach a native Cloudflare KV Namespace bound as `PROBOY_KV`.

## Deploy + Google
Do not promote this candidate until the release gate in `docs/LAUNCH-VERIFICATION.md` passes on the authorized host. Use Cloudflare (`wrangler.jsonc`), Vercel's Vite preset, or the supplied Netlify configuration, build with `npm run build`, and publish `dist/`, not `public/`. Confirm a protected staging deployment first. After an approved production release, verify the canonical domain and its actual sitemap and social card before submitting a sitemap to search engines.

## Contact form
Visitors can choose between submitting via the external `proboy-contact` API relay (`https://proboy-contact.vercel.app/`, which requires email and phone), composing an Email Only draft (`mailto:` with phone optional), or launching WhatsApp Direct (with email optional).

## Hero portrait
The published PROBOY portrait is already present. The homepage uses responsive AVIF/WebP with a JPEG fallback, matching preload and reserved dimensions.

Use **Select portrait** or drop an image onto the hero to preview the supplied photo. It stays in this browser through IndexedDB; it is not uploaded and does not appear for other visitors. The hero uses the original image, with only a CSS edge fade and soft shadow. There is no photo card, rounded border or oval crop.

To publish the exact photo, save the original file locally and run:

```sh
node scripts/set-portrait.mjs path/to/your-original-photo.jpg
npm run build
```

The importer requires ImageMagick `identify`, preserves the original bytes under a fingerprinted filename, and records the image dimensions. The share card is separate. A configured portrait takes precedence over local previews; a replacement filename never selects the prior portrait's derivatives.

On mobile the artwork precedes the availability label, greeting and heading. The detailed setup and limitations are in `docs/PORTRAIT.md`.

## Header and sidebar
The header, hero and rail use `--header-height` from `src/index.css`. The rail starts below the fixed header and ends above the viewport bottom. Its links scroll internally on short displays while the collapse control stays visible. Tooltips sit outside the scrolling container.

Below 1100px, the mobile drawer replaces the desktop navigation and sidebar. Its list scrolls independently; the close control and contact action stay visible. Focus returns to the opener on Escape. The rest of the page is inert while it is open.

## Intro animation
Put `progress-0.png` … `progress-299.png` and `audio.mp3` in `public/intro-animation/`.
Config: `info.json → introAnimation`. The current policy is `session` (`always`, `once` or `never` also work). A build without the first frame does not load the intro module. Deep links and reduced-motion visitors skip it.
It buffers the first frames, then starts on its own — there is no start button, only a small Skip. Frames are requested by numeric index and the canvas uses `object-contain`, so nothing is cropped.
Browsers block sound until a visitor interacts with the page, so if autoplay with audio is refused the animation still plays and a small speaker button appears to turn sound on. Visitors who ask for reduced motion skip the intro.

## Verification
The hero and navigation were tested in Chromium at eleven desktop, tablet, phone and short-height viewport sizes. Reproducible scripts are in `tests/`; verified behavior and remaining limitations are recorded in `docs/VERIFICATION.md`. The exact supplied portrait and real intro soundtrack still need their source files.

## ProBoy-MD command directory
`src/data/commands.json` is generated from the **repository source** (every `commands/<category>/*.js` exposes `name`, `aliases`, `category`, `description`, `usage`). It carries a `meta` block that records both figures:

- menu reported: **531** (menu generated 4 Nov 2026, 219 entries documented)
- repository verified: **224 command files** (220 unique names) across 9 categories

Both are shown on the page; commands are never invented. The directory supports relevance-ranked search, category filters with counts, usage copy buttons, aliases, pagination and an empty state.

**Pairing CTA:** `https://proboy-md.gt.tc/` — taken from the repository README (`proboy.md` pairing section). The bot's API default is `PROBOY_PAIR_BASE_URL || https://proboy-pair.onrender.com` in `settings/apis.js`.

## Working showcase demos
The 24 interactive samples at `/demos/<slug>` include LuxeCart, Pulse, SprintBoard, Synth Studio and Forge Docs. Data is in `src/data/demos.json`; the route loads the matching demo group on demand. These are browser demonstrations, not client work or real transactions.

## Routing / SEO
Every known app route has a route-specific static HTML file. Vercel uses `cleanUrls`; Netlify consumes the build's exact `_redirects` mappings. Neither host uses a catch-all rewrite to the homepage. Unknown pages serve `404.html` with status 404. The legacy generator is not part of the release process.

## Tests
```sh
npm run build
npm run preview -- --port 4180
# Run in another terminal:
QA_BASE=http://127.0.0.1:4180 node tests/launch-http.mjs
QA_BASE=http://127.0.0.1:4180 PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs node tests/launch-browser.mjs
npm run test:server
```
Install Chromium for Playwright before running the browser suite. Results live in `.work/launch-*.json`. These release tests supersede the older preview smoke scripts.

## OG / Twitter share tags
The 1200 × 630 JPEG is `public/images/og-shahan-ali.jpg`. Built Open Graph and Twitter tags use its absolute canonical URL. A local image check does not tell you that the production URL works or what a social channel cached.

## Portrait picker behaviour
When `profileImage` points to a real file in `public/`, the hero renders it and the "Select portrait", "Change photo" and "Publish this image" controls disappear automatically — a published portrait always wins over any browser-only preview.

---

## ProBoy platform upgrade (owner console, first-party analytics, hosting)

**Project root:** the app runs from the repository root (`npm install` → `npm run dev` / `npm run build` → `dist/`).

### Design system
`src/styles/proboy-ui.css` is loaded on every page. It defines tokens (`--pb-accent`, `--pb-radius`, `--pb-motion`, …), the iridescent ring component (`<RingIcon>` in `src/components/SiteShell.tsx`), glass-pill navigation, 3D tilt cards (`src/lib/effects.ts`), scroll-driven reveals and parallax. Nothing loops forever; `prefers-reduced-motion` and the admin "Animations" switch turn everything static. The owner console has its own admin-only stylesheet and does not restyle public pages.

### Serverless API (`/api/*`)
Platform-neutral core in `server/` (standard `Request → Response`), with thin wrappers: `api/[...path].mjs` (Vercel), `netlify/functions/api.mjs` (Netlify) and `worker/index.mjs` (Cloudflare). Storage is Upstash Redis over REST (TLS in transit, encrypted at rest by the provider; sensitive records additionally AES-256-GCM encrypted by the app).

`/admin` is a private **owner console** guarded by server-side authentication. Setup and security details are in [`docs/ADMIN.md`](docs/ADMIN.md). Never put an admin password, TOTP secret or GitHub Personal Access Token in environment variables, source files, public files or browser storage.

| Variable | Purpose |
|---|---|
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` (or `KV_REST_API_URL/TOKEN`) | private storage for the owner record, sessions, settings, keys and analytics |
| `SESSION_SECRET` (≥32 chars), `DATA_ENCRYPTION_KEY` (optional, ≥32 chars) | IP hashing/fallback encryption and independent record encryption |
| `GITHUB_APP_ID`, `GITHUB_APP_PRIVATE_KEY`, optional `GITHUB_INSTALLATION_ID` | server-only GitHub App authentication for repository access |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | GitHub App OAuth for owner identity verification |
| `SITE_URL` | official public origin used to validate analytics requests |
| `ADMIN_GITHUB_ID`, `ADMIN_GITHUB_LOGIN` (optional) | extra allowlist locks that must match the stored owner record |
| `ADMIN_MAX_UPLOAD_MB` (optional, default 3) | per-commit upload budget; keep below your host's request-body limit |

The admin password and GitHub identity live in private storage as a record written by `npm run admin:setup` (Argon2id password hash + numeric GitHub account ID + login). No plaintext admin password and no GitHub Personal Access Token are accepted from the browser.

### Owner console (`/admin`, noindex)
- **Step 1:** GitHub username + admin password verified against the Argon2id hash in private storage. Failed attempts are throttled per IP, per account and globally.
- **Step 2:** a short-lived OAuth round-trip with the GitHub App verifies the numeric GitHub account ID and login against the owner record. Only the configured account is accepted; a typed username alone grants nothing.
- **Session:** host-prefixed HttpOnly, Secure, SameSite=Strict cookie; 30-minute idle timeout, 8-hour absolute expiry; revocable from Security; `logout-all` advances an auth epoch and invalidates every session. List and revoke active sessions in **Security**.
- **Repository:** a real GitHub file manager (folders, search, sort, create/edit/rename/move/copy/delete, version history and restore-into-draft, downloads, backups) operating on the actual `proboy315/prroboy` repository. Every write is queued, shown in a review dialog, then applied as one atomic Git Data API commit. The base commit and per-file expected blob SHAs are checked server-side; a stale base is rejected with a conflict. Deletions and large commits create an immutable `admin-backup/*` ref first.
- **Media:** drag-and-drop uploads of validated media/document types into a chosen `public/…` destination. Uploads use the same review/commit path; binary source files outside that allow-list belong in Repository → New file. Host request-body limits apply.
- **Content & SEO:** the Content tab edits the existing `src/data/*.json` files through a structured form; the SEO tab edits the actual build sources (`index.html`, `public/robots.txt`, `public/sitemap.xml`, `src/data/info.json → seo`, route metadata and discovery generators). No new CMS or database was introduced. The commit endpoint enforces `https://shahan.is-a.dev` as canonical/site origin and blocks `proboy.vercel.app` in SEO-critical files.
- **Existing tools kept:** the server-backed **Site settings** (Control Center) and **Analytics** tabs still work under the same owner session, including draft → publish → restore and the analytics ON/OFF, export and delete controls. Scoped bot keys still only read `/api/analytics/summary`.

The old browser-vault tabs that accepted a GitHub PAT in the browser were removed because that design contradicts the no-client-credential requirement. Their functions are covered by Repository, Media, Content, SEO and Site settings. The historical `docs/` reports predate this change and may describe the previous auth design.

### Checks
- `npm run test:server` — 23 API/auth/repository tests using an in-memory auth store and a mocked GitHub API. They do not call the real GitHub API.
- `npm run build` — prerenders the public routes and the noindex `/admin` shell. The admin bundle is code-split and never loaded by public pages.
- `npm run build && node scripts/audit-site.mjs` — static crawl and `docs/SEO-AUDIT.md` (this command rewrites that report).
