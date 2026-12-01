// Cloudflare Worker entrypoint (paired with Static Assets in wrangler.jsonc).
// Static files (/bot/ids.json, HTML routes, images, fonts, JS/CSS) are served
// directly from Cloudflare's edge CDN; only /api/* invokes this Worker.
import { createHandler } from "../server/handler.mjs";

const handlers = new WeakMap();

function getHandler(env) {
  if (env && typeof env === "object") {
    let cached = handlers.get(env);
    if (!cached) {
      cached = createHandler({ env });
      handlers.set(env, cached);
    }
    return cached;
  }
  return createHandler({ env: env || {} });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
      const handle = getHandler(env);
      const country = request.cf && typeof request.cf.country === "string" ? request.cf.country : "";
      return handle(request, { country });
    }
    if (env && env.ASSETS && typeof env.ASSETS.fetch === "function") {
      return env.ASSETS.fetch(request);
    }
    return new Response("Not Found", { status: 404 });
  },
};
