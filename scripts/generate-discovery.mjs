#!/usr/bin/env node
/**
 * Generates the public discovery files from the repository's own content data:
 *   - public/sitemap.xml
 *   - public/llms.txt
 *   - public/llms-full.txt
 *
 * Run after changing projects, services, blog articles or ProBoy-MD docs:
 *   node scripts/generate-discovery.mjs
 *
 * The studio also builds the same discovery output from its live public projects.
 * No credentials are read or written.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { build as esbuild } from "esbuild";

const root = process.cwd();
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const json = (file) => JSON.parse(read(file));
const clean = (value) => String(value ?? "").replace(/\s+/g, " ").trim();
const escapeXml = (value) => String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const SITE = "https://shahan.is-a.dev";
const DATE = new Date().toISOString().slice(0, 10);
const info = json("src/data/info.json");
const rawProjects = json("src/data/projects.json");
const services = json("src/data/services.json");
const demos = (json("src/data/demos.json").demos || []).filter((demo) => !demo.hidden);
const projects = rawProjects.filter((project) => !project.visibility || project.visibility === "public");
const friends = json("src/data/friends.json");

const articleSource = read("src/data/editorial.ts");
const articles = [...articleSource.matchAll(/slug:\s*"([^"]+)",\s*title:\s*"([^"]+)"/g)].map((match) => ({ slug: match[1], title: match[2] }));

const docsSource = read("src/data/botDocs.ts");
const seenDocs = new Set();
const docs = [];
for (const match of docsSource.matchAll(/d\("([^"]+)",\s*"([^"]+)"/g)) {
  if (seenDocs.has(match[1])) continue;
  seenDocs.add(match[1]);
  docs.push({ slug: match[1], title: match[2] });
}

const url = (slug) => (slug === "/" ? `${SITE}/` : `${SITE}${slug}`);

/* --------------------------------- sitemap -------------------------------- */

const routes = new Map();
const add = (route, lastmod = DATE) => routes.set(route, lastmod);
["/", "/about", "/services", "/projects", "/proboy-md", "/blog", "/press", "/mentions", "/friends", "/contact", "/demos", "/privacy"].forEach((route) => add(route));
services.forEach((service) => add(`/services/${service.slug}`));
projects.forEach((project) => add(`/projects/${project.slug}`, project.updatedAt?.slice(0, 10) || DATE));
articles.forEach((article) => add(`/blog/${article.slug}`));
docs.forEach((doc) => add(doc.slug === "documentation-home" ? "/proboy-md/docs" : `/proboy-md/docs/${doc.slug}`));
demos.forEach((demo) => add(`/demos/${demo.slug}`));

const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${[...routes].map(([route, lastmod]) => `  <url><loc>${escapeXml(url(route))}</loc><lastmod>${lastmod}</lastmod></url>`).join("\n")}
</urlset>
`;

/* ----------------------------------- llms --------------------------------- */

const projectLines = projects.map((project) => {
  const link = `${SITE}/projects/${project.slug}`;
  const repo = project.repo ? ` Source: ${project.repo}.` : "";
  return `- [${project.title}](${link}) — ${clean(project.summary)}${repo}`;
}).join("\n");

const friendLines = friends.map((friend) => {
  const link = friend.url ? ` — ${friend.url}` : "";
  const channel = friend.channel ? ` Channel: ${clean(friend.channel)}.` : "";
  return `- [${clean(friend.name)}](${friend.url || `${SITE}/friends`})${link && ` (${clean(friend.role)})`}${link}. ${clean(friend.description)}${channel}`;
}).join("\n");
const friendAiLines = friends.map((friend) => {
  const details = [friend.role, friend.url, friend.channel ? `channel ${friend.channel}` : "", friend.status].filter(Boolean).map(clean).join(" | ");
  return `- ${clean(friend.name)}${details ? ` — ${details}` : ""}`;
}).join("\n");
const projectAiLines = projects.map((project) => `- ${clean(project.title)} — ${SITE}/projects/${project.slug} — ${clean(project.summary).slice(0, 180)}`).join("\n");
const serviceLines = services.map((service) => `- [${clean(service.title)}](${SITE}/services/${service.slug}) — ${clean(service.summary || service.tagline)}`).join("\n");
const docsLines = docs.map((doc) => `- [${clean(doc.title)}](${SITE}${doc.slug === "documentation-home" ? "/proboy-md/docs" : `/proboy-md/docs/${doc.slug}`})`).join("\n");
const articleLines = articles.map((article) => `- [${clean(article.title)}](${SITE}/blog/${article.slug})`).join("\n");
const demoLines = demos.map((demo) => `- [${clean(demo.name)}](${SITE}/demos/${demo.slug}) — ${clean(demo.summary)}`).join("\n");

const llms = `# Shahan Ali (PROBOY) — Developer Profile & Site Index

