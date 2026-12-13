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


ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, "reports")
STATE = os.path.join(OUT_DIR, "traffic_history.json")

HEADERS = {"X-Auth-Email": EMAIL, "X-Auth-Key": KEY, "Content-Type": "application/json"}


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
        "totals": "SELECT e, COUNT(*) n FROM events GROUP BY e ORDER BY n DESC",
        "last24": ("SELECT e, COUNT(*) n FROM events WHERE created_at >= %s"
                   " GROUP BY e ORDER BY n DESC" % d1ago),
        "prev24": ("SELECT e, COUNT(*) n FROM events WHERE created_at >= %s"
                   " AND created_at < %s GROUP BY e" % (d2ago, d1ago)),
        "uniques24": ("SELECT COUNT(DISTINCT uid) u FROM events WHERE created_at >= %s"
                      % d1ago),
        "sessions24": ("SELECT COUNT(DISTINCT sid) s FROM events WHERE created_at >= %s"
                       % d1ago),
        "byday": "SELECT day, COUNT(*) n, COUNT(DISTINCT uid) u FROM events GROUP BY day ORDER BY day",
        "games24": ("SELECT game_id, COUNT(*) n FROM events WHERE e='game_click'"
                    " AND created_at >= %s GROUP BY game_id ORDER BY n DESC LIMIT 10" % d1ago),
        "games_all": ("SELECT game_id, COUNT(*) n FROM events WHERE e='game_click'"
                      " GROUP BY game_id ORDER BY n DESC LIMIT 10"),
        "search24": ("SELECT keyword, COUNT(*) n FROM events WHERE e='search'"
                     " AND created_at >= %s GROUP BY keyword ORDER BY n DESC LIMIT 10" % d1ago),
        "countries24": ("SELECT country, COUNT(DISTINCT uid) u FROM events"
                        " WHERE created_at >= %s AND country IS NOT NULL"
                        " GROUP BY country ORDER BY u DESC LIMIT 10" % d1ago),
        "pwa24": ("SELECT COUNT(*) n FROM events WHERE json_extract(extra,'$.src')='pwa'"
                  " AND created_at >= %s" % d1ago),
        "expose24": ("SELECT COUNT(DISTINCT game_id) g FROM events"
                     " WHERE e='game_expose' AND created_at >= %s" % d1ago),
    }
    for k, sql in probes.items():
        try:
            data[k] = d1(sql)
        except Exception as e:
            data[k] = []
            print("warn: d1 %s failed (%s)" % (k, str(e)[:100]), file=sys.stderr)
    return data


def pct(a, b):
    return "%.1f%%" % (100.0 * a / b) if b else "—"


def build(zid):
    now = dt.datetime.now(dt.timezone.utc)
    daily = cf_daily(zid)
    hourly = cf_hourly(zid)
    dims = cf_dims(zid)
    beh = d1_summary()

    today = daily[-1] if daily else {}
    yday = daily[-2] if len(daily) > 1 else {}
    ts = today.get("sum", {})
    ys = yday.get("sum", {})
    doy = (ts.get("requests", 0) - ys.get("requests", 0)) if ys else 0
    dchg = pct(doy, ys.get("requests", 0)) if ys.get("requests") else "—"
    cache = pct(ts.get("cachedRequests", 0), ts.get("requests", 0))

    ev = {r["e"]: r["n"] for r in beh.get("totals", [])}
    l24 = {r["e"]: r["n"] for r in beh.get("last24", [])}
    p24 = {r["e"]: r["n"] for r in beh.get("prev24", [])}
    u24 = (beh.get("uniques24") or [{"u": 0}])[0]["u"]
    s24 = (beh.get("sessions24") or [{"s": 0}])[0]["s"]
    pv24 = sum(h["sum"]["pageViews"] for h in hourly)

    L = []
    A = L.append
    A("# threejsgame.com 流量与行为报告")
    A("")
    A("- 生成时间：%s（UTC+8）" % (now + dt.timedelta(hours=8)).strftime("%Y-%m-%d %H:%M"))
    A("- 数据源：Cloudflare Zone Analytics（边缘流量）+ D1 `events`（站内行为）")
    A("- 收录：%s 款" % _catalog_size())
    A("")
    A("## 一、边缘流量（Cloudflare）")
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
    if ys:
        A("今日 vs 昨日请求：%s → %s（%s），页面浏览 %s → %s。" % (
            f"{ys.get('requests',0):,}", f"{ts.get('requests',0):,}", dchg,
            f"{ys.get('pageViews',0):,}", f"{ts.get('pageViews',0):,}"))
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

    A("## 二、站内行为（D1 events）")
    A("")
    if not ev:
        A("_采集表为空（或未绑定）。检查 `functions/api/collect.js` 与 D1 绑定。_")
        A("")
    else:
        # page_view here is the D1 event, not Cloudflare's page views: the two
        # count different things and putting the edge number under a "behaviour"
        # heading is how a report starts lying.
        A("累计事件 **%s** 条。近 24h：独立访客 **%s**（D1 uid）、"
          "会话 **%s**、`page_view` 事件 **%s**。" % (
              f"{sum(ev.values()):,}", f"{u24:,}", f"{s24:,}", f"{l24.get('page_view', 0):,}"))
        A("")
        if beh.get("byday"):
            A("| 日期 | 事件 | 独立访客 |")
            A("|---|---|---|")
            for r in beh["byday"]:
                A("| %s | %s | %s |" % (r["day"], f"{r['n']:,}", f"{r['u']:,}"))
            A("")
        A("| 事件 | 近24h | 前24h | 环比 |")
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
        A("**漏斗（近 24h）**：访客 %s → 打开详情 %s → 站内开玩 %s → 跳出到源站 %s" % (
            f"{u24:,}", f"{detail:,}", f"{play:,}", f"{hand:,}"))
        A("")
        A("- 详情→开玩：%s　开玩→跳出：%s　访客→点游戏：%s" % (
            pct(play, detail), pct(hand, play), pct(clicks, u24)))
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

    A("## 三、判读")
    A("")
    for line in _read_lines(ev, l24, u24, pv24, ts, dims):
        A("- " + line)
    A("")
    return "\n".join(L), {
        "at": now.isoformat(timespec="seconds"),
        "requests_1d": ts.get("requests", 0),
        "pageviews_1d": ts.get("pageViews", 0),
        "uniques_1d": today.get("uniq", {}).get("uniques", 0),
        "cache_hit": cache,
        "d1_events": sum(ev.values()) if ev else 0,
        "d1_uniques_24h": u24,
        "play_start_24h": l24.get("play_start", 0),
        "top_country": (dims.get("countries") or [("—", 0)])[0][0],
    }


def _catalog_size():
    try:
        p = os.path.join(ROOT, "data", "clean.stats.json")
        return "{:,}".format(json.load(open(p, encoding="utf-8"))["output"])
    except Exception:
        return "?"


def _read_lines(ev, l24, u24, pv24, ts, dims):
    """Plain-language reading of the numbers. Deliberately conservative: it
    states what the data supports and flags what it cannot."""
    out = []
    req, pv = ts.get("requests", 0), ts.get("pageViews", 0)
    if req:
        out.append("人均页面浏览 %s（%s 请求 / %s 浏览）：>2 说明有人在浏览多个条目，"
                   "≈1 说明多数是单页离开。" % (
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
    out.append("口径提醒②：上线首日的数据含部署自测与截图脚本产生的流量"
               "（Playwright 会话也带 uid），去掉它之前不要据此判断转化率。")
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
