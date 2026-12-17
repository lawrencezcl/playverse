/**
 * POST /api/collect — PLAYVERSE event collector (Cloudflare Pages Function).
 *
 * Contract with assets/app.js Tracker:
 *   body = { events: [ { e, ts, uid, sid, ...bizFields } ], ctx?: { path } }
 *   Content-Type may be text/plain (navigator.sendBeacon sends strings as
 *   text/plain), so we always parse the raw body ourselves instead of
 *   relying on request.json().
 *
 * Design rules:
 *  - server clock wins: `ts` is client time (kept for ordering), `created_at`
 *    and `day` come from the server so a tampered client cannot backfill days.
 *  - `day` is Asia/Shanghai (UTC+8) — the operator reads these reports from CN.
 *  - unknown event names are dropped, not stored: the whitelist below must stay
 *    in sync with `var EVENTS = {...}` in assets/app.js.
 *  - D1 caps bound parameters at 100/query -> 17 columns * 5 rows = 85.
 */
const ALLOWED = new Set([
  'page_view', 'game_expose', 'game_click', 'search', 'filter_change',
  'game_detail_view', 'shot_view', 'play_start', 'play_end', 'redirect_go', 'external_jump',
  'favorite_add', 'favorite_remove', 'recent_play', 'ad_expose', 'ad_click',
  'outbound_click', 'game_report_dead', 'error',
  // v1.8: the growth loop is the thing being measured — a share is the only referral
  // source a portal with no traffic can generate by itself.
  'share_click', 'embed_copy', 'lang_switch',
]);

const MAX_BODY = 64 * 1024;      // 64 KB per beacon
const MAX_EVENTS = 50;          // per request
const ROWS_PER_STMT = 5;        // 17 cols * 5 = 85 bound params (D1 limit 100)

// columns promoted to real columns; everything else lands in `extra`
const COLS = ['e', 'ts', 'day', 'uid', 'sid', 'game_id', 'keyword', 'duration_sec',
  'mode', 'embed', 'end_reason', 'path', 'ref', 'country', 'ua', 'extra', 'created_at'];
const PROMOTED = new Set(['e', 'ts', 'uid', 'sid', 'game_id', 'keyword',
  'duration_sec', 'mode', 'embed', 'end_reason']);

const s = (v, max) => {
  if (v === null || v === undefined || v === '') return null;
  const t = String(v);
  return t.length > max ? t.slice(0, max) : t;
};
const n = (v) => {
  const x = Number(v);
  return Number.isFinite(x) ? x : null;
};

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

export async function onRequestPost(context) {
  const { request, env } = context;

  if (!env.DB) return json({ ok: false, error: 'db_not_bound' }, 503);

  // Same-origin guard: beacons are same-origin so browsers usually omit Origin,
  // but a cross-site script would send one — reject those.
  const origin = request.headers.get('origin');
  if (origin) {
    try {
      if (new URL(origin).host !== new URL(request.url).host) {
        return json({ ok: false, error: 'cross_origin' }, 403);
      }
    } catch {
      return json({ ok: false, error: 'bad_origin' }, 403);
    }
  }

  const declared = Number(request.headers.get('content-length') || 0);
  if (declared > MAX_BODY) return json({ ok: false, error: 'too_large' }, 413);

  let raw;
  try {
    raw = await request.text();
  } catch {
    return json({ ok: false, error: 'read_failed' }, 400);
  }
  if (raw.length > MAX_BODY) return json({ ok: false, error: 'too_large' }, 413);

  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ ok: false, error: 'bad_json' }, 400);
  }

  const list = Array.isArray(body && body.events) ? body.events.slice(0, MAX_EVENTS) : [];
  if (!list.length) return new Response(null, { status: 204 });

  const now = Date.now();
  const day = new Date(now + 8 * 3600e3).toISOString().slice(0, 10);
  const country = (request.cf && request.cf.country) || null;
  const ua = s(request.headers.get('user-agent'), 200);
  const ref = s(request.headers.get('referer'), 300);
  const ctxPath = s(body.ctx && body.ctx.path, 200);

  const rows = [];
  for (const ev of list) {
    if (!ev || typeof ev !== 'object') continue;
    const name = String(ev.e || '');
    if (!ALLOWED.has(name)) continue;

    // Cap each value instead of the serialized blob: slicing JSON.stringify()
    // output at 500 chars produced unparseable `extra`, and the acquisition
    // tags now riding in there (utm_*, first_source) have to survive intact.
    const extra = {};
    for (const k of Object.keys(ev)) {
      if (!PROMOTED.has(k)) extra[k] = typeof ev[k] === 'string' ? s(ev[k], 120) : ev[k];
    }

    rows.push([
      name,
      Math.round(n(ev.ts) || now),
      day,
      s(ev.uid, 64),
      s(ev.sid, 64),
      Number.isFinite(Number(ev.game_id)) ? Math.trunc(Number(ev.game_id)) : null,
      s(ev.keyword, 120),
      n(ev.duration_sec),
      s(ev.mode, 24),
      s(ev.embed, 24),
      s(ev.end_reason, 32),
      ctxPath,
      ref,
      country,
      ua,
      Object.keys(extra).length ? JSON.stringify(extra) : null,
      now,
    ]);
  }

  if (!rows.length) return new Response(null, { status: 204 });

  const stmts = [];
  for (let i = 0; i < rows.length; i += ROWS_PER_STMT) {
    const chunk = rows.slice(i, i + ROWS_PER_STMT);
    const placeholders = chunk.map(() => `(${COLS.map(() => '?').join(',')})`).join(',');
    const sql = `INSERT INTO events (${COLS.join(',')}) VALUES ${placeholders}`;
    stmts.push(env.DB.prepare(sql).bind(...chunk.flat()));
  }

  try {
    await env.DB.batch(stmts);
  } catch (err) {
    return json({ ok: false, error: 'db_write_failed', detail: String(err).slice(0, 200) }, 500);
  }

  return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
}

// Everything except POST is a client error — keeps probing cheap.
export async function onRequestGet() {
  return json({ ok: false, error: 'method_not_allowed' }, 405);
}