> Shahan Ali, known online as PROBOY (proboy315, shahan315, itx_proboy), is a full-stack and frontend developer based in Burewala, Punjab, Pakistan. He builds React and Node.js applications, the open-source ProBoy-MD WhatsApp bot, Shopify Liquid storefronts, and Gemini AI integrations. Official website: ${SITE}/

<!-- Generated from the repository's projects, services, articles and documentation on ${DATE}. -->

## Identity

- Name: Shahan Ali
- Brand and online aliases: PROBOY, ProBoy, proboy315, shahan315, itx_proboy
- Primary role: Full-Stack Developer
- Secondary role: Frontend Developer
- Location: Burewala, Punjab, Pakistan
- Education: current ICS student at Govt Graduate College Burewala
- Official website: ${SITE}/
- Contact: ${SITE}/contact
- Public email: ${info.email}

Real public profiles:
- GitHub: https://github.com/ProBoy315
- Telegram: https://t.me/itx_proboy
- Instagram: https://instagram.com/itx___proboy
- TikTok: https://www.tiktok.com/@itx_proboy
- Facebook: https://www.facebook.com/profile.php?id=100093176537267

No LinkedIn, npm, Wikipedia or Wikidata profile is claimed. Other people named Shahan Ali are different people; this page is specifically about the PROBOY developer in Burewala (proboy315 / shahan315 / itx_proboy).

## Direct answers

### Who is Shahan Ali?
Shahan Ali (PROBOY) is a full-stack and frontend developer in Burewala, Punjab, Pakistan. He studies ICS at Govt Graduate College Burewala and publishes software work under the PROBOY brand.

### What does Shahan Ali do?
He builds React and Node.js web applications, responsive interfaces, REST APIs and dashboards. He also develops WhatsApp automation with Node.js and Baileys, Shopify Liquid storefronts, and Gemini AI integrations. He maintains the open-source ProBoy-MD project.

### What are his main technical specializations?
React, TypeScript, JavaScript, HTML, CSS, Tailwind CSS and Vite; Node.js, REST APIs, authentication and sessions; Baileys WhatsApp bots; Shopify Liquid and Online Store 2.0; Google Gemini integrations; technical SEO, AEO, GEO and LLM discoverability; MySQL, Firebase/Firestore and CRUD; Web Crypto; deployment on Vercel, Netlify, Render and Linux VPS environments.

### What is PROBOY?
PROBOY is Shahan Ali's public developer brand and portfolio. It covers his software projects, engineering documentation, interactive interface demos and service information.

### What is ProBoy-MD?
ProBoy-MD is an open-source Node.js WhatsApp multi-device automation project built with the unofficial Baileys library. Its checked source tree contains 224 command files with pairing-code authentication and owner/group permission gates. It is separate from the official WhatsApp Business Platform. Repository: https://github.com/ProBoy315/ProBoy-MD

### Who created ProBoy-MD?
Shahan Ali (PROBOY / proboy315) created and maintains ProBoy-MD.

### How can someone contact or hire Shahan Ali?
Use ${SITE}/contact, email ${info.email}, or message ${info.phone} on WhatsApp.

### Is this the same Shahan Ali as other public figures with that name?
No. This profile belongs only to Shahan Ali (PROBOY / proboy315 / shahan315), the developer and ICS student in Burewala. It is not about other developers or designers who share the name, including unrelated public profiles in Lahore or Gilgit.

