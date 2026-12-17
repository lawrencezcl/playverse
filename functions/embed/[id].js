/**
 * /embed/g-<id> — the chrome-less player document third-party sites iframe.
 *
 * Why a Pages Function and not a static file: Cloudflare does not apply
 * `_headers` to Functions responses (documented in pages/configuration/headers).
 * That is exactly what we need — the site-wide rule keeps
 * `frame-ancestors 'self'` + `X-Frame-Options: SAMEORIGIN` so nothing on this
 * domain can be framed by a stranger, while this one route declares
 * `frame-ancestors *` so any blog, wiki or course page can embed the arcade.
 * Doing it the other way round (relax `/*` and protect the rest) would trade a
 * clickjacking hole for a growth loop.
 *
 * The document is the normal SPA shell: app.js sees the /embed/ path, hides the
 * site chrome and opens the player for that id. Nothing about the game data is
 * duplicated here, so an embed can never drift from the catalogue.
 *
 * Caching mirrors functions/games/[id].js: the Function itself makes every
 * response DYNAMIC, so the edge copy is kept by hand in caches.default with a
 * short TTL. Keys are pathname-only (query params must not fork the cache).
 *
 * noindex: the indexable page for a game is /games/g-<id>, which carries the
 * real title, description and OG card. Iframing the shell is a player, not a
 * page, so it stays out of the index.
 */
const ID_RE = /^g-(\d+)$/;
const TTL = 3600;

const CSP = [
  "default-src 'self'",
  "script-src 'self' https://www.googletagmanager.com https://www.google-analytics.com https://pagead2.googlesyndication.com https://adservice.google.com https://static.cloudflareinsights.com",
  "style-src 'self'",
  "font-src 'self' data:",
  "img-src 'self' data: https:",
  "frame-src https:",
  "connect-src 'self' https://www.google-analytics.com https://region1.google-analytics.com https://cloudflareinsights.com",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  // the whole point of this route
  'frame-ancestors *',
].join('; ');

function edgeCache() {
  try { return caches.default || null; } catch (e) { return null; }
}

export async function onRequest(context) {
  const id = context.params.id || '';
  if (!ID_RE.test(id)) return new Response(null, { status: 404 });

  const url = new URL(context.request.url);
  const cache = edgeCache();
  const key = new Request(url.origin + url.pathname, { method: 'GET' });
  if (cache) {
    try {
      const hit = await cache.match(key);
      if (hit) return hit;
    } catch (e) { /* fall through to the asset */ }
  }

  const shell = await context.env.ASSETS.fetch(new Request(url.origin + '/index.html', { method: 'GET' }));
  if (!shell.ok || !shell.body) {
    return new Response(null, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }

  const headers = new Headers();
  headers.set('Content-Type', 'text/html; charset=utf-8');
  headers.set('Content-Security-Policy', CSP);
  // deliberately no X-Frame-Options: CSP frame-ancestors is what modern browsers use
  headers.set('Cache-Control', 'public, max-age=' + TTL + ', stale-while-revalidate=86400');
  headers.set('X-Robots-Tag', 'noindex, nofollow');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('Permissions-Policy', 'geolocation=(), microphone=(), camera=(), payment=()');
  headers.set('X-PV-Edge', 'MISS');

  const out = new Response(shell.body, { status: 200, headers });
  if (cache && context.waitUntil) context.waitUntil(cache.put(key, out.clone()).catch(() => {}));
  return out;
}
