/**
 * /games/:id — legacy detail-URL handler + edge cache for the long-tail catalogue.
 *
 * Background (2026-12-15 traffic review): 48h of edge logs had 4,539 404s, of
 * which 3,196 were /games/g-<id> for 1,035 distinct ids. 922 of them are LIVE
 * catalogue entries in the long-tail (extra) tier that never had a static page
 * — only the 600 core entries do (scripts/seo.py). External crawlers keep
 * re-requesting those URLs because older site versions listed them. Sending
 * them to 404 wastes the only free acquisition channel we have and hides real
 * games from people who followed an old link.
 *
 * Behaviour:
 *  - existing static asset (600 core detail pages) or a _redirects rule:
 *    context.next() serves it untouched (edge copy cached for 5 min);
 *  - live catalogue entry without a static page: 301 -> /?g=<id>&c=<chunk>
 *    (the SPA deep link; app.js loads exactly that lazy chunk and opens the
 *    detail modal — see DataLoader.loadChunk), edge-cached 1h;
 *  - anything else (removed entries, junk ids): whatever Pages returned
 *    before (branded 404), so the retired-URL policy is unchanged.
 *
 * v1.7 FIX-02: routing every /games/* request through a Function made all
 * responses `cf-cache-status: DYNAMIC` (no edge HTML cache, every core detail
 * page hit the origin). We now keep a short-TTL edge copy in caches.default so
 * repeat crawler hits are served without re-running context.next(). Keys are
 * pathname-only; TTLs are short so a deploy or catalogue change cannot stick.
 * Fail-open: any Cache API error falls through to the normal path.
 *
 * data/game-index.tsv is emitted by scripts/build_dist.sh from the same
 * games.js / games-extra.js that ship to the browser, so the id set can never
 * drift from the catalogue.
 */
const ID_RE = /^g-(\d+)$/;

// Mirrors the four retired-entry rules in _redirects so behaviour does not
// depend on whether Pages evaluates _redirects before or after Functions.
const LEGACY_REDIRECTS = {
  '16709936': '/games/g-17141004',
  '52762199': '/games/g-48824336',
  '249653187': '/games/g-229870399',
  '278473260': '/category/casual',
};

const DETAIL_TTL = 300;   // seconds — core static detail pages
const REDIR_TTL = 3600;   // seconds — long-tail 301 → SPA deep link

let INDEX = null; // Map<id string, chunk number> (0 = core), cached per isolate

async function catalogIndex(context) {
  if (INDEX) return INDEX;
  const map = new Map();
  try {
    const url = new URL('/data/game-index.tsv', context.request.url);
    const res = await context.env.ASSETS.fetch(new Request(url.toString(), { method: 'GET' }));
    if (res.ok) {
      const txt = await res.text();
      for (const line of txt.split('\n')) {
        const sp = line.indexOf(' ');
        if (sp > 0) map.set(line.slice(0, sp), Number(line.slice(sp + 1)) || 0);
      }
    }
  } catch (e) { /* fail open: caller falls back to 404 */ }
  INDEX = map;
  return map;
}

function edgeCache() {
  try { return caches.default || null; } catch (e) { return null; }
}

function withEdgeTag(res, tag) {
  try {
    const h = new Headers(res.headers);
    h.set('X-PV-Edge', tag);
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
  } catch (e) { return res; }
}

export async function onRequest(context) {
  const m = ID_RE.exec(context.params.id || '');
  if (m && LEGACY_REDIRECTS[m[1]]) {
    return new Response(null, {
      status: 301,
      headers: { Location: LEGACY_REDIRECTS[m[1]], 'Cache-Control': 'public, max-age=86400' },
    });
  }
  if (!m) return context.next();

  const url = new URL(context.request.url);
  const cache = edgeCache();
  const key = new Request(url.origin + url.pathname, { method: 'GET' });
  if (cache) {
    try {
      const hit = await cache.match(key);
      if (hit) return withEdgeTag(hit, 'HIT');
    } catch (e) { /* fall through to origin */ }
  }

  const res = await context.next();

  if (res.status === 200) {
    // Core static detail page (one of the 600). Keep a short-lived edge copy
    // so the Function's routing does not cost the page its cacheability.
    try {
      const h = new Headers(res.headers);
      h.set('Cache-Control', 'public, max-age=' + DETAIL_TTL);
      h.set('X-PV-Edge', 'MISS');
      const out = new Response(res.body, { status: 200, headers: h });
      if (cache && context.waitUntil) context.waitUntil(cache.put(key, out.clone()).catch(() => {}));
      return out;
    } catch (e) { return res; }
  }

  if (res.status !== 404) return res;

  const index = await catalogIndex(context);
  const chunk = index.get(m[1]);
  if (chunk === undefined) return res;

  // Long-tail live entry: 301 to the SPA deep link. Short TTL: a catalogue
  // change must not leave an old redirect cached for long.
  const redirect = new Response(null, {
    status: 301,
    headers: {
      Location: '/?g=' + m[1] + '&c=' + chunk,
      'Cache-Control': 'public, max-age=' + REDIR_TTL,
      'X-PV-Edge': 'MISS',
    },
  });
  if (cache && context.waitUntil) context.waitUntil(cache.put(key, redirect.clone()).catch(() => {}));
  return redirect;
}
