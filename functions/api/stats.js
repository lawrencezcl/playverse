/**
 * GET /api/stats?token=<STATS_TOKEN>&days=7 — read-only analytics summary.
 *
 * Protected by env.STATS_TOKEN (set on the Pages project). Without the env var
 * the endpoint refuses everything rather than leaking data.
 *
 * Metric definitions (must match the product spec):
 *   handoff_rate = (play_start + redirect_go) / game_click     <- "站内承接率"
 *   external_jump is NOT counted in handoff_rate (user left the site)
 *   play_rate    = play_start / game_click                     <- iframe 试玩率
 */
const MAX_DAYS = 90;

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': '*',
    },
  });
}

const dayShift = (offset) =>
  new Date(Date.now() + 8 * 3600e3 - offset * 86400e3).toISOString().slice(0, 10);

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ ok: false, error: 'db_not_bound' }, 503);
  if (!env.STATS_TOKEN) return json({ ok: false, error: 'stats_token_not_configured' }, 503);

  const url = new URL(request.url);
  const token = url.searchParams.get('token') || '';
  if (token !== env.STATS_TOKEN) return json({ ok: false, error: 'forbidden' }, 403);

  let days = parseInt(url.searchParams.get('days') || '7', 10);
  if (!Number.isFinite(days) || days < 1) days = 7;
  if (days > MAX_DAYS) days = MAX_DAYS;

  const today = dayShift(0);            // today (UTC+8)
  const from = dayShift(days - 1);      // inclusive lower bound => `days` days total
  const yest = dayShift(1);             // yesterday, for next-day retention

  const q = [
    // 0: per-day per-event counts
    env.DB.prepare(
      `SELECT day, e, COUNT(*) AS n FROM events
       WHERE day >= ?1 AND day <= ?2 GROUP BY day, e ORDER BY day ASC`
    ).bind(from, today),
    // 1: per-day distinct users
    env.DB.prepare(
      `SELECT day, COUNT(DISTINCT uid) AS dau FROM events
       WHERE day >= ?1 AND day <= ?2 AND uid IS NOT NULL GROUP BY day ORDER BY day ASC`
    ).bind(from, today),
    // 2: top clicked games
    env.DB.prepare(
      `SELECT game_id, COUNT(*) AS clicks FROM events
       WHERE e = 'game_click' AND day >= ?1 AND day <= ?2 AND game_id IS NOT NULL
       GROUP BY game_id ORDER BY clicks DESC LIMIT 20`
    ).bind(from, today),
    // 3: top played games
    env.DB.prepare(
      `SELECT game_id, COUNT(*) AS plays FROM events
       WHERE e = 'play_start' AND day >= ?1 AND day <= ?2 AND game_id IS NOT NULL
       GROUP BY game_id ORDER BY plays DESC LIMIT 20`
    ).bind(from, today),
    // 4: D0 users (yesterday) and how many returned today -> next-day retention
    env.DB.prepare(
      `SELECT
         (SELECT COUNT(DISTINCT uid) FROM events WHERE day = ?1 AND uid IS NOT NULL) AS d0,
         (SELECT COUNT(*) FROM (
            SELECT DISTINCT uid FROM events WHERE day = ?1 AND uid IS NOT NULL
            INTERSECT
            SELECT DISTINCT uid FROM events WHERE day = ?2 AND uid IS NOT NULL
         )) AS ret`
    ).bind(yest, today),
    // 5: search keywords
    env.DB.prepare(
      `SELECT keyword, COUNT(*) AS n FROM events
       WHERE e = 'search' AND day >= ?1 AND day <= ?2 AND keyword IS NOT NULL AND keyword <> ''
       GROUP BY keyword ORDER BY n DESC LIMIT 20`
    ).bind(from, today),
    // 6: total rows in range (sanity / cost check)
    env.DB.prepare(`SELECT COUNT(*) AS total FROM events WHERE day >= ?1 AND day <= ?2`).bind(from, today),
  ];

  let res;
  try {
    res = await env.DB.batch(q);
  } catch (err) {
    return json({ ok: false, error: 'query_failed', detail: String(err).slice(0, 200) }, 500);
  }

  const rowsOf = (i) => ((res[i] && res[i].results) || []);

  const byDay = {};
  for (const r of rowsOf(0)) {
    byDay[r.day] = byDay[r.day] || {};
    byDay[r.day][r.e] = r.n;
  }
  const dauOf = {};
  for (const r of rowsOf(1)) dauOf[r.day] = r.dau;

  const daily = Object.keys(byDay).sort().map((day) => {
    const m = byDay[day];
    const click = m.game_click || 0;
    const handoff = (m.play_start || 0) + (m.redirect_go || 0);
    return {
      day,
      dau: dauOf[day] || 0,
      page_view: m.page_view || 0,
      game_expose: m.game_expose || 0,
      game_click: click,
      play_start: m.play_start || 0,
      redirect_go: m.redirect_go || 0,
      external_jump: m.external_jump || 0,
      play_rate: click ? +(m.play_start || 0) / click : 0,
      handoff_rate: click ? handoff / click : 0,
    };
  });

  const sum = (k) => daily.reduce((a, d) => a + (d[k] || 0), 0);
  const totalClick = sum('game_click');
  const totalHandoff = sum('play_start') + sum('redirect_go');

  const ret = rowsOf(4)[0] || { d0: 0, ret: 0 };

  return json({
    ok: true,
    range: { from, to: today, days },
    totals: {
      rows: (rowsOf(6)[0] || {}).total || 0,
      page_view: sum('page_view'),
      game_click: totalClick,
      play_start: sum('play_start'),
      redirect_go: sum('redirect_go'),
      external_jump: sum('external_jump'),
      handoff_rate: totalClick ? totalHandoff / totalClick : 0,
      play_rate: totalClick ? sum('play_start') / totalClick : 0,
      days_with_traffic: daily.length,
    },
    retention: {
      basis: `${yest} -> ${today}`,
      d0_users: ret.d0 || 0,
      returned: ret.ret || 0,
      next_day_rate: ret.d0 ? (ret.ret || 0) / ret.d0 : 0,
    },
    daily,
    top_games_click: rowsOf(2),
    top_games_play: rowsOf(3),
    top_keywords: rowsOf(5),
  });
}

export async function onRequestPost() {
  return json({ ok: false, error: 'method_not_allowed' }, 405);
}
