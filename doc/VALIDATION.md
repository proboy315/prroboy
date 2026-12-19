# Redesign QA — local evidence

OpenAI ChatGPT • workspace clock 2026-12-19 • baseline `1f613d2` against uncommitted redesign. See [handoff](AI-HANDOFF.md).

| Check | Original | Redesign |
|---|---|---|
| npm production build | pass, 89 route documents | pass, 91 route documents |
| Sitemap | 85 | 87, all original URLs retained |
| Static audit, broken internal links or missing assets | none reported | none reported |
| Canonical, sitemap, structured data, duplicate meta, missing alt or thin-page warnings | none reported | none reported |
| Existing noindex | 4 | same 4 |
| Server tests | 23/23 | 23/23 |
| TypeScript no-emit | 40 errors | same 40, diagnostic output identical |
| Home at 1440 × 900 and 390 × 844 | one H1, no page-width overflow | one H1, no page-width overflow |

The repository audit ran on both built outputs without overwriting the existing `docs/SEO-AUDIT.md`. Report differences were confined to counts. 72 legacy standalone HTML files were inventoried separately; many lack page-level canonical tags. No attempt was made to change those. Existing intentional noindex routes are `/404`, `/admin`, `/demos/control-room`, `/projects/proboy-camlink`. Robots.txt is byte-identical. For the 85 original sitemap routes, generated canonical and robots tags matched. Only `/demos` changed generated title, description and JSON-LD (collection grew from 24 to 26). New `/demos/stride-lab` and `/demos/orbit-cinema` use the existing discovery and schema pipeline. The development HTML title and hero image preload were updated; production home metadata is still generated from the original SEO data. The build updates discovery timestamps including sitemap lastmod.

All 87 sitemap paths returned HTTP 200 against the local production preview; a missing path returned 404. A previous running preview retained stale HTML after a rebuild; a new preview process served the correct assets. Chromium smoke tests at 1330 and 390 px exercised open/close intro, Showcase navigation including mobile menu, product and variant selection, shopping bags and sample order completion on Stride Lab and Atelier Noir, plus movie/time/seat selection, confirmation and restart on Orbit Cinema. No uncaught browser errors in those flows. External traffic blocked during final local browser checks. Motion and appearance inspected separately at 1440 and 390 px. No full assistive technology or physical device audit.

One unthrottled Chromium local load per width recorded LCP/CLS proxies: original desktop 512 ms / 0.038, mobile 268 ms / 0; final desktop 644 ms / 0, mobile 540 ms / 0.023. These are noisy single navigations under different network interception conditions; LCP was slower in these samples. They are **not** comparable field Core Web Vitals, INP, Google rankings, Lighthouse scores or evidence of a search uplift. Repeat with controlled cache, network and CPU profiles; check real-user data, Search Console, sitemap ingestion, rich results and referral visibility after authorized deployment. The owner's historical scores have not been reproduced.

Existing type errors concern `src/components/admin/{AdminContentTab,AdminProjectsTab,AdminPublicStudioTab,AdminSeoTab,AdminThemeTab}.tsx` and `src/lib/vault.ts`, chiefly mismatches with `src/lib/githubApi.ts`. Fixing these is not part of the redesign. Production integrations (owner login, live GitHub writes, analytics persistence, real message delivery) were not tested. No secrets were created, no commit or push, no live release. The original public photo ZIP still ships with the static assets; review separately with the owner before publishing.