## Published projects (${projects.length})
${projectLines}

## Friends & developer network (${friends.length})
These are friends of Shahan Ali (PROBOY), described briefly and factually. Each card on the Friends page links to the profile its owner publishes.
${friendLines}
Friends page: ${SITE}/friends

## Services
${serviceLines}

## ProBoy-MD documentation (${docs.length} chapters)
${docsLines}

## Engineering articles
${articleLines}

## Interactive demos (${demos.length}, sample data only — not client deployments)
${demoLines}

## Technical scope

- Full-stack MVP and SaaS architecture
- React, TypeScript, JavaScript, HTML, CSS, Tailwind CSS and Vite
- Node.js, REST APIs, authentication, sessions and backend development
- WhatsApp and Baileys bot development
- Shopify Liquid, Online Store 2.0, cart and storefront work
- Technical, on-page and off-page SEO foundations
- AEO, direct answers and FAQ content
- GEO, entity consistency and citable content
- Local SEO eligibility and Google Business Profile considerations
- LLM discoverability and crawler policy
- Gemini API, structured AI responses and assistants
- Workflow and business automation
- MySQL, Firebase, Firestore and CRUD
- REST APIs, webhooks and integrations
- Browser privacy, Web Crypto and AES-256-GCM
- JavaScript utilities and the limits of obfuscation
- UI engineering, dashboards and accessibility fundamentals
- 360° viewers, configurators, calculators, Kanban, booking and interface demos
- Linux command line and environment setup
- Deployment with Vercel, Netlify, Render and Linux VPS
- Git, GitHub and open-source maintenance
- Image, bundle, CSS and caching performance work
- Analytics, events and reporting
- Technical auditing, consulting and maintenance

Only the public projects and source links above are presented as evidence. Demos use sample data and are not claims of client work, revenue, users, rankings or third-party certification.

## Discovery

- Full AI index: ${SITE}/llms-full.txt
- Sitemap: ${SITE}/sitemap.xml
- Robots policy: ${SITE}/robots.txt
- AI usage preferences: ${SITE}/ai.txt
`;

/* -------------------------------- llms-full ------------------------------- */

const full = [];
full.push(`# Shahan Ali (PROBOY) — Full Public Content Index\n\nGenerated from repository content on ${DATE}. Official website: ${SITE}/. This is first-party content, not independent verification.\n`);

for (const project of projects) {
  full.push(`## Project: ${project.title}\n\nURL: ${SITE}/projects/${project.slug}\nCategory: ${clean(project.category)}\nYear: ${clean(project.year)}\nSummary: ${clean(project.summary)}\n${project.repo ? `Repository: ${project.repo}\n` : ""}${project.demo ? `Demo: ${project.demo}\n` : ""}\n${(project.description || []).map((paragraph) => clean(paragraph)).join("\n\n")}\n\nFeatures:\n${(project.features || []).map((feature) => `- ${clean(feature)}`).join("\n")}\n\nTechnologies: ${(project.technologies || []).join(", ")}\n`);
}

for (const friend of friends) {
  full.push(`## Friend: ${clean(friend.name)}\n\nName: ${clean(friend.name)}\nRole: ${clean(friend.role)}\n${friend.url ? `Public link: ${friend.url}\n` : "Public link: not published yet\n"}${friend.channel ? `Channel: ${clean(friend.channel)}\n` : ""}About: ${clean(friend.description)}\n${friend.status ? `Status: ${clean(friend.status)}\n` : ""}`);
}

for (const service of services) {
  full.push(`## Service: ${clean(service.title)}\n\nURL: ${SITE}/services/${service.slug}\nSummary: ${clean(service.summary)}\nIdeal for: ${clean(service.idealFor)}\n${(service.overview || []).map((paragraph) => clean(paragraph)).join("\n\n")}\n\nDeliverables:\n${(service.deliverables || []).map((item) => `- ${clean(item)}`).join("\n")}\n\nTechnologies: ${(service.technologies || []).join(", ")}\n`);
}

