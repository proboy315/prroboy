# PROBOY — Optimization and QA Handoff Report

Date: 16 December 2026  
Project: Shahan Ali (PROBOY) portfolio — https://proboy.vercel.app/  
Repository: https://github.com/proboy315/prroboy (HEAD at start: `c860379`)

## 1. Scope and workspace setup

- The upstream repository was cloned into the workspace root with its `.git` directory, remote `origin`, branch `main`, and repository metadata intact. The original workspace contained only a generic Vite scaffold; that scaffold was moved to `/tmp/proboy-workspace-scaffold-backup` before the repository was placed at the root.
- `npm ci` installed 105 locked packages with 0 reported vulnerabilities.
- Baseline commands: `npm run build` (88 route documents, 84 sitemap URLs), `npm run preview`, `npm run test:server`.
- Production baseline checked on 16 December 2026 before any deployment: 84/84 live sitemap URLs returned 200, `/Contact_Us` returned 404, and a nonexistent URL returned 404.
- No Git commits or pushes were made. All changes are uncommitted in the working tree for review.
- No new dependencies were added and `package.json` was not changed.

### Environment variables

`.env.example` documents the variables needed for optional/full production features; none were invented or written during this task.

- `GEMINI_API_KEY`, `APP_URL` — Gemini-related demo/app support.
- `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` — durable private storage for Control Center/analytics.
- `ADMIN_USERNAME`, `ADMIN_PASSWORD_HASH`, `ADMIN_TOTP_SECRET`, `SESSION_SECRET`, `DATA_ENCRYPTION_KEY` — owner authentication and encryption.
- `SITE_URL` — public origin used for request validation.
- `PROBOY_ALLOW_MEMORY_STORE` — local development only.

The static production build runs without these values. Admin login, analytics persistence, Gemini-backed features and contact-form delivery were not exercised end-to-end because the deployment credentials and external accounts are not available here.

## 2. What was implemented

- **Legacy redirect:** `/Contact_Us` now permanently redirects to `/contact` on Vercel and Netlify; the generated `dist/_redirects` also contains `/Contact_Us /contact 301`.
- **Metadata consistency:** one public site name, `Shahan Ali (PROBOY)`, for `og:site_name`, `WebSite.name` and ProfilePage data. Homepage meta description shortened from 166 to 162 characters and rewritten more directly. Indexable pages now emit `index, follow, max-image-preview:large, max-snippet:-1`. `twitter:image:alt` was added. The repository audit’s site-name rule and the optional `scripts/gen-seo.mjs` generator were aligned.
- **AEO/direct answers:** homepage FAQ questions are now real `<h3>` headings inside their disclosure controls instead of `<span>` text, with stable IDs. Added visible, answer-ready FAQ sections to `/projects` (3 questions) and `/services` (3 questions), with matching FAQPage JSON-LD. Added a concise About lead paragraph and changed “Background” to “Who is Shahan Ali (PROBOY)?”. Project, service and ProBoy-MD question headings with IDs increased from 1/23 to 35/36.
- **Content/readability:** rewrote the homepage/About biography into shorter sentences and three shorter paragraphs, rewrote the three “Engineering Approach” cards, extended the contact FAQ answer, and kept every claim grounded in existing source copy.
- **Images:** all rendered images in the 84 sitemap pages now have explicit width and height. Homepage and About portraits and certificate images, project cards on `/` and `/projects`, and project detail heroes use AVIF/WebP `<picture>` sources with JPEG fallbacks and `srcset`/`sizes`; below-the-fold images remain lazy-loaded and the hero portrait remains eager/preloaded. Modal and 3D-viewer images gained explicit dimensions and descriptive alt text.
- **Breadcrumbs:** visible, accessible breadcrumb navigation (Home / Demos / current demo) and BreadcrumbList JSON-LD were added to all 24 demo detail pages. Every non-home sitemap page now has BreadcrumbList JSON-LD, and 82 of 83 have a visible breadcrumb.
- **Structured data:** preserved all existing schema types and enriched the graph with stable `@id`s, ProfilePage identifiers/descriptions, WebSite/Person relationships, SpeakableSpecification on the homepage and About ProfilePage only, `programmingLanguage` for ProBoy-MD and project code, FAQ IDs, ImageObject dimensions, service/project/demo identifiers, and entity references. Removed duplicate inline `Person` nodes from blog and ProBoy-MD documentation graphs by referencing the single `#person` entity.
- **Discovery files:** regenerated `public/llms.txt`, `public/llms-full.txt` and the generated date in `public/sitemap.xml` with the repository’s `scripts/generate-discovery.mjs`.
- **Audit tooling:** updated the hardcoded `og:site_name` expectation in `scripts/audit-site.mjs`.

