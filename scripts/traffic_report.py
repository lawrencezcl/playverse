#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Twice-daily traffic + behaviour report for threejsgame.com.

Pulls two independent sources and writes one Markdown report:

  1. Cloudflare zone analytics (GraphQL) -- requests, page views, uniques,
     bytes, threats, cache hit rate, top paths, top countries, status codes.
     This is edge traffic: it counts everyone, including bots, and it is the
     only place that sees people who never ran our JS.
  2. D1 `events` table -- what visitors actually did (search, filter, open a
     game, hand off, look at a big screenshot). Sampled from the browser, so
     it is the honest denominator for engagement but blind to bounces.

Why both: traffic without behaviour says "more people arrived"; behaviour
without traffic says "the ones who stayed did X". The interesting number is
the ratio, and the ratio only moves for a reason.

Usage:
    python3 scripts/traffic_report.py            # write a report, print summary
    python3 scripts/traffic_report.py --quiet    # write only

Credentials come from the environment or from the constants below (this is a
single-operator project, so the key is already in the repo's deploy tooling).
"""

import concurrent.futures as cf
import datetime as dt
import json
import os
import sys
import urllib.error
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def _load_env():
    """Credentials from the environment, else from the gitignored .cf.env.

    Hardcoding them here is not an option: GitHub push protection (GH013)
    rejects any push whose commits contain a cfk_* key, and a report script is
    not worth weakening that. .cf.env is 0600 and lives outside version
    control; the automation runs on this machine, so it always finds it.
    """
    path = os.path.join(ROOT, ".cf.env")
    if not os.path.exists(path):
        return
    for line in open(path, encoding="utf-8"):
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        os.environ.setdefault(k.strip(), v.strip())


_load_env()
EMAIL = os.environ.get("CLOUDFLARE_EMAIL", "")
KEY = os.environ.get("CLOUDFLARE_API_KEY", "")
ACCOUNT = os.environ.get("CLOUDFLARE_ACCOUNT_ID", "")
ZONE_NAME = "threejsgame.com"
D1_UUID = os.environ.get("D1_UUID", "")

if not (EMAIL and KEY and ACCOUNT and D1_UUID):
    raise SystemExit("missing Cloudflare credentials: set CLOUDFLARE_EMAIL / "
                     "CLOUDFLARE_API_KEY / CLOUDFLARE_ACCOUNT_ID / D1_UUID, "
                     "or create .cf.env next to the repo root")


OUT_DIR = os.path.join(ROOT, "reports")
STATE = os.path.join(OUT_DIR, "traffic_history.json")

HEADERS = {"X-Auth-Email": EMAIL, "X-Auth-Key": KEY, "Content-Type": "application/json"}


# ---------------------------------------------------------------------------
# Automated-session filter (口径)
#
# D1 `events` records whatever browser ran our JS, and that includes our own
# E2E runs, screenshot/probe scripts and crawlers. They are indistinguishable
# from humans in every column except these three tells, so the funnel has to
# subtract them or "visitors" describes the operator's tooling.
#
# Measured 2026-12-14 before this filter existed: 5,616 rows / 17 uid, of which
# ONE scripted session carried 3,544 game_expose events (63% of the table) and
# two sessions carried 77% of all rows. The funnel read "17 visitors -> 2 plays"
# and was simply not a human number.
#
# Three independent tells, any one is enough:
#   1. `extra.bot`  -- tagged client-side in assets/app.js when
#      navigator.webdriver is true / headless UA / ?src=e2e. Authoritative for
#      our own runs; it is the only tell a Playwright browser cannot fake,
#      because modern headless Chrome ships a normal Chrome UA.
#   2. UA string    -- catches rows written before the tag shipped (old cached
#      app.js lives up to 4h behind a deploy) and classic headless agents.
#   3. Session shape-- a session that reported >= SCROLL_BOT exposes scrolled
#      through more cards than a person plausibly can. Only the extreme case is
#      dropped; a human who scrolls 200 cards is still counted as human.
#   4. Burst replay -- a session with zero clicks/details/plays and one of:
#      (a) >= BURST_MIN_EXPOSES exposures within <=5s or at >=10/s;
#      (b) >= BURST_SLOW_EXPOSES exposures within <=20s (covers 81 exposes/15.9s
#          seen 2026-12-14, 60/4.5s and 23/4.0s seen 2026-12-16);
#      (c) >= BURST_MID_EXPOSES exposures within <=25s (口径 v4 2026-12-16:
#          catches the 30/21.2s Chrome/158 US replay kept by the old rules);
#      Measured 2026-12-15: 10 untagged external replay sessions pushed 109-116
#      exposures in 0.4-3.9s from paired iPhone/Windows/Mac UAs. On 2026-12-16
#      six more sessions (117x3, 110x2, 60, 23) appeared: the first four were
#      caught by the old >=80 rule, the 60/4.5s and 23/4.0s ones slipped through
#      and inflated the "human" funnel (84 of 85 events). Thresholds lowered to
#      >=20 (fast) / >=60 (slow) with the same zero-interaction guard; any
#      click/detail/play/filter protects the session, and the only real browsing
#      baseline (68 exposes over 160s with 11 interactions) is untouched.
#
# Deliberately conservative: a false "human" makes one period noisy, a false
# "bot" silently deletes a real visitor, and only one of those is recoverable.
SCROLL_BOT = 800
BURST_MIN_EXPOSES = 20
BURST_SPAN_MS = 5000
BURST_RATE = 10
BURST_SLOW_EXPOSES = 60
BURST_SLOW_SPAN_MS = 20000
# Mid-rate batch replay (口径 v4, 2026-12-16): the two remaining zero-interaction
# sessions below both thresholds -- 30 exposes / 21.2s (12-13, Chrome/158 US) and
# 81 exposes / 15.9s (12-14) -- were held back by the conservative rule. Now
# caught by >=30 exposes, zero interaction, span <=25s (~1.2/s). The only real
# CN session that scrolls fast (244 exposes / 56.9s) carries a filter_change and
# is protected by the same NON_INTERACTION guard as every other burst clause.
BURST_MID_EXPOSES = 30
BURST_MID_SPAN_MS = 25000
# Any event other than passive page_view / game_expose / ad_expose counts as
# an interaction and protects the session from the burst rule (a real visitor
# who fast-scrolls and then clicks/filters must never be dropped).
NON_INTERACTION = "'page_view','game_expose','ad_expose'"
# %-formatting is unusable here: the LIKE patterns below are full of literal %.
BOT_SQL = (
    "(json_extract(extra,'$.bot') IS NOT NULL"
    " OR IFNULL(ua,'') LIKE '%HeadlessChrome%'"
    " OR IFNULL(ua,'') LIKE '%Playwright%'"
    " OR IFNULL(ua,'') LIKE '%Puppeteer%'"
    " OR IFNULL(ua,'') LIKE '%Lighthouse%'"
    " OR sid IN (SELECT sid FROM events GROUP BY sid"
    "            HAVING SUM(CASE WHEN e='game_expose' THEN 1 ELSE 0 END) >= __N__)"
    " OR sid IN (SELECT sid FROM events GROUP BY sid"
    "            HAVING SUM(CASE WHEN e='game_expose' THEN 1 ELSE 0 END) >= __BME__"
    "            AND SUM(CASE WHEN e NOT IN (__NI__) THEN 1 ELSE 0 END) = 0"
    "            AND ((MAX(created_at)-MIN(created_at)) <= __SP__"
    "                 OR SUM(CASE WHEN e='game_expose' THEN 1 ELSE 0 END) * 1000"
    "                    >= __RT__ * (MAX(created_at)-MIN(created_at)))))"
    " OR sid IN (SELECT sid FROM events GROUP BY sid"
    "            HAVING SUM(CASE WHEN e='game_expose' THEN 1 ELSE 0 END) >= __BSE__"
    "            AND SUM(CASE WHEN e NOT IN (__NI__) THEN 1 ELSE 0 END) = 0"
    "            AND (MAX(created_at)-MIN(created_at)) <= __BSSP__)"
    " OR sid IN (SELECT sid FROM events GROUP BY sid"
    "            HAVING SUM(CASE WHEN e='game_expose' THEN 1 ELSE 0 END) >= __BME2__"
    "            AND SUM(CASE WHEN e NOT IN (__NI__) THEN 1 ELSE 0 END) = 0"
    "            AND (MAX(created_at)-MIN(created_at)) <= __BMSP__)"
).replace("__N__", str(SCROLL_BOT)).replace("__BME__", str(BURST_MIN_EXPOSES)) \
 .replace("__NI__", NON_INTERACTION).replace("__SP__", str(BURST_SPAN_MS)) \
 .replace("__RT__", str(BURST_RATE)).replace("__BSE__", str(BURST_SLOW_EXPOSES)) \
 .replace("__BSSP__", str(BURST_SLOW_SPAN_MS)).replace("__BME2__", str(BURST_MID_EXPOSES)) \
 .replace("__BMSP__", str(BURST_MID_SPAN_MS))
# Wrap the whole predicate: the burst clauses are joined with top-level OR, and
# callers embed this string as `1=1 AND NOT <BOT_SQL>` / `... AND <BOT_SQL>`.
# Without the outer parens NOT binds to the first clause only and the added
# slow-burst clause leaks back into the "human" count.
BOT_SQL = "(" + BOT_SQL + ")"
HUMAN = " AND NOT " + BOT_SQL


def _req(url, body=None, method=None):
    req = urllib.request.Request(
        url, method=method or ("POST" if body is not None else "GET"),
        data=json.dumps(body).encode() if body is not None else None,
        headers=HEADERS)
    with urllib.request.urlopen(req, timeout=45) as r:
        return json.loads(r.read().decode())


def zone_id():
    for z in _req("https://api.cloudflare.com/client/v4/zones?name=" + ZONE_NAME)["result"]:
        if z["name"] == ZONE_NAME:
            return z["id"]
    raise SystemExit("zone not found: " + ZONE_NAME)


def gql(query):
    r = _req("https://api.cloudflare.com/client/v4/graphql", {"query": query})
    if r.get("errors"):
        raise RuntimeError("graphql: " + json.dumps(r["errors"])[:300])
    return r["data"]["viewer"]["zones"][0]


def list_zones():
    """Every zone under the account (not just the site being reviewed)."""
    zones, page = [], 1
    while True:
        r = _req("https://api.cloudflare.com/client/v4/zones?per_page=50&page=%d" % page)
        if not r.get("success"):
            break
        zones.extend(r.get("result") or [])
        info = r.get("result_info") or {}
        if page >= int(info.get("total_pages") or 1):
            break
        page += 1
    return zones


def _zone_daily_rows(zid, since):
    q = ('{ viewer { zones(filter:{zoneTag:"%s"}) {'
         ' httpRequests1dGroups(limit:10, orderBy:[date_ASC], filter:{date_geq:"%s"}) {'
         '  dimensions{date} sum{requests pageViews bytes threats cachedRequests}'
         '  uniq{uniques} } } } }' % (zid, since))
    try:
        return gql(q)["httpRequests1dGroups"]
    except Exception:
        return []


def zones_overview(days=7):
    """Account-wide daily traffic for every zone (today-to-date / yesterday / 7d).

    Only the main report drills into paths, statuses and D1 behaviour for
    threejsgame.com; this overview answers "what else is under this Cloudflare
    account and how much traffic does it get" so a sudden wave on a sibling
    domain is not invisible. Pending zones and zones with no rows render as —.
    """
    now = dt.datetime.now(dt.timezone.utc)
    today = now.strftime("%Y-%m-%d")
    yday = (now - dt.timedelta(days=1)).strftime("%Y-%m-%d")
    since = (now - dt.timedelta(days=days)).date().isoformat()
    zones = list_zones()
    fetched = {}
    if zones:
        with cf.ThreadPoolExecutor(max_workers=8) as pool:
            for zid, rows in pool.map(lambda z: (z["id"], _zone_daily_rows(z["id"], since)), zones):
                fetched[zid] = rows

    def pack(r):
        if not r:
            return None
        s, u = r.get("sum", {}), r.get("uniq", {})
        return {"requests": s.get("requests", 0), "pageviews": s.get("pageViews", 0),
                "uniques": u.get("uniques", 0), "cached": s.get("cachedRequests", 0)}

    items = []
    for z in zones:
        rows = fetched.get(z["id"], [])
        bydate = {r["dimensions"]["date"]: r for r in rows}
        tr, yr = pack(bydate.get(today)), pack(bydate.get(yday))
        items.append({
            "name": z.get("name") or z.get("id"),
            "status": z.get("status") or "?",
            "today": tr,
            "yday": yr,
            "req7": sum(r.get("sum", {}).get("requests", 0) for r in rows),
            "has_data": bool(rows),
        })
    items.sort(key=lambda it: (-(it["today"]["requests"] if it["today"] else 0),
                               -it["req7"], it["name"]))
    return {"today": today, "yday": yday, "items": items}


def _render_zones(A, zo):
    items = zo["items"]
    A("## 一、Cloudflare 账号下全部域名访问总览")
    A("")
    A("今日为 **%s（UTC，今日至今不完整日）**；昨日为 %s 整日；近 7 日含今日。"
      "下表按今日请求降序，覆盖账号下全部 %d 个 Zone。" % (zo["today"], zo["yday"], len(items)))
    A("")
    A("| 域名 | 状态 | 今日请求 | 今日浏览 | 今日独立访客 | 今日缓存命中 | 昨日请求 | 近7日请求 |")
    A("|---|---|---|---|---|---|---|---|")
    sum_today_req = sum_pv = sum_uniq = sum_cached = sum_yday = sum_7 = 0
    for it in items:
        t, y = it["today"], it["yday"]
        name = "**%s**（本站）" % it["name"] if it["name"] == "threejsgame.com" else it["name"]
        if t is None:
            A("| %s | %s | — | — | — | — | %s | %s |" % (
                name, it["status"], f"{y['requests']:,}" if y else "—",
                f"{it['req7']:,}" if it["has_data"] else "—"))
            continue
        sum_today_req += t["requests"]; sum_pv += t["pageviews"]
        sum_uniq += t["uniques"]; sum_cached += t["cached"]
        if y:
            sum_yday += y["requests"]
        sum_7 += it["req7"]
        A("| %s | %s | %s | %s | %s | %s | %s | %s |" % (
            name, it["status"], f"{t['requests']:,}", f"{t['pageviews']:,}",
            f"{t['uniques']:,}", pct(t["cached"], t["requests"]),
            f"{y['requests']:,}" if y else "—", f"{it['req7']:,}"))
    A("| **合计（有数据域名）** | — | **%s** | **%s** | **%s** | **%s** | **%s** | **%s** |" % (
        f"{sum_today_req:,}", f"{sum_pv:,}", f"{sum_uniq:,}",
        pct(sum_cached, sum_today_req), f"{sum_yday:,}", f"{sum_7:,}"))
    A("")
    A("_注：合计为各 Zone 独立访客直接相加（未跨域去重）；pending 或从未产生流量的 Zone 显示 —。_")
    A("")
    ranked = [it for it in items if it["today"] and it["today"]["requests"] > 0]
    if ranked:
        top = ranked[0]
        share = 100.0 * top["today"]["requests"] / sum_today_req if sum_today_req else 0
        site = next((it for it in items if it["name"] == "threejsgame.com"), None)
        site_txt = ""
        if site and site["today"]:
            rank = next(i + 1 for i, it in enumerate(ranked) if it["name"] == "threejsgame.com")
            site_txt = " 本站 threejsgame.com 今日 %s 次请求，排第 %d / %d。" % (
                f"{site['today']['requests']:,}", rank, len(ranked))
        A("- 今日请求最高：**%s**（%s 次，占全账号 %s）。%s" % (
            top["name"], f"{top['today']['requests']:,}", pct(top["today"]["requests"], sum_today_req), site_txt))
    pending = [it["name"] for it in items if it["status"] != "active"]
    if pending:
        A("- 非 active 的 Zone：%s（无业务流量）。" % "、".join(pending))
    A("- 下文第二至四节的路径/状态码/爬虫拆解与 D1 行为明细仅展开 threejsgame.com，其余域名只看本节总览。")
    A("")


def cf_daily(zid, days=7):
    since = (dt.datetime.now(dt.timezone.utc) - dt.timedelta(days=days)).date().isoformat()
    z = gql('{ viewer { zones(filter:{zoneTag:"%s"}) {'
            ' httpRequests1dGroups(limit:%d, orderBy:[date_ASC], filter:{date_geq:"%s"}) {'
            '  dimensions{date} sum{requests pageViews bytes threats cachedRequests}'
            '  uniq{uniques} } } } }' % (zid, days + 1, since))
    return z["httpRequests1dGroups"]


def cf_hourly(zid, hours=24):
    since = (dt.datetime.now(dt.timezone.utc) - dt.timedelta(hours=hours)).strftime(
        "%Y-%m-%dT%H:00:00Z")
    z = gql('{ viewer { zones(filter:{zoneTag:"%s"}) {'
            ' httpRequests1hGroups(limit:%d, orderBy:[datetime_ASC],'
            '  filter:{datetime_geq:"%s"}) { dimensions{datetime}'
            '  sum{requests pageViews} uniq{uniques} } } } }' % (zid, hours + 2, since))
    return z["httpRequests1hGroups"]


def cf_dims(zid, hours=48, limit=12):
    """Top paths / countries / statuses over a rolling window."""
    since = (dt.datetime.now(dt.timezone.utc) - dt.timedelta(hours=hours)).strftime(
        "%Y-%m-%dT%H:00:00Z")
    out = {}
    for name, field in (("paths", "clientRequestPath"),
                        ("countries", "clientCountryName"),
                        ("status", "edgeResponseStatus"),
                        ("referers", "clientRefererHost")):
        q = ('{ viewer { zones(filter:{zoneTag:"%s"}) {'
             ' httpRequestsAdaptiveGroups(limit:%d, orderBy:[count_DESC],'
             '  filter:{datetime_geq:"%s"}) { dimensions{%s} count } } } }'
             % (zid, limit, since, field))
        try:
            rows = gql(q)["httpRequestsAdaptiveGroups"]
            out[name] = [(r["dimensions"][field] or "(direct)", r["count"]) for r in rows]
        except Exception as e:
            out[name] = []
            print("warn: dim %s unavailable (%s)" % (name, str(e)[:80]), file=sys.stderr)
    return out


BOT_BROWSER_CLASSES = {"ChromeHeadless", "Curl", "Unknown", ""}


def cf_bot_split(zid, hours=48):
    """Split edge requests into verified bots / headless / unknown / browser UA.

    Cloudflare's `verifiedBotCategory` is authoritative for known crawlers
    (AI Crawler, Page Preview, Search Engine Crawler ...); `userAgentBrowser`
    separates headless/CLI/unknown agents from browser UAs. Counts come from
    adaptive groups (sampled), so only the shares are meaningful. This is what
    stops a Meta crawler wave from reading as "traffic up 779%".
    """
    since = (dt.datetime.now(dt.timezone.utc) - dt.timedelta(hours=hours)).strftime(
        "%Y-%m-%dT%H:00:00Z")
    q = ('{ viewer { zones(filter:{zoneTag:"%s"}) {'
         ' httpRequestsAdaptiveGroups(limit:200, orderBy:[count_DESC],'
         '  filter:{datetime_geq:"%s"}) {'
         '  dimensions{date verifiedBotCategory userAgentBrowser} count } } } }'
         % (zid, since))
    try:
        rows = gql(q)["httpRequestsAdaptiveGroups"]
    except Exception as e:
        print("warn: bot split unavailable (%s)" % str(e)[:80], file=sys.stderr)
        return None
    totals = {"verified": 0, "headless": 0, "unknown": 0, "browser": 0}
    byday = {}
    cats = {}
    for r in rows:
        d = r["dimensions"]
        cat = d.get("verifiedBotCategory") or ""
        br = d.get("userAgentBrowser") or ""
        n = r["count"]
        if cat:
            k = "verified"
            cats[cat] = cats.get(cat, 0) + n
        elif br in ("ChromeHeadless", "Curl"):
            k = "headless"
        elif br in BOT_BROWSER_CLASSES:
            k = "unknown"
        else:
            k = "browser"
        totals[k] += n
        day = d.get("date") or ""
        byday.setdefault(day, {k: 0 for k in totals})[k] += n
    return {"totals": totals, "byday": byday, "cats": cats}


def cf_504_attr(zid, hours=48):
    """Top user agents behind 504s, with protocol label when exposed."""
    since = (dt.datetime.now(dt.timezone.utc) - dt.timedelta(hours=hours)).strftime(
        "%Y-%m-%dT%H:00:00Z")
    q = ('{ viewer { zones(filter:{zoneTag:"%s"}) {'
         ' httpRequestsAdaptiveGroups(limit:10, orderBy:[count_DESC],'
         '  filter:{datetime_geq:"%s", edgeResponseStatus:504}) {'
         '  dimensions{userAgent clientRequestProtocol} count } } } }'
         % (zid, since))
    try:
        rows = gql(q)["httpRequestsAdaptiveGroups"]
    except Exception as e:
        print("warn: 504 attr unavailable (%s)" % str(e)[:80], file=sys.stderr)
        return []
    return [(r["dimensions"].get("userAgent") or "(empty)",
             r["dimensions"].get("clientRequestProtocol") or "?",
             r["count"]) for r in rows]


def cf_selftest(zid, hours=48):
    """Sampled edge requests from our own post-deploy verification.

    Two explicit markers, neither of which a human browser can produce:
      * `playverse-smoke/1.1` -- scripts/verify_live.py (deploy smoke, fixed UA)
      * `playverse-e2e/1.0`   -- tests/e2e.js (appended to the desktop / iOS UA)
    Before 2026-12-19 the E2E suite sent stock HeadlessChrome, so its edge
    traffic was indistinguishable from third-party headless scrapers and only
    the much smaller smoke run was named here. Measured on 12-19: 48h headless
    bucket 21.8% while smoke sampled only 414, and the top 24h UA was
    ChromeHeadless Mac at 2,735 sampled vs smoke 66 -- almost all of it our own
    deploy-hour verify_live + online E2E runs. The marker makes the split exact
    from this deploy onward; earlier ChromeHeadless rows stay in the generic
    headless bucket because guessing which were ours would rewrite history.

    `scripts/verify_live.py` deliberately requests three paths that must 404
    (chunk-99, /games/, a nonexistent slug), so smoke traffic always adds a
    burst of 404s and shell refetches. Adaptive groups are sampled (counts are
    scaled estimates), so these are order-of-magnitude attributions.
    """
    since = (dt.datetime.now(dt.timezone.utc) - dt.timedelta(hours=hours)).strftime(
        "%Y-%m-%dT%H:00:00Z")
    out = {"smoke": 0, "e2e": 0, "sampled": 0, "paths": []}
    for key, cond in (("smoke", 'userAgent:"playverse-smoke/1.1"'),
                      ("e2e", 'userAgent_like:"%playverse-e2e%"')):
        q = ('{ viewer { zones(filter:{zoneTag:"%s"}) {'
             ' httpRequestsAdaptiveGroups(limit:1, filter:{datetime_geq:"%s", %s}) {'
             ' count } } } }' % (zid, since, cond))
        try:
            rows = gql(q)["httpRequestsAdaptiveGroups"]
            out[key] = sum(r["count"] for r in rows)
        except Exception as e:
            print("warn: selftest %s unavailable (%s)" % (key, str(e)[:80]), file=sys.stderr)
    out["sampled"] = out["smoke"] + out["e2e"]
    q = ('{ viewer { zones(filter:{zoneTag:"%s"}) {'
         ' httpRequestsAdaptiveGroups(limit:20, orderBy:[count_DESC],'
         '  filter:{datetime_geq:"%s", userAgent:"playverse-smoke/1.1"}) {'
         '  dimensions{clientRequestPath edgeResponseStatus} count } } } }'
         % (zid, since))
    try:
        rows = gql(q)["httpRequestsAdaptiveGroups"]
        out["paths"] = sorted(((r["dimensions"].get("clientRequestPath") or "?", r["count"])
                               for r in rows), key=lambda kv: -kv[1])[:5]
    except Exception:
        pass
    return out


def d1(sql):
    r = _req("https://api.cloudflare.com/client/v4/accounts/%s/d1/database/%s/query"
             % (ACCOUNT, D1_UUID), {"sql": sql})
    if not r.get("success"):
        raise RuntimeError("d1: " + json.dumps(r.get("errors"))[:300])
    return (r["result"][0].get("results") or [])


def d1_summary():
    """Behaviour counters.

    Column names are the ones functions/api/collect.js actually writes, not the
    ones a reader would guess: the event name is `e`, and `created_at` / `ts`
    are epoch milliseconds (INTEGER), so every time filter compares integers.
    Using datetime('now') here silently returns zero rows -- it did, and the
    first version of this report claimed "no data" while 795 events sat in the
    table.
    """
    now = "CAST(strftime('%s','now') AS INTEGER)*1000"
    d1ago = "CAST(strftime('%s','now') AS INTEGER)*1000 - 86400000"
    d2ago = "CAST(strftime('%s','now') AS INTEGER)*1000 - 172800000"
    data = {}
    probes = {
        # raw totals stay raw so the pipeline's own volume is still visible;
        # every visitor-facing number below goes through HUMAN.
        "totals": "SELECT e, COUNT(*) n FROM events GROUP BY e ORDER BY n DESC",
        "totals_h": ("SELECT e, COUNT(*) n FROM events WHERE 1=1%s"
                     " GROUP BY e ORDER BY n DESC" % HUMAN),
        "last24": ("SELECT e, COUNT(*) n FROM events WHERE created_at >= %s%s"
                   " GROUP BY e ORDER BY n DESC" % (d1ago, HUMAN)),
        "prev24": ("SELECT e, COUNT(*) n FROM events WHERE created_at >= %s"
                   " AND created_at < %s%s GROUP BY e" % (d2ago, d1ago, HUMAN)),
        "uniques24": ("SELECT COUNT(DISTINCT uid) u FROM events WHERE created_at >= %s%s"
                      % (d1ago, HUMAN)),
        "sessions24": ("SELECT COUNT(DISTINCT sid) s FROM events WHERE created_at >= %s%s"
                       % (d1ago, HUMAN)),
        "byday": "SELECT day, COUNT(*) n, COUNT(DISTINCT uid) u FROM events GROUP BY day ORDER BY day",
        "byday_h": ("SELECT day, COUNT(*) n, COUNT(DISTINCT uid) u FROM events"
                    " WHERE 1=1%s GROUP BY day ORDER BY day" % HUMAN),
        "games24": ("SELECT game_id, COUNT(*) n FROM events WHERE e='game_click'"
                    " AND created_at >= %s%s GROUP BY game_id ORDER BY n DESC LIMIT 10"
                    % (d1ago, HUMAN)),
        "games_all": ("SELECT game_id, COUNT(*) n FROM events WHERE e='game_click'"
                      " GROUP BY game_id ORDER BY n DESC LIMIT 10"),
        "search24": ("SELECT keyword, COUNT(*) n FROM events WHERE e='search'"
                     " AND created_at >= %s%s GROUP BY keyword ORDER BY n DESC LIMIT 10"
                     % (d1ago, HUMAN)),
        "countries24": ("SELECT country, COUNT(DISTINCT uid) u FROM events"
                        " WHERE created_at >= %s AND country IS NOT NULL%s"
                        " GROUP BY country ORDER BY u DESC LIMIT 10" % (d1ago, HUMAN)),
        "pwa24": ("SELECT COUNT(*) n FROM events WHERE json_extract(extra,'$.src')='pwa'"
                  " AND created_at >= %s%s" % (d1ago, HUMAN)),
        "expose24": ("SELECT COUNT(DISTINCT game_id) g FROM events"
                     " WHERE e='game_expose' AND created_at >= %s%s" % (d1ago, HUMAN)),
        # audit trail: what exactly got subtracted, so the filter is checkable
        # instead of being a number the reader has to trust.
        "bots24": ("SELECT COUNT(*) n, COUNT(DISTINCT uid) u FROM events"
                   " WHERE created_at >= %s AND %s" % (d1ago, BOT_SQL)),
        "bot_sids24": ("SELECT sid, COUNT(*) n FROM events WHERE created_at >= %s AND %s"
                       " GROUP BY sid ORDER BY n DESC LIMIT 5" % (d1ago, BOT_SQL)),
    }
    for k, sql in probes.items():
        try:
            data[k] = d1(sql)
        except Exception as e:
            data[k] = []
            print("warn: d1 %s failed (%s)" % (k, str(e)[:100]), file=sys.stderr)
    return data


def _render_bot_split(A, bot_split, attr504, now, selftest=None):
    if not bot_split:
        return
    tot = sum(bot_split["totals"].values()) or 1
    T = bot_split["totals"]
    A("### 爬虫与自动化流量拆解（48h，边缘分组占比）")
    A("")
    A("| 类别 | 占比 | 说明 |")
    A("|---|---|---|")
    A("| 已验证爬虫 | %s | %s |" % (
        pct(T["verified"], tot),
        "、".join("%s %.1f%%" % (k, 100.0 * v / tot)
                  for k, v in sorted(bot_split["cats"].items(), key=lambda kv: -kv[1])[:4]) or "—"))
    A("| 无头/命令行 | %s | 第三方 ChromeHeadless/Curl 抓取，以及 2026-12-19 前未打标的线上 E2E（见下方自测行） |" % pct(T["headless"], tot))
    A("| 未知 UA/协议 | %s | 含 504 探测 `nginx-ssl early hints`、无 JS 爬虫等 |" % pct(T["unknown"], tot))
    A("| 浏览器类 UA | %s | Chrome/Safari/Edge/Firefox 等，未验证为爬虫；仍可能含伪装爬虫，只作上限估计 |" % pct(T["browser"], tot))
    A("")
    today = now.strftime("%Y-%m-%d")
    td = bot_split["byday"].get(today)
    if td:
        tsum = sum(td.values()) or 1
        A("今日（%s，部分日）浏览器类占 %s；已验证爬虫 %s；未知/协议异常 %s；无头/命令行 %s。" % (
            today, pct(td["browser"], tsum), pct(td["verified"], tsum),
            pct(td["unknown"], tsum), pct(td["headless"], tsum)))
        A("")
    if attr504:
        top = attr504[0]
        allc = sum(c for _, _, c in attr504) or 1
        A("504 最高来源：UA `%s`（协议 %s）占采样 504 的 %s。该 UA 属于边缘探测/爬虫噪声，"
          "不是浏览器访客；判读流量与缓存命中时应剔除。" % (
              top[0][:60], top[1], pct(top[2], allc)))
        A("")
    if selftest:
        A("自测/验证流量（48h，adaptive groups 采样口径）：`playverse-smoke/1.1`"
          "（`scripts/verify_live.py` 部署后冒烟）**%s** 次；`playverse-e2e/1.0`"
          "（`tests/e2e.js` 线上 E2E，自 2026-12-19 部署起打标）**%s** 次。"
          "冒烟含故意断言 404 的 `/data/extra/chunk-99.js`、`/games/` 与不存在路径探针；"
          "部署后的冒烟与线上 E2E 会短暂抬高请求/浏览/404，判读时应作为自测噪声剔除。"
          "注：两个标记 UA 在 Cloudflare `userAgentBrowser` 中归为 Unknown（计入上面“未知 UA/协议”桶），"
          "打标前的线上 E2E 仍是 ChromeHeadless 通用 UA，留在“无头/命令行”桶里。"
          % (f"{selftest.get('smoke', selftest.get('sampled', 0)):,}",
             f"{selftest.get('e2e', 0):,}"))
        A("")


def pct(a, b):
    return "%.1f%%" % (100.0 * a / b) if b else "—"


def build(zid):
    now = dt.datetime.now(dt.timezone.utc)
    daily = cf_daily(zid)
    hourly = cf_hourly(zid)
    dims = cf_dims(zid)
    bot_split = cf_bot_split(zid)
    attr504 = cf_504_attr(zid)
    selftest = cf_selftest(zid)
    zones_ov = zones_overview()
    beh = d1_summary()

    today = daily[-1] if daily else {}
    yday = daily[-2] if len(daily) > 1 else {}
    ts = today.get("sum", {})
    ys = yday.get("sum", {})
    doy = (ts.get("requests", 0) - ys.get("requests", 0)) if ys else 0
    dchg = pct(doy, ys.get("requests", 0)) if ys.get("requests") else "—"
    cache = pct(ts.get("cachedRequests", 0), ts.get("requests", 0))
    # httpRequests1dGroups is a CALENDAR day: `today` is a partial day whose size
    # depends on the hour the report runs. Comparing it to a full day produced
    # "-94.3%" on 2026-12-14 at 04:00 UTC -- pure clock arithmetic, not a drop
    # in traffic. Anything that renders that as a change is lying, so the report
    # only prints a total-vs-total delta when both sides are full days.
    hours_elapsed = max(1, now.hour + now.minute / 60.0)
    partial = hours_elapsed < 23.5

    ev_all = {r["e"]: r["n"] for r in beh.get("totals", [])}
    ev = {r["e"]: r["n"] for r in beh.get("totals_h", [])}
    total_all = sum(ev_all.values())
    total_h = sum(ev.values())
    bots24 = (beh.get("bots24") or [{"n": 0, "u": 0}])[0]
    l24 = {r["e"]: r["n"] for r in beh.get("last24", [])}
    p24 = {r["e"]: r["n"] for r in beh.get("prev24", [])}
    u24 = (beh.get("uniques24") or [{"u": 0}])[0]["u"]
    s24 = (beh.get("sessions24") or [{"s": 0}])[0]["s"]
    pv24 = sum(h["sum"]["pageViews"] for h in hourly)

    L = []
    A = L.append
    A("# threejsgame.com 流量与行为报告（含账号下全部域名总览）")
    A("")
    A("- 生成时间：%s（UTC+8）" % (now + dt.timedelta(hours=8)).strftime("%Y-%m-%d %H:%M"))
    A("- 数据源：Cloudflare Zone Analytics（全部 Zone 总览 + threejsgame.com 边缘流量）+ D1 `events`（站内行为）")
    A("- 收录：%s 款" % _catalog_size())
    A("")
    _render_zones(A, zones_ov)
    A("## 二、边缘流量（Cloudflare，threejsgame.com）")
    A("")
    A("| 日期 | 请求 | 页面浏览 | 独立访客 | 流量 | 缓存命中 | 威胁 |")
    A("|---|---|---|---|---|---|---|")
    for d in daily[-7:]:
        s, u = d["sum"], d["uniq"]["uniques"]
        A("| %s | %s | %s | %s | %.1f MB | %s | %s |" % (
            d["dimensions"]["date"], f"{s['requests']:,}", f"{s['pageViews']:,}",
            f"{u:,}", s["bytes"] / 1048576.0, pct(s["cachedRequests"], s["requests"]),
            s["threats"]))
    A("")
    if ys and not partial:
        A("今日 vs 昨日请求：%s → %s（%s），页面浏览 %s → %s。" % (
            f"{ys.get('requests',0):,}", f"{ts.get('requests',0):,}", dchg,
            f"{ys.get('pageViews',0):,}", f"{ts.get('pageViews',0):,}"))
        A("")
    elif ys:
        tr = ts.get("requests", 0) / hours_elapsed
        yr = ys.get("requests", 0) / 24.0
        A("今日为**不完整日**（截至 %s UTC，已过 %.1f 小时），与昨日整日不可比，"
          "故不给总量环比。按小时率看：今日 %s 请求/h，昨日 %s 请求/h（%s）。"
          % (now.strftime("%H:%M"), hours_elapsed,
             f"{tr:,.0f}", f"{yr:,.0f}", pct(tr - yr, yr) if yr else "—"))
        A("")
    A("### 近 24 小时（每小时）")
    A("")
    if hourly:
        A("| 时段(UTC) | 请求 | 页面浏览 | 独立访客 |")
        A("|---|---|---|---|")
        for h in hourly:
            A("| %s | %s | %s | %s |" % (
                h["dimensions"]["datetime"][5:16], f"{h['sum']['requests']:,}",
                f"{h['sum']['pageViews']:,}", f"{h['uniq']['uniques']:,}"))
    else:
        A("_无数据_")
    A("")
    for title, key, note in (
            ("热门路径（48h）", "paths", "看/是否真的在首页，还是被深链或爬虫打穿"),
            ("来源国家（48h）", "countries", "CN+US 双核说明既有人群也有机器"),
            ("状态码（48h）", "status", "404/5xx 升高通常是坏链或部署问题"),
            ("来源域名（48h）", "referers", "direct 占比高说明靠主屏/收藏夹回访")):
        A("### " + title)
        A("")
        rows = dims.get(key) or []
        if not rows:
            A("_无数据_"); A(""); continue
        A("| 值 | 请求 | 占比 |")
        A("|---|---|---|")
        tot = sum(n for _, n in rows) or 1
        for v, n in rows:
            A("| `%s` | %s | %s |" % (v, f"{n:,}", pct(n, tot)))
        A("")
        A("_" + note + "_")
        A("")
        if key == "status":
            _render_bot_split(A, bot_split, attr504, now, selftest)

    A("## 三、站内行为（D1 events，已剔除自动化会话）")
    A("")
    if not ev_all:
        A("_采集表为空（或未绑定）。检查 `functions/api/collect.js` 与 D1 绑定。_")
        A("")
    else:
        # page_view here is the D1 event, not Cloudflare's page views: the two
        # count different things and putting the edge number under a "behaviour"
        # heading is how a report starts lying.
        A("累计事件 **%s** 条，其中自动化会话 **%s** 条已剔除，计入真人 **%s** 条。"
          % (f"{total_all:,}", f"{total_all - total_h:,}", f"{total_h:,}"))
        A("")
        A("近 24h：独立访客 **%s**（真人 uid）、会话 **%s**、`page_view` 事件 **%s**；"
          "同期剔除自动化 **%s** 条 / **%s** 个 uid。" % (
              f"{u24:,}", f"{s24:,}", f"{l24.get('page_view', 0):,}",
              f"{bots24.get('n', 0):,}", f"{bots24.get('u', 0):,}"))
        A("")
        if beh.get("byday_h"):
            A("| 日期 | 真实事件 | 真实访客 |")
            A("|---|---|---|")
            for r in beh["byday_h"]:
                A("| %s | %s | %s |" % (r["day"], f"{r['n']:,}", f"{r['u']:,}"))
            A("")
        A("| 事件 | 近24h（真人） | 前24h（真人） | 环比 |")
        A("|---|---|---|---|")
        names = sorted(set(ev) | set(l24) | set(p24),
                       key=lambda n: -(l24.get(n, 0)))
        for n in names:
            a, b = l24.get(n, 0), p24.get(n, 0)
            delta = "—" if not b else ("%+.0f%%" % (100.0 * (a - b) / b))
            A("| `%s` | %s | %s | %s |" % (n, a, b, delta))
        A("")
        clicks = l24.get("game_click", 0)
        detail = l24.get("game_detail_view", 0)
        play = l24.get("play_start", 0)
        hand = l24.get("redirect_go", 0) + l24.get("external_jump", 0)
        A("**漏斗（近 24h，真人）**：访客 %s → 打开详情 %s → 站内开玩 %s → 跳出到源站 %s" % (
            f"{u24:,}", f"{detail:,}", f"{play:,}", f"{hand:,}"))
        A("")
        A("- 详情→开玩：%s　开玩→跳出：%s　访客→点游戏：%s" % (
            pct(play, detail), pct(hand, play), pct(clicks, u24)))
        A("")
        if beh.get("bot_sids24"):
            A("### 口径：近 24h 被剔除的自动化会话")
            A("")
            A("| session | 事件数 |")
            A("|---|---|")
            for r in beh["bot_sids24"]:
                A("| `%s` | %s |" % (r["sid"], f"{r['n']:,}"))
            A("")
            A("_判定口径见脚本 `BOT_SQL`：前端 `navigator.webdriver` 自标 / 无头 UA / "
              "单会话曝光 ≥%d / 短时爆发回放（≥%d 次曝光且无任何交互、"
              "跨度 ≤%dms 或速率 ≥%d 次/秒；或 ≥%d 次曝光、无交互、跨度 ≤%dms）。"
              "只剔除极端样本，宁可漏判也不删真人。_"
              % (SCROLL_BOT, BURST_MIN_EXPOSES, BURST_SPAN_MS, BURST_RATE,
                 BURST_SLOW_EXPOSES, BURST_SLOW_SPAN_MS))
            A("")
        if beh.get("games24"):
            A("### 被点的游戏（近 24h）")
            A("")
            A("| game_id | 次数 |")
            A("|---|---|")
            for r in beh["games24"]:
                A("| %s | %s |" % (r["game_id"], r["n"]))
            A("")
        if beh.get("search24"):
            A("### 搜索词（近 24h）")
            A("")
            A("| 词 | 次数 |")
            A("|---|---|")
            for r in beh["search24"]:
                A("| %s | %s |" % (r["keyword"] or "(空)", r["n"]))
            A("")
        if beh.get("pwa24"):
            A("PWA 来源事件（近 24h）：%s 条。" % beh["pwa24"][0]["n"])
            A("")

    A("## 四、判读")
    A("")
    for line in _read_lines(ev, l24, u24, pv24, ts, dims, bot_split):
        A("- " + line)
    A("")
    return "\n".join(L), {
        "at": now.isoformat(timespec="seconds"),
        "requests_1d": ts.get("requests", 0),
        "pageviews_1d": ts.get("pageViews", 0),
        "uniques_1d": today.get("uniq", {}).get("uniques", 0),
        "cache_hit": cache,
        # partial_day flags a calendar-day-to-date figure: without it the next
        # run compares 4 hours against 24 and calls it a 94% collapse.
        "partial_day": partial,
        "hours_elapsed": round(hours_elapsed, 1),
        "d1_events": total_all,
        "d1_bots_24h": bots24.get("n", 0),
        "d1_events_human": total_h,
        "d1_uniques_24h": u24,
        "play_start_24h": l24.get("play_start", 0),
        "top_country": (dims.get("countries") or [("—", 0)])[0][0],
        "edge_browser_share_48h": (
            pct((bot_split or {}).get("totals", {}).get("browser", 0),
                sum(((bot_split or {}).get("totals") or {}).values()) or 0)),
        "selftest_smoke_48h": (selftest or {}).get("smoke", (selftest or {}).get("sampled", 0)),
        "selftest_e2e_48h": (selftest or {}).get("e2e", 0),
        "zones_count": len(zones_ov["items"]),
        "zones_today_requests_total": sum(
            (it["today"]["requests"] if it["today"] else 0) for it in zones_ov["items"]),
        "zones_top_today": next(
            (it["name"] for it in zones_ov["items"] if it["today"] and it["today"]["requests"] > 0),
            "—"),
    }


def _catalog_size():
    try:
        p = os.path.join(ROOT, "data", "clean.stats.json")
        return "{:,}".format(json.load(open(p, encoding="utf-8"))["output"])
    except Exception:
        return "?"


def _read_lines(ev, l24, u24, pv24, ts, dims, bot_split=None):
    """Plain-language reading of the numbers. Deliberately conservative: it
    states what the data supports and flags what it cannot."""
    out = []
    req, pv = ts.get("requests", 0), ts.get("pageViews", 0)
    if bot_split:
        T = bot_split["totals"]
        tot = sum(T.values()) or 1
        if T["browser"] / tot < 0.5:
            out.append("48h 边缘分组里浏览器类 UA 仅占 %s（已验证爬虫 %s、未知/协议异常 %s、"
                       "无头 %s）：本期请求/浏览/缓存/504 的变化主要由爬虫与探测驱动，"
                       "不能读作真人流量变化。" % (
                           pct(T["browser"], tot), pct(T["verified"], tot),
                           pct(T["unknown"], tot), pct(T["headless"], tot)))
    if req:
        out.append("页面浏览/请求 %s（%s 请求 / %s 浏览）：显著小于 1 通常是因为静态资源、"
                   "爬虫探测与 504 都计入了请求。" % (
                       "%.2f" % (pv / max(req, 1) * 1.0), f"{req:,}", f"{pv:,}"))
    if dims.get("status"):
        bad = sum(n for s, n in dims["status"] if s and str(s)[0] in "45")
        tot = sum(n for _, n in dims["status"]) or 1
        if bad:
            out.append("4xx/5xx 占 %s（%s 次）：若升高，先查是不是新一批长尾链指向了死站。" % (
                pct(bad, tot), f"{bad:,}"))
    if ev:
        total = sum(ev.values())
        idle = ev.get("page_view", 0)
        if total and idle:
            share = 100.0 * idle / total
            if share > 70:
                out.append("`page_view` 占事件 %s：采集基本只报到站，说明大部分人没产生"
                           "任何点击。这时先改首屏，而不是加功能。" % ("%.0f%%" % share))
        click = l24.get("game_click", 0)
        view = l24.get("game_detail_view", 0)
        if click and view < click * 0.6:
            out.append("点击 %s 次但详情只开 %s 次：有相当比例的点击没进弹窗，"
                       "检查卡片点击热区是否被按钮吃掉。" % (click, view))
        exp = l24.get("game_expose", 0)
        if exp:
            out.append("`game_expose` %s 次是**曝光**（每张卡进视口计一次），"
                       "按自然远大于页浏；它可以和 `page_view` 不是同一量级，"
                       "不是数据错。" % f"{exp:,}")
        shot = l24.get("shot_view", 0)
        if view and shot:
            out.append("看大图/开详情 = %s：这是封面图真正的吸引力指标，"
                       "比 stars 排序更能说明要不要把大图入口提前。" % pct(shot, view))
    if not ev:
        out.append("D1 无采集：先确认 `_headers` 的 CSP 没拦 `/api/collect`，"
                   "再看 Functions 是否随部署一起上传（日志里要有 Functions bundle）。")
    out.append("口径提醒①：Cloudflare 的独立访客含爬虫与预渲染，D1 的 uid 只统计跑过 JS 的"
               "真人，两者不可直接相除。")
    out.append("口径提醒②：D1 侧已按 `BOT_SQL` 剔除自动化会话（自测脚本 / 无头浏览器 / "
               "单会话曝光 ≥%d / 短时爆发回放 ≥%d 或 ≥%d 次曝光无交互 / "
               "中速批量 ≥%d 次曝光无交互且 ≤%ds），漏斗分母是真人；"
               "边缘侧用上面的爬虫拆解另看，两边不可互推。"
               % (SCROLL_BOT, BURST_MIN_EXPOSES, BURST_SLOW_EXPOSES,
                  BURST_MID_EXPOSES, BURST_MID_SPAN_MS // 1000))
    return out


def main():
    quiet = "--quiet" in sys.argv
    os.makedirs(OUT_DIR, exist_ok=True)
    zid = zone_id()
    md, summary = build(zid)
    stamp = dt.datetime.now(dt.timezone.utc).astimezone().strftime("%Y-%m-%d-%H%M")
    path = os.path.join(OUT_DIR, "traffic-%s.md" % stamp)
    open(path, "w", encoding="utf-8").write(md)

    hist = []
    if os.path.exists(STATE):
        try:
            hist = json.load(open(STATE, encoding="utf-8"))
        except Exception:
            hist = []
    hist.append(summary)
    json.dump(hist[-120:], open(STATE, "w", encoding="utf-8"),
              ensure_ascii=False, indent=1)

    if not quiet:
        print(md)
    print("\nreport: %s" % path, file=sys.stderr)
    print(json.dumps(summary, ensure_ascii=False), file=sys.stderr)


if __name__ == "__main__":
    main()
