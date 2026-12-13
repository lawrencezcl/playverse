#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Pull PLAYVERSE analytics out of D1 and print a Markdown report.

Reads the same D1 database that /api/collect writes to, so it works without
touching the site. Game names are resolved from data/games.js (core 600).

Usage:
    CF_KEY=... python3 scripts/report.py                # last 7 days
    CF_KEY=... python3 scripts/report.py --days 30
    CF_KEY=... python3 scripts/report.py --days 7 --out report.md
"""
import os, sys, json, re, urllib.request, urllib.error
from datetime import datetime, timedelta, timezone

API = "https://api.cloudflare.com/client/v4"
ACCOUNT = os.environ.get("CF_ACCOUNT", "93ea6fabc5fb21ec27efdcf73a632a91")
DB = os.environ.get("CF_D1_DB", "0da87bbf-5a8c-4a48-beac-00a8ce82b9b4")
TOKEN = os.environ.get("CF_API_TOKEN", "")
EMAIL = os.environ.get("CF_EMAIL", "lawrencezcl@gmail.com")
KEY = os.environ.get("CF_KEY", "")
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

DAYS = 7
OUT = None
for i, a in enumerate(sys.argv):
    if a == "--days" and i + 1 < len(sys.argv):
        DAYS = max(1, min(90, int(sys.argv[i + 1])))
    if a == "--out" and i + 1 < len(sys.argv):
        OUT = sys.argv[i + 1]

TZ = timezone(timedelta(hours=8))          # reporting day = Asia/Shanghai
today = datetime.now(TZ).date()
from_day = today - timedelta(days=DAYS - 1)
yest = today - timedelta(days=1)


def headers():
    h = {"Content-Type": "application/json"}
    if TOKEN:
        h["Authorization"] = "Bearer " + TOKEN
    else:
        h["X-Auth-Email"] = EMAIL
        h["X-Auth-Key"] = KEY
    return h


def q(sql, params=None):
    body = {"sql": sql}
    if params:
        body["params"] = params
    req = urllib.request.Request(
        f"{API}/accounts/{ACCOUNT}/d1/database/{DB}/query",
        data=json.dumps(body).encode(), headers=headers(), method="POST")
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            d = json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        print("query failed:", e.read().decode()[:300])
        sys.exit(1)
    if not d.get("success"):
        print("query failed:", d.get("errors"))
        sys.exit(1)
    return (d.get("result") or [{}])[0].get("results") or []


def load_names():
    """id -> display name, from the shipped core bundle."""
    p = os.path.join(ROOT, "data", "games.js")
    if not os.path.exists(p):
        return {}
    txt = open(p, encoding="utf-8").read()
    m = re.search(r"window\.GAMES_DATA\s*=\s*(\[.*?\]);", txt, re.S)
    if not m:
        return {}
    try:
        games = json.loads(m.group(1))
    except Exception:
        return {}
    return {g["id"]: g.get("name") or g.get("fullName") or str(g["id"]) for g in games}


names = load_names()

rows = q("SELECT day, e, COUNT(*) AS n FROM events WHERE day BETWEEN ?1 AND ?2 GROUP BY day, e",
         [str(from_day), str(today)])
dau = q("SELECT day, COUNT(DISTINCT uid) AS dau FROM events WHERE day BETWEEN ?1 AND ?2 "
        "AND uid IS NOT NULL GROUP BY day", [str(from_day), str(today)])
clicks = q("SELECT game_id, COUNT(*) AS n FROM events WHERE e='game_click' AND day BETWEEN ?1 AND ?2 "
           "AND game_id IS NOT NULL GROUP BY game_id ORDER BY n DESC LIMIT 15",
           [str(from_day), str(today)])
plays = q("SELECT game_id, COUNT(*) AS n FROM events WHERE e='play_start' AND day BETWEEN ?1 AND ?2 "
          "AND game_id IS NOT NULL GROUP BY game_id ORDER BY n DESC LIMIT 15",
          [str(from_day), str(today)])
kw = q("SELECT keyword, COUNT(*) AS n FROM events WHERE e='search' AND day BETWEEN ?1 AND ?2 "
       "AND keyword IS NOT NULL AND keyword<>'' GROUP BY keyword ORDER BY n DESC LIMIT 15",
       [str(from_day), str(today)])
ret = q("""SELECT
             (SELECT COUNT(DISTINCT uid) FROM events WHERE day=?1 AND uid IS NOT NULL) AS d0,
             (SELECT COUNT(*) FROM (
                SELECT DISTINCT uid FROM events WHERE day=?1 AND uid IS NOT NULL
                INTERSECT
                SELECT DISTINCT uid FROM events WHERE day=?2 AND uid IS NOT NULL)) AS ret""",
        [str(yest), str(today)])
total = q("SELECT COUNT(*) AS n FROM events WHERE day BETWEEN ?1 AND ?2", [str(from_day), str(today)])

by_day = {}
for r in rows:
    by_day.setdefault(r["day"], {})[r["e"]] = r["n"]
dau_map = {r["day"]: r["dau"] for r in dau}
r0 = ret[0] if ret else {"d0": 0, "ret": 0}
total_rows = (total[0]["n"] if total else 0)

L = []
L.append(f"# PLAYVERSE 数据报表 — {from_day} ~ {today}（UTC+8）\n")
L.append(f"生成时间：{datetime.now(TZ).strftime('%Y-%m-%d %H:%M')}　|　区间事件总量：**{total_rows:,}** 行\n")

# ---- daily table ----
L.append("## 每日核心指标\n")
L.append("| 日期 | UV | PV | 卡片曝光 | 点击开始 | iframe 试玩 | 中转承接 | 跳走 | 试玩率 | 承接率 |")
L.append("|---|---|---|---|---|---|---|---|---|---|")
sums = dict(pv=0, click=0, ps=0, rg=0, ej=0, ex=0)
for day in sorted(by_day):
    m = by_day[day]
    pv, click = m.get("page_view", 0), m.get("game_click", 0)
    ps, rg, ej, ex = m.get("play_start", 0), m.get("redirect_go", 0), m.get("external_jump", 0), m.get("game_expose", 0)
    sums["pv"] += pv; sums["click"] += click; sums["ps"] += ps
    sums["rg"] += rg; sums["ej"] += ej; sums["ex"] += ex
    pr = f"{ps / click * 100:.1f}%" if click else "—"
    hr = f"{(ps + rg) / click * 100:.1f}%" if click else "—"
    L.append(f"| {day} | {dau_map.get(day, 0)} | {pv} | {ex} | {click} | {ps} | {rg} | {ej} | {pr} | {hr} |")

c, ps, rg = sums["click"], sums["ps"], sums["rg"]
L.append("")
L.append(f"- **站内承接率** = (试玩 {ps} + 中转 {rg}) / 点击 {c} = "
         f"**{(ps + rg) / c * 100:.1f}%**" if c else "- **站内承接率**：暂无点击数据")
L.append(f"- **iframe 试玩率** = {ps} / {c} = **{ps / c * 100:.1f}%**" if c else "- **iframe 试玩率**：暂无数据")
L.append(f"- **次日留存**（{yest} → {today}）= {r0['ret']}/{r0['d0']} = "
         f"**{(r0['ret'] / r0['d0'] * 100):.1f}%**" if r0["d0"] else "- **次日留存**：昨日无用户数据")
L.append("")

# ---- top games ----
if clicks:
    L.append("## 点击最多（Top 15）\n")
    L.append("| # | 游戏 | id | 点击 |")
    L.append("|---|---|---|---|")
    for i, r in enumerate(clicks, 1):
        L.append(f"| {i} | {names.get(r['game_id'], '（长尾/未在 core）')} | {r['game_id']} | {r['n']} |")
    L.append("")

if plays:
    L.append("## 站内试玩最多（Top 15）\n")
    L.append("| # | 游戏 | id | 试玩 |")
    L.append("|---|---|---|---|")
    for i, r in enumerate(plays, 1):
        L.append(f"| {i} | {names.get(r['game_id'], '（长尾/未在 core）')} | {r['game_id']} | {r['n']} |")
    L.append("")

if kw:
    L.append("## 搜索词（Top 15）\n")
    L.append("| # | 关键词 | 次数 |")
    L.append("|---|---|---|")
    for i, r in enumerate(kw, 1):
        L.append(f"| {i} | {r['keyword']} | {r['n']} |")
    L.append("")

if not rows:
    L.append("> 区间内没有任何事件。\n> 检查：① 站点是否已部署 `functions/api/collect.js`；"
             "② 浏览器是否拦截了 `/api/collect`；③ D1 绑定 `DB` 是否生效。\n")

out = "\n".join(L)
if OUT:
    open(OUT, "w", encoding="utf-8").write(out)
    print(f"written: {OUT}")
else:
    print(out)