## 3. Files modified

Source and configuration:

- `index.html`
- `vercel.json`
- `netlify.toml`
- `vite.config.ts`
- `src/data/info.json`
- `src/lib/seo.ts`
- `src/entry-server.tsx`
- `src/pages/Home.tsx`
- `src/pages/About.tsx`
- `src/pages/ProjectsPage.tsx`
- `src/pages/Services.tsx`
- `src/pages/ProBoyMd.tsx`
- `src/pages/Demos.tsx`
- `src/pages/Blog.tsx`
- `src/pages/BotDocs.tsx`
- `src/pages/demos.css`
- `src/components/DemoPrimitives.tsx`
- `src/components/ProductAngleViewer.tsx`
- `src/components/series/primitives.tsx`
- `src/components/series/Modals.tsx`

Generated/tooling:

- `public/llms.txt`
- `public/llms-full.txt`
- `public/sitemap.xml`
- `scripts/audit-site.mjs`
- `scripts/gen-seo.mjs`

New report:

- `docs/OPTIMIZATION-REPORT-2026-12-16.md` (this file)

`docs/SEO-AUDIT.md` was regenerated by the audit command and returned to the same content as HEAD; it is not part of the diff. `tsconfig.tsbuildinfo` is a generated cache and was restored from HEAD.

Note on generated files: `scripts/generate-discovery.mjs` rewrites `public/sitemap.xml` in its standard simpler format and sets the generated dates to 2026-12-16. The served `dist/sitemap.xml` is still generated by `scripts/build.mjs` with the pre-existing lastmod/changefreq/priority fields.

## 4. Before-and-after verification

Baseline values are from the live site fetched on 16 December 2026 before deployment or from the pre-edit local build; “after” values are from the final local production build and local preview server. The live production site has not been updated yet.

