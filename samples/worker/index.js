// One canonical host and URL shape: https://npcwire.com/path (no www, no http, no trailing slash, no .html).
// All variants get a permanent 301 so Google merges their signals (the asset server alone answers 307).
import goneList from "./gone.json";

// Pages removed for good (old noindexed stories, tag lists): 410 Gone so search engines drop them fast.
const GONE = new Set(goneList);
// Removed pages whose topic has a better page now: 301 to it, so old links still lead somewhere useful.
const MOVED = {
  "/news/old-puzzle-guide": "/tools/puzzle-solver",
  "/news": "/guides", "/es/news": "/es/guides", "/de/news": "/de/guides",   // people shorten article addresses
};
const TAG_PAGE = /^\/(?:(?:es|de|pt-br|tr)\/)?tags(?:\/|$)/;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    // Preview versions (*.workers.dev) are served as-is, never indexed.
    if (url.hostname.endsWith(".workers.dev")) {
      const res = await env.ASSETS.fetch(request);
      const out = new Response(res.body, res);
      out.headers.set("X-Robots-Tag", "noindex, nofollow");
      return out;
    }
    let move = url.protocol === "http:" || url.hostname !== "npcwire.com";
    if (url.pathname.length > 1 && url.pathname.endsWith("/")) { url.pathname = url.pathname.replace(/\/+$/, "") || "/"; move = true; }
    if (url.pathname.endsWith("/index.html")) { url.pathname = url.pathname.slice(0, -"/index.html".length) || "/"; move = true; }
    else if (url.pathname.endsWith(".html")) { url.pathname = url.pathname.slice(0, -".html".length); move = true; }
    // Removed pages answer 410 on every host (http, www, https) without a redirect hop first.
    if (GONE.has(url.pathname) || TAG_PAGE.test(url.pathname)) {
      const page = await env.ASSETS.fetch(new Request("https://npcwire.com/404", request));
      return new Response(page.body, { status: 410, headers: { "Content-Type": "text/html; charset=utf-8", "X-Robots-Tag": "noindex" } });
    }
    if (MOVED[url.pathname]) { url.pathname = MOVED[url.pathname]; move = true; }
    if (move) {
      url.protocol = "https:"; url.hostname = "npcwire.com"; url.port = "";
      return Response.redirect(url.toString(), 301);
    }
    return env.ASSETS.fetch(request);
  },
};
