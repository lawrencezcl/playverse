/* PLAYVERSE service worker — installable shell + offline catalogue.
 *
 * What this can and cannot do (stated honestly, and the UI says the same):
 *  - CAN: open from the home screen with no network (the shell, the 12k-entry
 *    catalogue and every cover you already looked at are cached).
 *  - CANNOT: run the games themselves offline. Each game is a third-party
 *    origin (author's site) served inside an iframe; we cannot legally or
 *    technically pre-cache someone else's whole game, and a cross-origin
 *    iframe cannot even be opened without a network round trip.
 *
 * Strategy, kept deliberately simple so it is auditable:
 *  - navigations  : network-first, fall back to the cached shell (so content
 *                   is always fresh when online, usable when not)
 *  - /assets, /data : stale-while-revalidate (cover images + catalogue chunks)
 *  - /api/*       : never touched (analytics must not be replayed from cache)
 *  - cross-origin : never touched (games, fonts, CDN)
 *
 * `V` is rewritten by scripts/build_dist.sh with the build hash, so a deploy
 * creates a new cache and drops the old one. Do not cache the SW itself.
 */
const V = 'dev';
const SHELL_CACHE = 'pv-shell-' + V;
const ASSET_CACHE = 'pv-asset-' + V;
const SHELL = ['/', '/index.html', '/404.html', '/assets/pwa/icon-192.png'];
const ASSET_MAX = 500;   // covers + chunks; roughly 25 MB worst case

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(SHELL_CACHE)
      .then((c) => c.addAll(SHELL).catch(() => undefined))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== SHELL_CACHE && k !== ASSET_CACHE)
      .map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

async function trim(cache) {
  const keys = await cache.keys();
  if (keys.length <= ASSET_MAX) return;
  // oldest-first is not tracked per entry; dropping the head is good enough and
  // bounded, which is all that matters for a 500-entry image cache.
  for (const req of keys.slice(0, keys.length - ASSET_MAX)) await cache.delete(req);
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;          // games / fonts
  if (url.pathname.startsWith('/api/')) return;             // analytics
  // /embed/g-<id> is served by a Pages Function whose response headers carry the
  // permissive frame-ancestors CSP. Letting the shell cache answer it would hand a
  // framed player the homepage's frame-ancestors 'self' copy (or vice versa).
  if (url.pathname.startsWith('/embed/')) return;

  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      try {
        const fresh = await fetch(req);
        const c = await caches.open(SHELL_CACHE);
        c.put('/index.html', fresh.clone());
        return fresh;
      } catch (err) {
        const cached = await caches.match('/index.html') || await caches.match('/');
        return cached || new Response('<!doctype html><meta charset="utf-8"><title>Offline · 离线</title>' +
          '<body style="background:#0b0e17;color:#eef1fb;font:16px system-ui;padding:40px">' +
          '<h1>You are offline · 现在没有网络</h1>' +
          '<p>The PLAYVERSE catalogue works offline, but each game runs on the author server and needs a connection.</p>' +
          '<p>PLAYVERSE 的目录可以离线看，但游戏本体在作者服务器上，需要联网。</p>',
          { headers: { 'Content-Type': 'text/html; charset=utf-8' }, status: 200 });
      }
    })());
    return;
  }

  const cacheable = url.pathname.startsWith('/assets/') || url.pathname.startsWith('/data/');
  if (!cacheable) return;

  e.respondWith((async () => {
    const c = await caches.open(ASSET_CACHE);
    const hit = await c.match(req);
    const net = fetch(req).then((res) => {
      if (res && res.ok) { c.put(req, res.clone()); trim(c); }
      return res;
    }).catch(() => null);
    // stale-while-revalidate: answer from cache immediately, refresh behind it
    return hit || (await net) || new Response('', { status: 504 });
  })());
});
