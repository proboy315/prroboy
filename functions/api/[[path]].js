// Cloudflare Pages Function — catch-all for /api/*.
// Designed so Classic Cloudflare Pages deployments work out-of-the-box:
//   1. Public endpoints (/api/health, /api/site-config, /api/collect no-op when analytics disabled)
//      work with pure Web Standards even if `nodejs_compat` was not toggled in the Pages dashboard.
//   2. When `nodejs_compat` IS enabled in Cloudflare Pages, full admin & analytics routes
//      delegate to `server/handler.mjs`.
import { DEFAULT_CONFIG, publicConfig, sanitizeConfig } from "../../shared/siteConfig.mjs";
import { createStore } from "../../server/store.mjs";

const BASE_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow",
};

const jsonRes = (data, status = 200) =>
  new Response(status === 204 ? null : JSON.stringify(data), { status, headers: BASE_HEADERS });

let cachedNodeFactory = undefined;
const handlers = new WeakMap();

async function tryFullHandler(request, env, country) {
  if (cachedNodeFactory === null) return null;
  if (cachedNodeFactory === undefined) {
    try {
      const mod = await import("../../server/handler.mjs");
      cachedNodeFactory = mod.createHandler;
    } catch {
      cachedNodeFactory = null;
      return null;
    }
  }
  let handle = env && typeof env === "object" ? handlers.get(env) : null;
  if (!handle) {
    handle = cachedNodeFactory({ env: env || {} });
    if (env && typeof env === "object") handlers.set(env, handle);
  }
  return handle(request, { country });
}

export async function onRequest(context) {
  const { request, env } = context;
  const country = request.cf && typeof request.cf.country === "string" ? request.cf.country : "";

  const full = await tryFullHandler(request, env, country);
  if (full) return full;

  // Web-standard fallback when `nodejs_compat` is not enabled in Classic Pages settings
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api/, "") || "/";
  const method = request.method.toUpperCase();

  if (path === "/health" && method === "GET") {
    return jsonRes({ ok: true, runtime: "cloudflare-pages" });
  }
  if (path === "/site-config" && method === "GET") {
    try {
      const store = createStore(env || {});
      const raw = store ? await store.get("cfg:published") : null;
      const parsed = raw ? JSON.parse(raw) : null;
      return jsonRes(publicConfig(sanitizeConfig(parsed?.config ?? DEFAULT_CONFIG)));
    } catch {
      return jsonRes(publicConfig(sanitizeConfig(DEFAULT_CONFIG)));
    }
  }
  if (path === "/collect" && method === "POST") {
    return jsonRes(null, 204);
  }
  return jsonRes(
    {
      ok: false,
      error: "Enable the nodejs_compat compatibility flag in Cloudflare Pages settings (or deploy via wrangler.jsonc) for admin endpoints.",
    },
    501
  );
}