| Check | Before | After (local build/server) | Status / note |
|---|---|---|---|
| Sitemap URLs returning 200 | 84/84 live | 84/84 local | Preserved |
| Nonexistent URL | 404 live | 404 local (custom 404 body) | Preserved |
| `/Contact_Us` | 404 live | 308 → `/contact` locally; 301 rules in Vercel/Netlify output | Code/content verified; edge deployment still required |
| Canonical missing/mismatch | 0 | 0 | Preserved |
| Pages with exactly one H1 | 84/84 | 84/84 | Preserved |
| Duplicate titles / descriptions | 0 / 0 | 0 / 0 | Preserved |
| Title/description length range | 99–174 chars | 99–174 chars | Only homepage description changed, 166 → 162 |
| Noindex URLs inside sitemap | 0 | 0 | Intentional noindex routes unchanged |
| Broken internal links/assets | none | none | Repo audit exit 0 |
| Thin indexable pages (<150 words per repo audit) | none | none | Not a page-word target, just the audit threshold |
| Images rendered across sitemap pages | 23 | 23 | Scope: all 84 sitemap pages |
| Images using AVIF/WebP or `<picture>` sources | 7/23 | 19/23 | Remaining 4 are remote Unsplash demo photos requested with `auto=format` |
| Images missing width/height | 6 | 0 | Fixed |
| Images missing alt | 0 | 0 | Preserved |
| Lazy-loaded images | 22/23 | 22/23 | Hero LCP image stays eager |
| Question-style headings | 7 pages, 23 total, 1 with ID | 11 pages, 36 total, 35 with ID | Improved |
| FAQPage schema | 7 pages | 9 pages, 33 questions | Services hub + Projects added; ProBoy-MD home FAQ retained |
| BreadcrumbList schema pages | 59 | 83 (all non-home sitemap URLs) | Improved |
| Visible breadcrumb nav pages | 58 | 82 | `/proboy-md` is a top-level product page without visible crumb; its schema exists |
| Nested sitemap pages lacking both visible and schema breadcrumbs | 24 (demo details) | 0 | Fixed |
| Pages with SpeakableSpecification | 0 | 2 (`/`, `/about`) | Selectors verified in rendered HTML |
| JSON-LD parse errors | 0 | 0 | Valid |
| Duplicate `@id` entities within one page | 40 blog/docs pages (found during audit) | 0 | Person duplicates removed; docs reference ProBoy-MD `#software` |
| Overall headings with IDs | 154/1596 | 189/1610 | 35/36 question headings now have IDs; many sample-demo UI headings still have no IDs |
| Meta description homepage | 166 chars | 162 chars | Improved naturally; no universal limit was assumed |
| Content readability (58 content pages; `<main>` paragraphs only) | median Flesch 46, mean 42.4 | median 46, mean 42.9 | See methodology below |
| About page Flesch ease | 17 | 31 | Clear improvement |
| Homepage Flesch ease | 19 | 21 | Slight improvement |
| Homepage body text words | 2,063 | 2,077 | Counting rule below |
| Homepage main-paragraph text words | 1,134 | 1,148 | Counting rule below |
| Homepage raw HTML size | 110,312 bytes | 115,481 bytes | Richer schema/picture markup added |
| Homepage text-to-HTML ratio | 13.8% | 13.2% | Analyzer heuristic only; see limitations |
| Main JS bundle | 344.40 kB raw / 108.47 kB gzip | 349.50 kB raw / 109.75 kB gzip | +5.10 kB raw |
| Main CSS bundle | 120.28 kB raw / 23.94 kB gzip | 124.20 kB raw / 24.90 kB gzip | +3.92 kB raw |
| Prerendered route documents | 88 | 88 | Unchanged |
| Fonts | 3 local `@font-face` rules with `font-display: swap`; no external font stylesheet | unchanged | Verified in source |

### Counting and measurement rules

- **URLs and markup:** every indexable sitemap URL from the built `dist/sitemap.xml` was parsed and/or fetched. The local preview server served the built `dist/`; the 84-URL live baseline was fetched separately before deployment.
- **Images:** count of `<img>` elements across the 84 sitemap documents. “Modern” means an AVIF/WebP source inside a `<picture>` or a `.avif`/`.webp` image URL. Remote Unsplash images are counted as non-modern local assets even though their `auto=format` request may return a modern format depending on the browser.
- **Words:** the 2,063 → 2,077 figures are regex word tokens in the rendered `<body>` text after removing scripts, styles, SVG and markup. The 1,134 → 1,148 figures are words in `<main>` paragraph elements longer than 25 characters. Different scopes explain why third-party reports can show 154, 1,912 or 39 words: for example, this page has a 39-word FAQ answer and a 24-word `twitter:description`-scale meta description; those are not whole-page counts.
- **Readability:** Flesch Reading Ease and Flesch–Kincaid Grade Level computed on `<main>` paragraph text of 58 content routes (home, About, Contact, Services and service details, Projects and project details, Blog and articles, ProBoy-MD docs, Press, Mentions, Privacy). The baseline and after values use the identical tokenizer, sentence splitting and syllable method. Flesch is a rough English heuristic, not an accessibility score or a search-ranking factor.
- **Homepage text-to-HTML ratio:** visible body text characters after markup/script/style removal divided by raw HTML bytes. It treats inline entities and whitespace differently from third-party tools, so it is only a trend indicator.

## 5. Test results