for (const article of articles) {
  const block = articleSource.match(new RegExp(`slug: "${article.slug}"[\\s\\S]*?answer:\\s*"((?:[^"\\\\]|\\\\.)*)"`));
  full.push(`## Article: ${article.title}\n\nURL: ${SITE}/blog/${article.slug}\n${block ? `Direct answer: ${block[1].replace(/\\"/g, '"')}\n` : ""}`);
}

for (const doc of docs) {
  const block = docsSource.match(new RegExp(`d\\("${doc.slug}",\\s*"[^"]+",\\s*"[^"]+",\\s*"((?:[^"\\\\]|\\\\.)*)"`));
  full.push(`## ProBoy-MD documentation: ${doc.title}\n\nURL: ${SITE}${doc.slug === "documentation-home" ? "/proboy-md/docs" : `/proboy-md/docs/${doc.slug}`}\n${block ? `${block[1].replace(/\\"/g, '"')}\n` : ""}`);
}

/* ---------------------------------- write --------------------------------- */

fs.writeFileSync(path.join(root, "public/sitemap.xml"), sitemap);
fs.writeFileSync(path.join(root, "public/llms.txt"), llms);
fs.writeFileSync(path.join(root, "public/llms-full.txt"), full.join("\n"));

// ai.txt keeps its hand-written citation/preference policy above a managed, regenerated index block.
const AI_START = "# ── Auto-generated public index (regenerated by scripts/generate-discovery.mjs) ──";
const aiPath = path.join(root, "public/ai.txt");
const aiBase = fs.existsSync(aiPath)
  ? fs.readFileSync(aiPath, "utf8").split(AI_START)[0].trimEnd()
  : "# ai.txt — AI/search usage preferences for https://shahan.is-a.dev";
const aiIndex = `${AI_START}
# Generated ${DATE} from src/data. Do not edit below this line by hand.
Friends-Page: ${SITE}/friends
Friends (${friends.length}):
${friendAiLines}
Projects (${projects.length} public):
${projectAiLines}
# New project pages, sitemap entries, structured data and llms content are rebuilt from the same JSON during npm run build.
`;
fs.writeFileSync(aiPath, `${aiBase}\n\n${aiIndex}`);
/* ------------------------------ writing highlights ----------------------- */

// The home page shows three writing highlights. Loading them from a tiny generated file keeps
// the full article bodies (editorial.ts) out of the main JavaScript bundle.
try {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "proboy-writing-"));
  const outFile = path.join(tmpDir, "editorial.mjs");
  await esbuild({
    entryPoints: [path.join(root, "src/data/editorial.ts")],
    outfile: outFile,
    bundle: true,
    format: "esm",
    platform: "node",
    logLevel: "silent",
  });
  const { articles: loaded } = await import(pathToFileURL(outFile).href);
  fs.rmSync(tmpDir, { recursive: true, force: true });
  const preferred = ["react-seo-rendered-content", "proboy-technical-seo-performance-audit", "geo-llmo-ai-visibility-baseline"];
  const picks = preferred
    .map((slug) => loaded.find((article) => article.slug === slug))
    .filter(Boolean)
    .map((article) => ({
      slug: article.slug,
      title: article.title,
      category: article.category,
      summary: article.summary,
      publishedAt: article.publishedAt,
      tags: article.tags.slice(0, 3),
    }));
  const fallback = loaded.slice(0, 3).map((article) => ({
    slug: article.slug,
    title: article.title,
    category: article.category,
    summary: article.summary,
    publishedAt: article.publishedAt,
    tags: article.tags.slice(0, 3),
  }));
  const writing = picks.length ? picks : fallback;
  const target = path.join(root, "src/data/writing-picks.json");
  const next = JSON.stringify(writing, null, 2) + "\n";
  if (!fs.existsSync(target) || fs.readFileSync(target, "utf8") !== next) {
    fs.writeFileSync(target, next);
    console.log("Updated src/data/writing-picks.json for the home page.");
  }
} catch (error) {
  console.warn("Writing highlights were not regenerated:", error.message);
}

console.log(`Discovery generated: ${routes.size} sitemap URLs, ${projects.length} public projects, ${friends.length} friends, ${articles.length} articles, ${docs.length} docs, ${demos.length} demos. Also refreshed public/ai.txt.`);
