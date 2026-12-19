#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Convert the GPT-6.3 Astra games YAML into the site's game schema.

Reads  data/ai-games/games.yaml.raw  (295 curated AI-made browser games)
Writes data/ai_games.json  -> structured source
       data/ai-games.js    -> window.AI_GAMES_DATA (loaded by index.html)
Also downloads the article's 10 highlighted screenshots as featured covers.

These games are integrated as a HIGH-WEIGHT "AI 精选" shelf: they get a
dedicated first-screen section AND are merged into the main catalogue so
search / genre filters find them too.
"""
import json, os, re, io, urllib.request, concurrent.futures
from urllib.parse import urlparse
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
COVER_DIR = os.path.join(ROOT, "assets", "covers")
SRC = os.path.join(DATA, "ai-games", "games.yaml.raw")
try:
    import yaml
except ImportError:
    yaml = None

# Article's 10 highlighted games -> their screenshot URL from the WeChat clip.
# Matched by a distinctive substring in the YAML title.
ARTICLE_IMAGES = {
    "aftershock": "https://mmbiz.qpic.cn/mmbiz_png/wW3DKic8biaymvglkiahEEsxIhRrkh0qsKkXo0QaHof0CLHzCKprcSS9WdZ1exibH6v8aqQojYsmTdz2JXt4uUTQex7rvcoPWeJwke7CLjpklPY/640?wx_fmt=png&from=appmsg",
    "mossmere": "https://mmbiz.qpic.cn/mmbiz_png/wW3DKic8biayl5WiaMeXcic5Pc75UXd8YrSRWLymxNcczLDkWvVgMRDFuicyO94dxq9k7XFRbKJEgFv4ckULoLa7anFs5srmD4kHichUdtNdy41GI/640?wx_fmt=png&from=appmsg",
    "emberfall": "https://mmbiz.qpic.cn/mmbiz_png/wW3DKic8biaynMQIAgPIqxNcNKBmdOkJiaNFkhn5ddL7Iodc1anlsEbvibSyZNAFQUOfmic6YvWMDjzichtf0Opdsr4PIibKib29Vf5LXCXaMXStCDk/640?wx_fmt=png&from=appmsg",
    "whisker": "https://mmbiz.qpic.cn/sz_mmbiz_png/wW3DKic8biaylCyNUWRh1taMyW5K9dvxqGqLibfWO76QzPibuXKGr4ibbw7GHHqcB1B3hkuU7UzhphnwqemDUKyGrpCEB2SOo5Qor6fMib0P8zPa0/640?wx_fmt=png&from=appmsg",
    "metro": "https://mmbiz.qpic.cn/mmbiz_png/wW3DKic8biayklBEnHHdZ27xuuZaSYZGbYKwxib7myb3HOxEt6hkvKDibPj1vHNViccdB2bE39faBrj5qYtxicfdv7icaDOvxYG2NMviaLhvTwUbOTs/640?wx_fmt=png&from=appmsg",
    "sudestada": "https://mmbiz.qpic.cn/mmbiz_png/wW3DKic8biaylj4HADRSpBtRbdCLEcrY6OWuQLNL8ad0qKhTWt3EicTAEvs4iaQQjhF6VGdZ9os1b1OURr9RpJkiaV62ibxT47FLM68652IibZ6QPw/640?wx_fmt=png&from=appmsg",
    "bike": "https://mmbiz.qpic.cn/sz_mmbiz_png/wW3DKic8biaynLnMv3Tyz4vs8NlVN2NxGqR1266lA0QShCIdibyuFqZcuz6eMAtG6xiaoXqvkY9hZo4hxTHtTc4TQC30sl0icPIzPe4KxLrZFHPc/640?wx_fmt=png&from=appmsg",
    "ygg": "https://mmbiz.qpic.cn/mmbiz_png/wW3DKic8biaymDSfpX5FibVN2daE9FRpn5xfia1svZct6CpB0ibQawD41ZDiaicxSbN6eXkCfgSYoyTZBrGF65gLOcoIjs5ycFObEykiaaTWYA4aIUo/640?wx_fmt=png&from=appmsg",
    "pixtown": "https://mmbiz.qpic.cn/mmbiz_png/wW3DKic8biaykZFkqIPMIgcD0plFnI6p1YqhQtcAuTDTiawBrpGHQQo7icDwIUf4fIbySngWASWn93mMANp4KQV9tPyw8ZeGgBvLAlKOmvHzR10/640?wx_fmt=png&from=appmsg",
    "frostline": "https://mmbiz.qpic.cn/sz_mmbiz_png/wW3DKic8biaylQtXj6snp55xnohKZJXtJbHIDzZtzH86Rw9uTqaGX1qv3aRhlyX6CJaczapiatFKwSOVP5xfXW1w2Leu0sSKuMvbSousUfN5FU/640?wx_fmt=png&from=appmsg",
}

CAT_MAP = [
    (("射击", "枪战", "fps"), "射击"),
    (("竞速", "驾驶", "赛车", "飞行", "自行车", "滑雪"), "竞速体育"),
    (("模拟", "经营", "建造", "城市"), "模拟经营"),
    (("解谜", "益智", "拼图"), "解谜益智"),
    (("rpg", "角色扮演"), "角色扮演"),
    (("策略", "战棋", "塔防"), "策略战棋"),
    (("教育", "儿童"), "儿童教育"),
    (("街机", "休闲", "氛围", "艺术", "物理", "沙盒", "破坏"), "休闲街机"),
    (("动作", "冒险", "探索", "开放世界", "场景"), "动作冒险"),
    (("多人", "联机"), "多人在线"),
    (("3d",), "3D"),
]


def to_category(tags):
    blob = " ".join(tags).lower()
    for keys, cat in CAT_MAP:
        if any(k in blob for k in keys):
            return cat
    return "其他"


def to_engine(tags):
    blob = " ".join(tags).lower()
    if "three.js" in blob:
        return "Three.js"
    if "webgl" in blob:
        return "WebGL"
    if "canvas" in blob:
        return "Canvas"
    return "原生 JS"


def cover_bytes_to_file(data, path):
    img = Image.open(io.BytesIO(data)).convert("RGB")
    w, h = img.size
    tr = 16 / 9
    if w / h > tr:
        nw = int(h * tr); x = (w - nw) // 2
        img = img.crop((x, 0, x + nw, h))
    else:
        nh = int(w / tr); y = int((h - nh) * 0.3)
        img = img.crop((0, y, w, y + nh))
    img = img.resize((480, 270), Image.LANCZOS)
    img.save(path, "JPEG", quality=76, optimize=True)


def fetch_image(item):
    gid, url = item
    try:
        req = urllib.request.Request(url, headers={
            "User-Agent": "Mozilla/5.0",
            "Referer": "https://mp.weixin.qq.com/",
        })
        data = urllib.request.urlopen(req, timeout=20).read()
        fn = "ai-%s.jpg" % gid
        cover_bytes_to_file(data, os.path.join(COVER_DIR, fn))
        return gid, fn
    except Exception as e:
        return gid, None


def main():
    os.makedirs(COVER_DIR, exist_ok=True)
    if yaml is None:
        print("ERROR: PyYAML not installed")
        return
    rows = yaml.safe_load(open(SRC, encoding="utf-8"))
    games = []
    img_targets = []
    for i, r in enumerate(rows, 1):
        title = (r.get("title") or "").strip()
        url = (r.get("url") or "").strip()
        if not title or not url:
            continue
        gid = 2000000000 + i
        tags = r.get("tags") or []
        status = r.get("status") or ""
        note = (r.get("note") or "").strip()
        host = urlparse(url).netloc.replace("www.", "")
        short = re.split(r"[（(]", title)[0].strip()
        # high weight: article highlights > confirmed playable > rest
        # Match the full article title precisely (not loose substrings: "bike"/"metro"
        # would wrongly flag Tailwake: Motorbike / Paris Metro as editor's picks).
        t = title.lower()
        is_featured = any((
            ("aftershock" in t),
            ("mossmere" in t),
            ("emberfall" in t),
            ("whisker bay" in t),
            ("pixtown" in t),
            ("frostline" in t),
            ("métro paris" in t or "metro paris" in t),
            ("布宜诺斯艾利斯" in t or "sudestada" in t),
            ("山地速降" in t or "downhill" in t),
            ("云冠谷" in t or "ygg" == t.strip()),
        ))
        if is_featured:
            stars = 13000 - len(games)  # article picks sit at the very top
            rank = i
        elif "可玩" in status and "页面可访问" not in status:
            stars = 11000 - (i % 500)
            rank = 100 + i
        elif "失败" in status or "401" in status or "403" in status:
            stars = 6000 - (i % 400)
            rank = 400 + i
        else:
            stars = 9000 - (i % 800)
            rank = 200 + i
        # match article screenshot by precise title token (avoid bike->Motorbike etc.)
        cover = ""
        tl = title.lower()
        img_key = None
        if "aftershock" in tl: img_key = "aftershock"
        elif "mossmere" in tl: img_key = "mossmere"
        elif "emberfall" in tl: img_key = "emberfall"
        elif "whisker bay" in tl: img_key = "whisker"
        elif "pixtown" in tl: img_key = "pixtown"
        elif "frostline" in tl: img_key = "frostline"
        elif "métro paris" in tl or "metro paris" in tl: img_key = "metro"
        elif "布宜诺斯艾利斯" in tl or "sudestada" in tl: img_key = "sudestada"
        elif "山地速降" in tl or "downhill" in tl: img_key = "bike"
        elif "云冠谷" in tl or tl.strip() == "ygg": img_key = "ygg"
        if img_key:
            img_targets.append((gid, ARTICLE_IMAGES[img_key]))
            cover = "ai-%d.jpg" % gid
        g = {
            "id": gid,
            "name": short,
            "fullName": host + "/" + re.sub(r"[^a-z0-9]+", "-", short.lower()).strip("-")[:24],
            "owner": (r.get("author") or "AI Maker").strip(),
            "desc": note,
            "curated_desc": ("《%s》由 AI 辅助生成，可在浏览器直接体验。%s 本站编辑精选，优先推荐。" % (short, note)),
            "homepage": url,
            "repoUrl": r.get("source") or "",
            "playUrl": url,
            "stars": stars,
            "forks": 0,
            "language": "JavaScript",
            "topics": tags,
            "license": "AI-generated",
            "updated": r.get("added") or "2026-12-13",
            "category": to_category(tags),
            "engine": to_engine(tags),
            "cover": cover,
            "aliases": [],
            "aiPick": True,
            "featured": 1 if is_featured else 0,
            "aiRank": rank,
            "aiStatus": status,
            "collection": r.get("collection"),
        }
        games.append(g)

    games.sort(key=lambda g: g["aiRank"])

    # download the 10 article screenshots in parallel
    print("downloading %d article covers..." % len(img_targets), flush=True)
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as ex:
        got = [r for r in ex.map(fetch_image, img_targets) if r[1]]
    gotmap = dict(got)
    for g in games:
        if g["id"] in gotmap:
            g["cover"] = gotmap[g["id"]]
    print("article covers downloaded: %d" % len(got), flush=True)

    json.dump(games, open(os.path.join(DATA, "ai_games.json"), "w", encoding="utf-8"),
              ensure_ascii=False, indent=1)
    with open(os.path.join(DATA, "ai-games.js"), "w", encoding="utf-8") as f:
        f.write("/* AI-made browser games (GPT-6.3 Astra collection) — generated by scripts/build_ai_games.py */\n")
        f.write("window.AI_GAMES_DATA = ")
        json.dump(games, f, ensure_ascii=False, separators=(",", ":"))
        f.write(";\n")

    import collections
    print("Built %d AI games" % len(games))
    print("  with cover:", sum(1 for g in games if g["cover"]))
    print("  categories:", dict(collections.Counter(g["category"] for g in games)))
    print("  featured:", sum(1 for g in games if g["featured"]))


if __name__ == "__main__":
    main()