- `npm ci` — completed using the committed lockfile.
- `npm run build` — passed; 88 route documents prepared; 84 sitemap URLs.
- `npx tsc --noEmit -p tsconfig.json` — exit 0 after removing two now-unused imports introduced during this task.
- `node scripts/audit-site.mjs` — exit 0; no broken internal links/assets, no canonical, sitemap, structured-data or duplicate title/description findings, no thin pages, no metadata warnings, no images without alt.
- `npm run test:server` — 34/34 passed.
- Local production-style crawl (`node scripts/serve-build.mjs --port 4180`) — 84/84 sitemap URLs returned 200; `/Contact_Us` returned 308 with `Location: /contact`; followed to the contact page with 200; `/does-not-exist-proboy-xyz` returned 404; `/projects/camlink` returned 308 to `/projects/proboy-camlink`; `/about/` returned 308 to `/about`.
- `robots.txt`, `sitemap.xml`, `llms.txt`, `llms-full.txt`, `ai.txt`, `feed.xml`, `favicon.ico` and `/images/og-shahan-ali.jpg` all returned 200 from the local server. The OG image is still 1200×630 and 94,176 bytes.
- `vercel.json`, `src/data/info.json`, `wrangler.jsonc` and `netlify.toml` parsed successfully; configured permanent redirects are `/Contact_Us` → `/contact`, then the pre-existing redirects.
- `git diff --check` — clean.
- Not run: browser-based hydration/console checks, screenshot-based responsive QA, keyboard/focus testing in a browser, Google Search Console submission, field Core Web Vitals, external AI citation checks and contact-form delivery tests. No browser test runner is installed in this workspace, and external account access is unavailable.

## 6. Final scorecard (internal QA, not an external audit score)

This scorecard reports what was independently measured. Arena’s 83/76/60/65 scores and SAGE’s 68/100 were not re-run, and no comparable third-party score is claimed. The internal checks below are binary/evidence based rather than a synthetic 100-point grade.

| Area | Evidence after implementation | Result |
|---|---|---|
| Technical SEO / crawlability | 84/84 sitemap URLs 200; real 404; permanent `/Contact_Us` redirect in local server and hosting configs; 0 canonical errors; one H1 on all 84 pages; 0 broken internal links/assets; robots/sitemap/llms/feed served | Pass |
| Indexability and metadata | 0 duplicate titles/descriptions; noindex set unchanged (404, admin, control room, archived CamLink); rich robots directive on indexable pages; consistent OG/Twitter metadata and site name | Pass |
| Structured data | JSON-LD parses on all pages; 35/36 question headings have IDs; stable `@id`s for Person, ProfilePage, WebSite, projects, services, demos, FAQ and breadcrumbs; 0 duplicate `@id` nodes within pages; 9 FAQPages, 83 BreadcrumbLists, 2 Speakable Specifications | Pass |
| Answer readiness (AEO) | 36 question headings on 11 pages; direct answer text under every question section; visible FAQ on home, Services hub, 5 service details and Projects; question–answer copy matches schema | Pass with caveat: not every legacy answer is 40–60 words |
| Entity / GEO / LLMO | Consistent `Shahan Ali (PROBOY)` name, aliases and entity links; verified owner profiles only in `sameAs`; ProBoy-MD author/ownership relationships; `llms.txt` and `llms-full.txt` regenerated and served; AI crawler allow-list in `robots.txt` preserved | Pass within repository scope; external citations not tested |
| Images / front-end delivery | 23/23 rendered images have dimensions and alt text; 19/23 are local AVIF/WebP or `<picture>` images; 4 remote demo photos use `auto=format`; 22 lazy; LCP hero eager + preloaded; fonts local with `font-display: swap` | Pass with documented remote-image exception |
| Content / readability | Median Flesch unchanged at 46; mean 42.4 → 42.9; About 17 → 31; homepage 19 → 21; Projects 27 → 33.6; Services hub 29.4 → 34.3; technical pages remain hard (lowest 12 on `/projects/proboy-js-obfuscator`) | Partially improved; not all technical content was simplified |
| Accessibility / UX fundamentals | Semantic FAQ headings, visible accessible breadcrumb nav, `aria-current` on current demo crumb, focus-visible styling for crumbs, explicit image dimensions/alt, zero layout reservations changed in existing CSS | Improved structurally; browser interaction testing not performed |
| Build and regression | Production build passes; TypeScript passes; repo audit exit 0; server tests 34/34; clean diff check | Pass |

## 7. Remaining limitations and risks

1. **Production is not updated.** The live deployment still serves the pre-change build. `/Contact_Us` will remain a live 404 until these changes are deployed through the owner’s established workflow.
2. **No deployment credentials or Git push.** No Vercel/Netlify/Cloudflare tokens were available in the environment, and no commit/push was made (in line with the task’s no-commit/no-push restriction). The redirect and all other changes are verified only against the local production-style server and hosting configuration files.
3. **No browser E2E.** Responsive layout, hydration, console output, keyboard interaction and reduced-motion behavior were not exercised in a real browser here. The markup/CSS changes were kept additive and generic. Run a browser QA pass after deployment, especially on the 24 demo pages where breadcrumbs were inserted and on `/about` and `/` image wrappers.
4. **Text-to-HTML ratio and readability are not universally improving.** Richer JSON-LD and picture markup increased raw homepage HTML by about 5.2 KB and lowered the text/HTML ratio from 13.8% to 13.2%. Global readability median is unchanged and technical project/service pages remain difficult by a general-readability measure. These are heuristics, not Google ranking factors; no further content was rewritten beyond the authorized scope.
5. **Remote demo imagery.** Four Unsplash photos remain third-party URLs (with `auto=format`). Local conversion to AVIF/WebP would require downloading and adding third-party assets, which was intentionally avoided.
6. **Some demo UI headings have no IDs.** Overall heading IDs remain 189/1,610 because sample-demo interfaces contain many decorative subsection headings without anchor IDs. This was not bulk-changed to avoid altering demo content and behavior. All 36 question headings except one demo CTA have IDs.
7. **External verification unavailable.** Google indexing/rankings, Core Web Vitals field data, AI crawler logs/citations, contact-form delivery, Upstash/admin configuration and social platform ownership cannot be verified from this environment. No SEO score increase is claimed.

## 8. Deployment requirements

1. Review the uncommitted diff (`git status`, `git diff`). No commit or push has been made.
2. Commit and push through the established repository workflow, or deploy the built `dist/` with an authenticated Vercel/Netlify/Cloudflare session.
3. If deploying on Vercel: the repository is configured as a Vite project with `npm run build` and `dist`; the new `/Contact_Us` redirect is in `vercel.json`. Netlify has the equivalent 301 rule in `netlify.toml`; Cloudflare-style static hosts receive the same rule through generated `dist/_redirects`.
4. Confirm these post-deploy checks:
   - `GET https://proboy.vercel.app/Contact_Us` returns a single permanent redirect to `/contact` (no chain or loop).
   - A nonexistent URL still returns a real 404.
   - All 84 sitemap URLs return 200 and sitemap/canonical URLs match.
   - Set host environment variables from `.env.example` if Control Center, analytics persistence, Gemini features or form delivery are intended to work. Do not put these values in `VITE_*` variables.
5. After deployment, run browser-based responsive, accessibility and contact-form checks; only then update external SEO/AEO/GEO/LLMO scores and resubmit the sitemap in Search Console.

## 9. Reproducibility

```bash
npm ci
npm run build
npx tsc --noEmit -p tsconfig.json
node scripts/audit-site.mjs
npm run test:server
node scripts/serve-build.mjs --port 4180 --host 127.0.0.1
```

Local server notes: request `/`, `/about`, `/contact` and the other sitemap URLs from the final `dist/sitemap.xml`; test `/Contact_Us`, `/does-not-exist-proboy-xyz` and `/about/`. The project’s `npm run preview` script uses the same server helper.
