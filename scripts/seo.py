#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Generate SEO assets for threejsgame.com.

Produces (English is the default/indexable surface, Chinese mirrored for the
curated core only):
  - assets/og-cover.png       1200x630 social share image
  - assets/favicon.svg
  - robots.txt
  - sitemap.xml               homepage + EN cats + EN games + ZH cats + ZH core
  - category/<slug>.html      12 English category landing pages
  - games/g-<id>.html         English game detail pages (core + long tail)
  - zh/category/<slug>.html   12 Chinese category twins
  - zh/games/g-<id>.html      Chinese twins for the curated core
  - injects JSON-LD ItemList + crawlable game index into index.html markers

Idempotent: safe to re-run. CLI: --lang en|zh|all, --limit N for smoke runs.
"""
import json, os, re, sys, html, argparse
from datetime import datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
ASSETS = os.path.join(ROOT, "assets")
SITE = "https://threejsgame.com"
TODAY = datetime.now().date().isoformat()

CAT_SLUG = {
    "动作冒险": "action", "解谜益智": "puzzle", "策略战棋": "strategy",
    "角色扮演": "rpg", "射击": "shooter", "竞速体育": "racing",
    "休闲街机": "casual", "模拟经营": "simulation", "3D": "3d",
    "多人在线": "multiplayer", "儿童教育": "education", "其他": "others",
}
CAT_EN = {
    "动作冒险": "Action & Adventure", "解谜益智": "Puzzle", "策略战棋": "Strategy",
    "角色扮演": "RPG", "射击": "Shooter", "竞速体育": "Racing & Sports",
    "休闲街机": "Casual & Arcade", "模拟经营": "Simulation", "3D": "3D",
    "多人在线": "Multiplayer", "儿童教育": "Kids & Education", "其他": "Others",
}

# desc/curated_desc are Chinese page copy; name, fullName, owner, topics,
# license and language are Latin repo fields already. engine is the only other
# CJK-capable value in the catalogue ("原生 JS").
ENGINE_EN = {"原生 JS": "vanilla JavaScript"}
CJK_RE = re.compile(r"[\u3400-\u9fff]")

# Chinese twins are deliberately core-only: duplicating the whole long tail into
# /zh/ doubles the templated-page count, which is the site's main doorway-page
# risk, for no indexing upside. Enforce the boundary here, not by accident.
ZH_TWINS_CORE_ONLY = True

def esc(s):
    return html.escape(str(s or ""), quote=True)

def cat_disp(cat, lang):
    return CAT_EN.get(cat, CAT_EN["其他"]) if lang == "en" else cat

def engine_of(g, lang):
    e = g.get("engine") or "JavaScript"
    return ENGINE_EN.get(e, e) if lang == "en" else e

def _cover_file(g):
    """Cover filename, but only if the JPEG is actually on disk and non-empty.

    covers.json is rewritten by the capture pipeline, so a stale id -> filename
    entry is possible; pointing an indexed page at a missing image is worse than
    the branded fallback.
    """
    c = g.get("cover")
    p = os.path.join(ASSETS, "covers", c) if c else ""
    return c if p and os.path.exists(p) and os.path.getsize(p) > 0 else ""

def og_name(lang="en"):
    """Branded fallback share image. A Chinese-baked card on an English page (or the
    other way round) costs clicks, so each language gets its own."""
    return "og-cover-zh.png" if lang == "zh" else "og-cover.png"

def cover_url(g, lang="en"):
    c = _cover_file(g)
    return (SITE + "/assets/covers/" + c) if c else (SITE + "/assets/" + og_name(lang))

def cover_src(g, lang="en"):
    """Root-relative path for <img src> so it works locally and on any host."""
    c = _cover_file(g)
    return ("/assets/covers/" + c) if c else "/assets/" + og_name(lang)

def game_url(g, lang="en"):
    # Cloudflare Pages serves /games/g-<id> from games/g-<id>.html and 308-redirects the .html form.
    # Use extensionless canonical URLs everywhere for clean, non-duplicated indexing.
    return SITE + ("/zh" if lang == "zh" else "") + "/games/g-%s" % g["id"]

def cat_url(slug, lang="en"):
    return SITE + ("/zh" if lang == "zh" else "") + "/category/%s" % slug

def page_path(url):
    """Map a canonical SITE url back to the file seo.py generates for it."""
    rel = url[len(SITE):].strip("/")
    return os.path.join(ROOT, "index.html") if not rel else os.path.join(ROOT, rel + ".html")

def stars_fmt(n):
    return (("%.1fk" % (n / 1000)).replace(".0k", "k")) if n >= 1000 else str(n)

def desc_of(g):
    d = (g.get("desc") or "").strip()
    if len(d) < 12:
        d = "%s 是一款%s的开源 %s 小游戏，可在浏览器直接游玩。" % (g["name"], g["category"], g["engine"])
    return d[:200]

def en_synth(g):
    """Derive per-game English copy from real fields so the minority of records
    without an ASCII GitHub description still do not read like one sentence."""
    name, cat, eng = g["name"], cat_disp(g["category"], "en"), engine_of(g, "en")
    topics = [t for t in (g.get("topics") or []) if t and len(t) < 24][:3]
    lic = g["license"] if g.get("license") and g["license"] != "NOASSERTION" else ""
    st, upd = stars_fmt(g.get("stars") or 0), g.get("updated") or ""
    v = int(g["id"]) % 4
    if v == 0:
        head = ("%s is a free open-source %s game built with %s%s, playable right "
                "in your browser." % (name, cat.lower(), eng, " under the %s license" % lic if lic else ""))
    elif v == 1:
        head = ("A %s browser game written in %s by %s. It is open source on GitHub%s "
                "and needs no download." % (cat.lower(), eng, g["owner"], " (%s)" % lic if lic else ""))
    elif v == 2:
        head = ("Play %s free in your browser: an open-source %s title made with %s, "
                "with %s stars on GitHub." % (name, cat.lower(), eng, st))
    else:
        head = ("%s brings a %s experience to the web, built on %s%s." %
                (name, cat.lower(), eng, " and last updated %s" % upd if upd else ""))
    tail = " Tagged %s." % ", ".join(topics) if topics else ""
    return head + tail + " Source on GitHub."

def en_desc_of(g):
    """English body copy. desc is the verbatim GitHub repo description for most
    records; only CJK ones (Chinese-language repos) and empty ones synthesise."""
    d = re.sub(r"\s+", " ", (g.get("desc") or "")).strip()
    if d and not CJK_RE.search(d):
        return (d if d[-1] in ".!?" else d + " ")[:300].strip()
    return en_synth(g)

def catalog_total():
    """Real catalogue size — page copy must never claim more than this."""
    try:
        return int(json.load(open(os.path.join(DATA, "clean.stats.json"), encoding="utf-8"))["output"])
    except Exception:
        return None

def catalog_total_text():
    n = catalog_total()
    return ("{:,} 款".format(n)) if n else "开源"

def catalog_total_text_en():
    n = catalog_total()
    return ("{:,} ".format(n)) if n else ""

def _bundle_json(fn, var):
    """Decode the JSON array assigned to window.<var> in a generated bundle."""
    p = os.path.join(DATA, fn)
    if not os.path.exists(p):
        return []
    t = open(p, encoding="utf-8").read()
    i = t.find("window.%s" % var)
    if i < 0:
        return []
    obj, _ = json.JSONDecoder().raw_decode(t[t.index("[", i):])
    return obj


def _restore_full_desc(games):
    """The core bundle caps `desc` at clean_data.DESC_CAP to hold the first-paint
    budget, but these pages used to be generated from the untruncated
    data/games.json (gitignored since bd25f9e). data/core_desc.json carries the
    original text for the ids that were capped, so the detail and category pages
    keep the copy they shipped with. Only applied where the bundle value really
    is truncated and the stored text still matches it, so a newer local
    games.json is never clobbered.
    """
    p = os.path.join(DATA, "core_desc.json")
    if not os.path.exists(p):
        return
    full = json.load(open(p, encoding="utf-8"))
    n = 0
    for g in games:
        d = g.get("desc") or ""
        if not d.endswith("…"):
            continue
        cand = full.get(str(g["id"]))
        if cand and cand.startswith(d[:-1]):
            g["desc"] = cand
            n += 1
    if n:
        print("  restored %d truncated core descriptions" % n)


def load_games():
    path = os.path.join(DATA, "games.json")
    if os.path.exists(path):
        games = json.load(open(path, encoding="utf-8"))
    else:
        # data/games.json is gitignored (7 MB), so a fresh clone cannot run this
        # script at all. The two committed bundles cover every entry; they only
        # lack the `embed` verdict, which clean_data derives from embed_probe.json.
        print("  data/games.json missing — rebuilding from games.js + games-extra.js")
        games = _bundle_json("games.js", "GAMES_DATA") + _bundle_json("games-extra.js", "GAMES_EXTRA")
        sys.path.insert(0, os.path.join(ROOT, "scripts"))
        try:
            import clean_data
            for g in games:
                g["embed"] = 1 if clean_data.is_embeddable(g) else 0
        except Exception as e:
            print("  ! embed verdicts unavailable (%s) — pages will describe the handoff route" % e)
    _restore_full_desc(games)
    # build.py embeds covers into games.js only; map them here too so SEO pages use real screenshots
    cpath = os.path.join(DATA, "covers.json")
    if os.path.exists(cpath):
        cmap = json.load(open(cpath, encoding="utf-8"))
        for g in games:
            g["cover"] = cmap.get(str(g["id"]), "")
    return games

# ---------- OG cover (PNG) ----------
def make_og_cover(lang="en"):
    try:
        from PIL import Image, ImageDraw, ImageFont
    except ImportError:
        print("  ! Pillow missing, skip og-cover.png")
        return
    W, H = 1200, 630
    img = Image.new("RGB", (W, H), "#0a0a12")
    d = ImageDraw.Draw(img)
    # gradient
    for y in range(H):
        t = y / H
        r = int(10 + 20 * t); gg = int(10 + 8 * t); b = int(18 + 45 * t)
        d.line([(0, y), (W, y)], fill=(r, gg, b))
    # glow blobs
    for cx, cy, rad, col in [(980, 140, 260, (124, 92, 255)), (220, 520, 220, (0, 224, 198)), (1080, 540, 180, (255, 77, 141))]:
        for i in range(rad, 0, -6):
            a = (1 - i / rad) * 0.10
            c = (int(col[0] * a + 10), int(col[1] * a + 10), int(col[2] * a + 18))
            d.ellipse([cx - i, cy - i, cx + i, cy + i], fill=c)
    # grid lines
    for x in range(0, W, 60):
        d.line([(x, 0), (x, H)], fill=(30, 30, 48), width=1)
    for y in range(0, H, 60):
        d.line([(0, y), (W, y)], fill=(30, 30, 48), width=1)

    def font(sz, bold=False):
        paths = [
            "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
            "/System/Library/Fonts/PingFang.ttc",
            "/System/Library/Fonts/Hiragino Sans GB.ttc",
            "/System/Library/Fonts/STHeiti Medium.ttc",
            "/System/Library/Fonts/Supplemental/Arial Unicode.ttf",
            "/Library/Fonts/Arial Unicode.ttf",
            "/System/Library/Fonts/Supplemental/Arial Bold.ttf" if bold else "/System/Library/Fonts/Supplemental/Arial.ttf",
        ]
        for p in paths:
            if os.path.exists(p):
                try: return ImageFont.truetype(p, sz)
                except Exception: pass
        return ImageFont.load_default()

    accent = (0, 224, 198)
    if lang == "zh":
        total = catalog_total_text() + "免费开源浏览器小游戏"
        sub = "即点即玩  ·  按类型精选  ·  可看源码"
        cta, cta_w, cta_t = "立即探索 →", 360, 34
        head = "Three.js 小游戏"
    else:
        total = (catalog_total_text_en() or "12,000+ ").strip() + " free open-source browser games"
        sub = "Click & play  ·  Sorted by genre  ·  Source included"
        cta, cta_w, cta_t = "Play now \u2192", 300, 32
        head = "Three.js Games"
    d.rounded_rectangle([70, 90, 470, 140], radius=25, fill=(124, 92, 255))
    d.text((92, 98), "PLAYVERSE", font=font(30, True), fill=(255, 255, 255))
    d.text((72, 190), head, font=font(84, True), fill=(255, 255, 255))
    d.text((72, 300), total, font=font(40), fill=(220, 226, 245))
    d.text((72, 370), sub, font=font(30), fill=accent)
    d.rounded_rectangle([72, 470, 72 + cta_w, 540], radius=30, fill=accent)
    d.text((96, 486), cta, font=font(cta_t, True), fill=(10, 10, 18))
    d.text((72, 566), "threejsgame.com", font=font(26), fill=(150, 158, 190))
    name = og_name(lang)
    img.save(os.path.join(ASSETS, name), "PNG", optimize=True)
    print("  %s generated" % name)

def make_favicon():
    svg = '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#7c5cff"/><stop offset="1" stop-color="#00e0c6"/></linearGradient></defs>
<rect width="64" height="64" rx="14" fill="#0a0a12"/>
<rect x="4" y="4" width="56" height="56" rx="12" fill="url(#g)"/>
<path d="M24 18 L46 32 L24 46 Z" fill="#fff"/>
</svg>'''
    open(os.path.join(ASSETS, "favicon.svg"), "w", encoding="utf-8").write(svg)
    print("  favicon.svg generated")

# ---------- shared page plumbing ----------
# One template code path, two renderings: every user-visible string in the
# generated HTML lives in COPY[lang]. A Chinese string leaking into an English
# page silently poisons the English index, so main() scans the output for CJK.
COPY = {
    "zh": {
        "html_lang": "zh-CN", "og_locale": "zh_CN", "ld_lang": "zh-CN",
        "game_title": "%s - 免费在线玩 | threejsgame.com",
        "cat_title": "%s Three.js 小游戏 - 免费在线玩 | threejsgame.com",
        "home": "首页",
        "cat_h1": "%s 小游戏",
        "cat_meta": "精选 %d 款免费开源%s Three.js / JavaScript 浏览器小游戏，即点即玩、可看源码。",
        "cat_hero": "%s 共收录 <b>%d</b> 款开源游戏。点击任意游戏查看介绍并直接在线游玩。",
        "card_alt": "%s 游戏截图",
        "card_cta": "免费在线玩",
        "img_alt": "%s 游戏画面截图",
        "st_stars": "★ GitHub 星标", "st_forks": "🍴 Fork", "st_author": "👤 作者", "st_updated": "🗓 更新",
        "play": "▶ 在站内开始游戏", "code": "‹/› 查看开源源码", "browse": "← 浏览更多游戏",
        "note": "本页面为开源游戏导航展示，游戏版权归原作者所有。若在线地址失效，可前往源码仓库自行运行。",
        "footer_game": "© threejsgame.com · %s免费开源浏览器小游戏 · 即点即玩",
        "footer_cat": "© threejsgame.com · 游戏版权归各自作者所有 · 开源项目导航站",
        "meta_game": "%s %s 分类，%s 引擎，GitHub %s 星标，开源免费，浏览器即点即玩。",
        "h_guide": "玩法速览", "h_who": "适合谁玩", "h_how": "怎么玩", "h_sib": "同类推荐",
        "g1": "《%s》是一款%s类型的浏览器游戏，使用 %s 编写，代码以 %s 发布，作者是 %s。%s",
        "g2": "目前 GitHub 星标 %s、Fork %s，最近更新于 %s，属于%s。%s",
        "g3": "这款游戏%s。想先看源码再决定，可以点上方「查看开源源码」进入作者仓库。",
        "lic_default": "开源许可",
        "tiers": ("GitHub 千星级别的人气项目", "社区口碑不错的项目", "持续有人关注的中小项目", "小众但完整的独立作品"),
        "mode": ("允许被 iframe 嵌入，点「在站内开始游戏」可以直接在站内试玩",
                 "不允许被 iframe 嵌入，点「在站内开始游戏」会先进入本站中转页，再前往作者网站游玩"),
        "home_desc": "免费开源 Three.js / JavaScript / HTML5 浏览器小游戏聚合站",
        "home_list": "热门 Three.js 小游戏", "home_cat": "%s Three.js 小游戏",
    },
    "en": {
        "html_lang": "en", "og_locale": "en_US", "ld_lang": "en",
        "game_title": "%s - Free Online | PLAYVERSE",
        "game_title_short": "%s - Free Online",
        "cat_title": "%s Three.js Games - Free Online | PLAYVERSE",
        "home": "Home",
        "cat_h1": "%s Games",
        "cat_meta": "%d free open-source %s Three.js / JavaScript browser games, picked by hand. Play instantly, view the source.",
        "cat_hero": "%s Showing the <b>%d</b> top-starred of them right now — click any card to read about the game and play instantly.",
        "card_alt": "%s game screenshot",
        "card_cta": "Play free online",
        "img_alt": "%s gameplay screenshot",
        "st_stars": "★ GitHub Stars", "st_forks": "🍴 Forks", "st_author": "👤 Author", "st_updated": "🗓 Updated",
        "play": "▶ Play now for free", "code": "‹/› View source on GitHub", "browse": "← Browse all games",
        "note": "This is an open-source game directory page. All games remain the property of their authors. If the online version is offline, run it from the source repository.",
        "footer_game": "© threejsgame.com · %sfree open-source browser games · play instantly",
        "footer_cat": "© threejsgame.com · All games belong to their respective authors · Open-source game directory",
        "meta_game": "%s Free open-source %s browser game made with %s · %s GitHub stars · play instantly, no download.",
        "h_guide": "Gameplay at a glance", "h_who": "Who it's for", "h_how": "How to play", "h_sib": "Similar games",
        "g1": "\"%s\" is a free %s browser game coded in %s and released under %s by %s. %s",
        "g2": "It has %s GitHub stars and %s forks, last updated %s — %s. %s",
        "g3": "This game %s. Want to read the code first? The source button above opens the author's repository.",
        "lic_default": "an open-source license",
        "tiers": ("a popular project with 1,000+ GitHub stars", "a well-regarded community project",
                  "a smaller repo with a steady following", "a niche but complete standalone"),
        "mode": ("embeds right here on PLAYVERSE, so Play starts it instantly",
                 "runs on the author's own site: Play opens a quick handoff page, then loads the game"),
        "home_desc": "Directory of free open-source Three.js / JavaScript / HTML5 browser games",
        "home_list": "Popular Three.js games", "home_cat": "%s Three.js Games",
    },
}

def game_title_of(name, lang):
    c = COPY[lang]
    t = c["game_title"] % name
    if lang == "en" and len(t) > 65:
        t = c["game_title_short"] % name
    return t

def meta_desc_of(g, lang):
    """Search-snippet copy. EN leads with the real (or derived) description and
    rotates four phrasings over per-game data (engine, stars, forks, license,
    updated, owner) so 7,832 pages do not share one sentence; ZH keeps the
    shipped template verbatim."""
    c = COPY[lang]
    cat, eng, st = cat_disp(g["category"], lang), engine_of(g, lang), stars_fmt(g.get("stars") or 0)
    if lang == "zh":
        return c["meta_game"] % (g.get("curated_desc") or desc_of(g), g["category"], g["engine"], st)
    d = en_desc_of(g)
    fk = stars_fmt(g.get("forks") or 0)
    lic = g["license"] if g.get("license") and g["license"] != "NOASSERTION" else ""
    v = int(g["id"]) % 4
    if v == 0:
        return "%s Free %s game in the browser, built with %s. %s GitHub stars, open source." % (d, cat.lower(), eng, st)
    if v == 1:
        return "%s Open-source %s repo by %s — %s stars, %s forks, plays online with no install." % (d, cat.lower(), g["owner"], st, fk)
    if v == 2:
        return "%s Written in %s%s, last updated %s. Start \"%s\" free right here." % (
            d, g.get("language") or "JavaScript", " under " + lic if lic else "", g.get("updated") or "recently", g["name"])
    return "%s A %s title for desktop and mobile browsers. Source available on GitHub." % (d, cat.lower())

def hreflang_lines(self_url, lang, twin_url):
    """Self + mirror + x-default. twin_url is None exactly when the twin page is
    not generated by this run and none exists on disk, so an alternate can never
    point at a file we did not write."""
    alts = [("zh-Hans" if lang == "zh" else "en", self_url)]
    if twin_url:
        alts.append(("en" if lang == "zh" else "zh-Hans", twin_url))
    alts.append(("x-default", twin_url if (lang == "zh" and twin_url) else self_url))
    links = "".join('<link rel="alternate" hreflang="%s" href="%s"/>\n' % (l, esc(u)) for l, u in alts)
    return links, [page_path(u) for _, u in alts]

def write_page(path, doc):
    """Write only when the content actually changed. The bool feeds sitemap
    lastmod, so unchanged pages keep their previous date — stamping every entry
    with today is a freshness signal Google has learned to discount."""
    try:
        if open(path, encoding="utf-8").read() == doc:
            return False
    except OSError:
        pass
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, "w", encoding="utf-8").write(doc)
    return True

def twin_or_none(twin, planned_urls):
    """A twin url is announced only if this run writes it or it already exists."""
    return twin if (twin in planned_urls or os.path.exists(page_path(twin))) else None

# ---------- category pages ----------
CAT_CSS = """/* generated by scripts/seo.py — externalised (v1.7 FIX-01: CSP style-src 'self') */
*{box-sizing:border-box}body{margin:0;font-family:Inter,-apple-system,'PingFang SC',sans-serif;background:#0a0a12;color:#eef0f8}
a{color:inherit;text-decoration:none}.wrap{max-width:1200px;margin:0 auto;padding:0 24px}
header{background:#11121c;border-bottom:1px solid #22243a;padding:18px 0}
.brand{font-size:24px;font-weight:800;color:#fff}.brand b{color:#00e0c6}
.brand small{font-size:12px;color:#8b93b5;font-weight:500;margin-left:12px}
.hero{padding:56px 0 34px;background:radial-gradient(circle at 20% 0%,#1a1440,#0a0a12 60%)}
h1{font-size:42px;margin:0 0 12px}.desc{color:#9aa2c0;font-size:16px;max-width:760px;line-height:1.7}
.crumb{font-size:13px;color:#7c84a5;margin-bottom:18px}.crumb a{color:#00e0c6}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:16px;padding:32px 0 70px}
.card{background:#141524;border:1px solid #23253a;border-radius:14px;overflow:hidden;transition:.2s}
.card:hover{border-color:#7c5cff;transform:translateY(-3px)}
.card .cov{width:100%;aspect-ratio:16/9;object-fit:cover;background:#1a1b2e;display:block}
.card .body{padding:13px}.card h3{font-size:15px;margin:0 0 6px;color:#fff}
.card p{font-size:12px;color:#8b93b5;line-height:1.5;margin:0;height:36px;overflow:hidden}
.card .meta{font-size:11px;color:#00e0c6;margin-top:9px}
footer{border-top:1px solid #22243a;padding:26px 0;color:#6f7796;font-size:13px;text-align:center}
"""

def _write_css(name, css):
    os.makedirs(ASSETS, exist_ok=True)
    path = os.path.join(ASSETS, name)
    txt = css.strip() + "\n"
    if not os.path.exists(path) or open(path, encoding="utf-8").read() != txt:
        open(path, "w", encoding="utf-8").write(txt)
        print("  assets/%s generated" % name)

def out_dir(lang, kind):
    return os.path.join(ROOT, "zh" if lang == "zh" else "", kind)

def category_pages(games, lang, zh_page_ids, planned_urls, alts, out_files):
    _write_css("category.css", CAT_CSS)
    c = COPY[lang]
    by_cat = {}
    for g in games:
        by_cat.setdefault(g["category"], []).append(g)
    entries = []
    for cat, slug in CAT_SLUG.items():
        items = sorted(by_cat.get(cat, []), key=lambda x: -x["stars"])[:120]
        if not items:
            continue
        cards = []
        for g in items:
            d = en_desc_of(g) if lang == "en" else desc_of(g)
            sib = ("/zh/games/g-%s" if lang == "zh" and str(g["id"]) in zh_page_ids else "/games/g-%s") % g["id"]
            cards.append(
                '<a class="card" href="%s"><img class="cov" src="%s" alt="%s" loading="lazy"/>'
                '<div class="body"><h3>%s</h3><p>%s</p><div class="meta">★ %s · %s · %s</div></div></a>'
                % (sib, cover_src(g, lang), esc(c["card_alt"] % esc(g["name"])), esc(g["name"]), esc(d),
                   stars_fmt(g["stars"]), esc(engine_of(g, lang)), c["card_cta"])
            )
        title = c["cat_title"] % cat_disp(cat, lang)
        description = c["cat_meta"] % (len(by_cat[cat]), cat_disp(cat, lang))
        self_url = cat_url(slug, lang)
        twin = twin_or_none(cat_url(slug, "zh" if lang == "en" else "en"), planned_urls)
        hrefs, apaths = hreflang_lines(self_url, lang, twin)
        alts += apaths
        doc = """<!DOCTYPE html><html lang="%s"><head><meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>%s</title><meta name="description" content="%s"/>
<meta name="robots" content="index,follow"/><link rel="canonical" href="%s"/>
%s<meta property="og:type" content="website"/><meta property="og:locale" content="%s"/><meta property="og:title" content="%s"/>
<meta property="og:description" content="%s"/><meta property="og:image" content="%s"/>
<meta property="og:url" content="%s"/>
<link rel="icon" type="image/svg+xml" href="/assets/favicon.svg"/>
<script type="application/ld+json">%s</script>
<link rel="stylesheet" href="/assets/category.css?v=20261216"/>
<script async src="https://www.googletagmanager.com/gtag/js?id=G-BW79VEHFB8"></script>
<script src="/ga.js" defer></script>
<script src="/assets/img-fallback.js" defer></script></head><body>
<header><div class="wrap"><a class="brand" href="/">PLAY<b>VERSE</b><small>threejsgame.com</small></a></div></header>
<div class="hero"><div class="wrap"><div class="crumb"><a href="/">%s</a> / %s</div>
<h1>%s</h1><p class="desc">%s</p></div></div>
<div class="wrap"><div class="grid">%s</div></div>
<footer><div class="wrap">%s</div></footer>
</body></html>""" % (
            c["html_lang"],
            esc(title), esc(description), self_url, hrefs, c["og_locale"], esc(title), esc(description),
            SITE + "/assets/" + og_name(lang), self_url,
            json.dumps({"@context": "https://schema.org", "@type": "CollectionPage", "name": title,
                        "description": description, "url": self_url,
                        "inLanguage": c["ld_lang"], "numberOfItems": len(items)}, ensure_ascii=False),
            c["home"], esc(cat_disp(cat, lang)), esc(c["cat_h1"] % cat_disp(cat, lang)),
            esc2(c["cat_hero"] % (description, len(items))), "".join(cards),
            c["footer_cat"]
        )
        path = os.path.join(out_dir(lang, "category"), slug + ".html")
        changed = write_page(path, doc)
        out_files.append(path)
        entries.append((self_url, changed))
    return entries

def esc2(s):
    """esc() for blocks that legitimately contain markup (<b> counts)."""
    return re.sub(r"&lt;b&gt;(.*?)&lt;/b&gt;", r"<b>\1</b>", esc(s))

# ---------- game detail pages ----------
GAME_CSS = """
*{box-sizing:border-box}body{margin:0;font-family:Inter,-apple-system,'PingFang SC',sans-serif;background:#0a0a12;color:#eef0f8;line-height:1.6}
a{color:inherit;text-decoration:none}.wrap{max-width:960px;margin:0 auto;padding:0 24px}
header{background:#11121c;border-bottom:1px solid #22243a;padding:18px 0}
.brand{font-size:24px;font-weight:800;color:#fff}.brand b{color:#00e0c6}.brand small{font-size:12px;color:#8b93b5;font-weight:500;margin-left:12px}
.crumb{font-size:13px;color:#7c84a5;margin:26px 0}.crumb a{color:#00e0c6}
.cover{width:100%;aspect-ratio:16/9;object-fit:cover;background:#141524;border-radius:16px;border:1px solid #23253a}
h1{font-size:38px;margin:24px 0 8px}.tags span{display:inline-block;background:#1b1d30;border:1px solid #2a2d45;color:#b9c0e0;font-size:12px;padding:5px 12px;border-radius:20px;margin:3px 6px 3px 0}
.desc{color:#b6bdd8;font-size:16px;line-height:1.8;margin:18px 0}
.stats{display:flex;flex-wrap:wrap;gap:22px;background:#141524;border:1px solid #23253a;border-radius:14px;padding:18px 22px;margin:18px 0}
.stats div{font-size:13px;color:#8b93b5}.stats b{display:block;font-size:18px;color:#fff;margin-top:3px}
.actions{display:flex;gap:12px;flex-wrap:wrap;margin:26px 0 60px}
.btn{padding:14px 26px;border-radius:12px;font-weight:700;font-size:15px}
.btn-play{background:#00e0c6;color:#08110f}.btn-code{background:#7c5cff;color:#fff}.btn-home{background:#1b1d30;color:#c9cfe8;border:1px solid #2a2d45}
.note{color:#6f7796;font-size:13px;margin-top:10px}
footer{border-top:1px solid #22243a;padding:26px 0;color:#6f7796;font-size:13px;text-align:center}
/* v1.7 FEAT-04: differentiated detail content blocks */
.guide{margin:8px 0 34px;padding:22px 24px;background:#141524;border:1px solid #23253a;border-radius:14px}
.guide h2{font-size:18px;margin:0 0 8px;color:#fff}
.guide h2:not(:first-child){margin-top:20px}
.guide p{margin:0 0 8px;color:#b6bdd8;font-size:14.5px;line-height:1.8}
.guide ul{margin:0;padding-left:18px;color:#b6bdd8;font-size:14px;line-height:1.9}
.guide a{color:#00e0c6}
"""

# v1.7 FEAT-04: differentiated detail-page copy (R-10). Each block is assembled
# from the entry's own data (category / engine / language / license / owner /
# stars / updated / embed verdict / 3 same-category neighbours) instead of one
# boilerplate sentence repeated 600 times.
CAT_TIPS = {
    "zh": {
        "动作冒险": ("偏重反应与操作节奏，常见键位是方向键或 WASD 配空格，手机端直接点触屏幕即可。",
                   "想用几分钟打一局、喜欢闯关和即时反馈的玩家。"),
        "解谜益智": ("以关卡和规则推理为主，节奏可快可慢，适合碎片时间动脑。",
                   "喜欢推箱子、拼图、逻辑谜题和「再试一次就过」的玩家。"),
        "策略战棋": ("需要在有限资源里做取舍，回合制或轻即时策略居多，越玩越能发现套路。",
                   "喜欢规划路线、排兵布阵、反复优化打法的玩家。"),
        "角色扮演": ("围绕角色成长、剧情推进或数值养成展开，通常能玩上较长时间。",
                   "喜欢看故事、刷装备、慢慢养成的玩家。"),
        "射击": ("考验瞄准与走位，多为鼠标或触屏瞄准、键盘移动的操作方式。",
                "喜欢快节奏对抗、反应挑战和刷高分的玩家。"),
        "竞速体育": ("围绕速度与手感，常见键盘方向键或重力感应操控，单局时间短。",
                   "喜欢飙车、球类和刷新纪录的玩家。"),
        "休闲街机": ("规则一眼就懂、上手零门槛，适合随手开一局放松一下。",
                   "想轻松打发几分钟、不想看教程的玩家。"),
        "模拟经营": ("从零开始建设或经营，讲究长期规划和资源循环，越到后期越有成就感。",
                   "喜欢种田、建造、经营小店和慢慢扩张的玩家。"),
        "3D": ("以三维画面和空间操作为特色，通常基于 WebGL / Three.js 一类技术渲染。",
               "喜欢立体场景、建模探索和视觉体验的玩家。"),
        "多人在线": ("支持多人同场或联机互动，部分需要与朋友或路人一起开局。",
                   "喜欢联机对战、合作闯关和社交玩法的玩家。"),
        "儿童教育": ("把知识点融进游戏里，操作简单、节奏温和。",
                   "想边玩边学的小朋友，以及陪孩子一起玩的家长。"),
        "其他": ("玩法比较独特，难以归入单一分类，不妨点开看看它到底在做什么。",
               "喜欢尝鲜、愿意给独立作品一次机会的玩家。"),
    },
    "en": {
        "动作冒险": ("It leans on reflexes and control rhythm: arrow keys or WASD plus space on desktop, tap-to-move on phones.",
                   "Best for players who want a quick round with instant feedback and level-based challenges."),
        "解谜益智": ("It is built around levels and rule-based twists, so you can play fast or slow — good for short brain breaks.",
                   "Best for anyone who likes box pushers, pattern matching and 'one more try' puzzles."),
        "策略战棋": ("You trade off scarce resources, usually turn-based or light RTS; it deepens once you learn the builds.",
                   "Best for players who enjoy planning routes, arranging units and optimising tactics."),
        "角色扮演": ("It grows around characters, story beats and loot — the kind of game that keeps you for hours.",
                   "Best for story chasers and grinders who enjoy slow, steady progression."),
        "射击": ("Aim and movement decide the outcome, with mouse or touch aiming and keyboard movement.",
                "Best for fast-reflex players who chase high scores and head-to-head action."),
        "竞速体育": ("It is all about speed and feel: arrow keys or tilt controls, with short runs between retries.",
                   "Best for racing, ball-sport and personal-best chasers."),
        "休闲街机": ("The rules click in one look and there is no learning curve — one round whenever you have a minute.",
                   "Best for casual players who skip tutorials and just want to relax."),
        "模拟经营": ("You build and manage from scratch; long-term planning and resource loops pay off late in the run.",
                   "Best for farmers, builders and shopkeepers who enjoy watching a project grow."),
        "3D": ("It leans on three-dimensional scenes and spatial controls, rendered with WebGL / Three.js-class tech.",
               "Best for players who like exploring 3D spaces and modern browser graphics."),
        "多人在线": ("It supports shared rooms or online matches, so grab friends or queue up with strangers.",
                   "Best for multiplayer fans who prefer co-op and versus to solo runs."),
        "儿童教育": ("It bakes learning into simple, gentle mechanics at a calm pace.",
                   "Best for kids learning by playing, and parents who join in."),
        "其他": ("Its mechanic resists tidy categories — worth a look just to see what it does.",
                "Best for curious players who give indie experiments a chance."),
    },
}

# Detail pages used to cover only the top 600 by star count, which left 11,864
# catalogue entries with no indexable URL at all — 4.8% of the site was
# crawlable. A page is only worth generating when the entry carries its own
# description: below MIN_DESC the copy degenerates into the same boilerplate
# sentence, and thousands of near-identical pages is exactly the doorway-page
# pattern search engines demote. So keep every already-indexed URL (top 600 by
# stars, never drop one) and add every playable entry whose own description is
# long enough to stand as real page content. The gate stays on the Chinese desc
# because that is what the current index was built from; English body copy is
# sourced independently in en_desc_of, so the selection never drops a URL.
MIN_DESC = 40
CORE_N = 600


def page_candidates(games):
    by_stars = sorted(games, key=lambda x: -(x.get("stars") or 0))
    picked, seen = [], set()
    for g in by_stars[:CORE_N]:
        picked.append(g)
        seen.add(str(g["id"]))
    for g in by_stars:
        if str(g["id"]) in seen:
            continue
        if not g.get("playUrl"):
            continue
        if len((g.get("desc") or "").strip()) < MIN_DESC:
            continue
        picked.append(g)
        seen.add(str(g["id"]))
    return picked


def game_pages(games, lang, pages, core_ids, zh_page_ids, planned_urls, alts, out_files):
    _write_css("detail.css", GAME_CSS)
    c = COPY[lang]
    tips = CAT_TIPS[lang]
    top = pages if lang == "en" else [g for g in pages if str(g["id"]) in core_ids]
    top_by_cat = {}
    for _g in top:
        top_by_cat.setdefault(_g["category"], []).append(_g)
    cat_pos = {}
    for _lst in top_by_cat.values():
        for _i, _g in enumerate(_lst):
            cat_pos[_g["id"]] = _i
    entries = []
    for g in top:
        name = g["name"]
        title = game_title_of(name, lang)
        description = meta_desc_of(g, lang)
        body = en_desc_of(g) if lang == "en" else desc_of(g)
        # R-01: always route in-site first (iframe or handoff), never jump straight out.
        # SEO crawl-budget guard (12-18 traffic review): every detail page used to
        # expose a crawlable https://threejsgame.com/?g=<id> SPA deep link. On
        # 2026-12-18 GPTBot spent 7,431 of 16,839 sampled hits on `/` because it
        # followed one `?g=` link per detail page -- 8,432 duplicate home URLs for
        # 8,432 pages. `nofollow` stops link-following; robots.txt also disallows
        # `/*?g=`. Humans still get the same one-click in-site Play button.
        play_btn = '<a class="btn btn-play" href="%s/#/play/%s">%s</a>' % (SITE, g["id"], c["play"])
        _topics = [t for t in (g.get("topics") or []) if t and len(t) < 24][:6]
        tags = '<span>%s</span><span>%s</span><span>%s</span>%s%s' % (
            esc(cat_disp(g["category"], lang)), esc(engine_of(g, lang)), esc(g["language"] or "JavaScript"),
            ('<span>%s</span>' % esc(g["license"])) if g.get("license") and g["license"] != "NOASSERTION" else "",
            "".join('<span>%s</span>' % esc(t) for t in _topics))
        self_url = game_url(g, lang)
        # Long-tail games never announce a zh-Hans twin they do not have.
        may_twin = lang == "zh" or (not ZH_TWINS_CORE_ONLY) or str(g["id"]) in core_ids
        twin = twin_or_none(game_url(g, "zh" if lang == "en" else "en"), planned_urls) if may_twin else None
        hrefs, apaths = hreflang_lines(self_url, lang, twin)
        alts += apaths
        ld = {
            "@context": "https://schema.org", "@type": "VideoGame",
            "name": name, "description": body, "image": cover_url(g, lang),
            "url": self_url, "applicationCategory": "GameApplication",
            "operatingSystem": "Web Browser", "inLanguage": c["ld_lang"],
            "genre": cat_disp(g["category"], lang), "author": {"@type": "Person", "name": g["owner"]},
            "offers": {"@type": "Offer", "price": "0", "priceCurrency": "USD"},
        }
        if _topics:
            ld["keywords"] = ", ".join(_topics)
        # ---- FEAT-04: page-specific guide (no two pages share the same copy) ----
        _tip, _who = tips.get(g["category"], tips["其他"])
        _tiers = c["tiers"]
        _tier = (_tiers[0] if g["stars"] >= 1000 else _tiers[1] if g["stars"] >= 200
                 else _tiers[2] if g["stars"] >= 50 else _tiers[3])
        _lic = g["license"] if g.get("license") and g["license"] != "NOASSERTION" else c["lic_default"]
        _lang = g["language"] or "JavaScript"
        _mode = c["mode"][0 if g.get("embed") else 1]
        # Neighbours in the star-ranked category list rather than the category's
        # top 3: with 600 pages that gave every page in a category the same three
        # links, which is no internal link graph at all. Nearby entries are also
        # more plausible recommendations than the category giants.
        _lst = top_by_cat.get(g["category"], [])
        _i = cat_pos.get(g["id"], 0)
        _sibs = [x for x in _lst[max(0, _i - 2):_i + 3] if x["id"] != g["id"]][:3]
        if len(_sibs) < 3:
            for x in _lst:
                if x["id"] != g["id"] and x not in _sibs:
                    _sibs.append(x)
                if len(_sibs) == 3:
                    break
        _sib_html = ("<ul>" + "".join(
            '<li><a href="%s">%s</a> · ★ %s</li>' % (
                "/zh/games/g-%s" % x["id"] if lang == "zh" and str(x["id"]) in zh_page_ids else "/games/g-%s" % x["id"],
                esc(x["name"]), stars_fmt(x["stars"]))
            for x in _sibs) + "</ul>") if _sibs else ""
        guide = ('<section class="guide">'
                 '<h2>%s</h2>'
                 '<p>%s</p>'
                 '<h2>%s</h2>'
                 '<p>%s</p>'
                 '<h2>%s</h2>'
                 '<p>%s</p>'
                 '<h2>%s</h2>%s</section>') % (
            c["h_guide"], c["g1"] % (esc(name), esc(cat_disp(g["category"], lang)), esc(_lang), esc(_lic),
                                     esc(g["owner"]), esc(_tip)),
            c["h_who"], c["g2"] % (stars_fmt(g["stars"]), stars_fmt(g["forks"]),
                                   esc(g.get("updated") or "—"), esc(_tier), esc(_who)),
            c["h_how"], esc(c["g3"] % _mode),
            c["h_sib"], _sib_html)
        doc = """<!DOCTYPE html><html lang="%s"><head><meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>%s</title><meta name="description" content="%s"/>
<meta name="robots" content="index,follow,max-image-preview:large"/>
<link rel="canonical" href="%s"/>
%s<meta property="og:type" content="website"/><meta property="og:locale" content="%s"/><meta property="og:title" content="%s"/>
<meta property="og:description" content="%s"/><meta property="og:image" content="%s"/>
<meta property="og:url" content="%s"/>
<meta name="twitter:card" content="summary_large_image"/><meta name="twitter:title" content="%s"/>
<meta name="twitter:image" content="%s"/>
<link rel="icon" type="image/svg+xml" href="/assets/favicon.svg"/>
<script type="application/ld+json">%s</script>
<script type="application/ld+json">%s</script>
<link rel="stylesheet" href="/assets/detail.css?v=20261216"/>
<script async src="https://www.googletagmanager.com/gtag/js?id=G-BW79VEHFB8"></script>
<script src="/ga.js" defer></script>
<script src="/assets/img-fallback.js" defer></script></head><body>
<header><div class="wrap"><a class="brand" href="/">PLAY<b>VERSE</b><small>threejsgame.com</small></a></div></header>
<div class="wrap"><div class="crumb"><a href="/">%s</a> / <a href="%s">%s</a> / %s</div>
<img class="cover" src="%s" alt="%s" width="960" height="540" fetchpriority="high" decoding="async"/>
<h1>%s</h1><div class="tags">%s</div>
<p class="desc">%s</p>
<div class="stats"><div>%s<b>%s</b></div><div>%s<b>%s</b></div><div>%s<b>%s</b></div><div>%s<b>%s</b></div></div>
%s
<div class="actions">%s<a class="btn btn-code" href="%s" target="_blank" rel="noopener">%s</a><a class="btn btn-home" href="/">%s</a></div>
<p class="note">%s</p>
</div>
<footer><div class="wrap">%s</div></footer>
</body></html>""" % (
            c["html_lang"],
            esc(title), esc(description), self_url, hrefs, c["og_locale"], esc(title), esc(description),
            cover_url(g, lang), self_url, esc(title), cover_url(g, lang),
            json.dumps(ld, ensure_ascii=False),
            json.dumps({"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
                {"@type": "ListItem", "position": 1, "name": c["home"], "item": SITE + "/"},
                {"@type": "ListItem", "position": 2, "name": cat_disp(g["category"], lang),
                 "item": cat_url(CAT_SLUG.get(g["category"], "others"), lang)},
                {"@type": "ListItem", "position": 3, "name": name, "item": self_url},
            ]}, ensure_ascii=False),
            c["home"], cat_url(CAT_SLUG.get(g["category"], "others"), lang), esc(cat_disp(g["category"], lang)), esc(name),
            cover_src(g, lang), esc(c["img_alt"] % esc(name)), esc(name), tags, esc(body),
            c["st_stars"], stars_fmt(g["stars"]), c["st_forks"], stars_fmt(g["forks"]),
            c["st_author"], esc(g["owner"]), c["st_updated"], esc(g.get("updated") or "—"),
            guide,
            play_btn, esc(g["repoUrl"]), c["code"], c["browse"], esc(c["note"]),
            c["footer_game"] % (catalog_total_text() if lang == "zh" else catalog_total_text_en())
        )
        path = os.path.join(out_dir(lang, "games"), "g-%s.html" % g["id"])
        changed = write_page(path, doc)
        out_files.append(path)
        entries.append((self_url, changed))

    # Prune pages for entries that left the catalogue (non-game purge, dedup,
    # dead links). Without this the CDN keeps serving orphan detail pages that
    # nothing links to but crawlers still find -- sitemap said 613 while the
    # folder held 644. ZH keeps only the current core set, so a game demoted out
    # of the core loses its twin instead of orphaning it.
    keep = {"g-%s.html" % g["id"] for g in games
            if lang == "en" or not ZH_TWINS_CORE_ONLY or str(g["id"]) in core_ids}
    removed = 0
    d = out_dir(lang, "games")
    if os.path.isdir(d):
        for fn in os.listdir(d):
            if fn.startswith("g-") and fn.endswith(".html") and fn not in keep:
                os.remove(os.path.join(d, fn))
                removed += 1
    if removed:
        print("  pruned %d orphan detail page(s) in %s/" % (removed, "zh/games" if lang == "zh" else "games"))
    return entries

# ---------- robots / sitemap ----------
def robots():
    """robots.txt is a generated file: the rules belong here, not in an editor session on
    the checkout — a hand-written rule would be wiped by the next seo.py run."""
    groups = [
        ("*", ["/api/", "/*?g="]),
        ("GPTBot", ["/api/", "/*?g="]),
        ("OAI-SearchBot", ["/api/", "/*?g="]),
        ("PerplexityBot", ["/api/", "/*?g="]),
        ("ClaudeBot", ["/api/", "/*?g="]),
    ]
    out = []
    for ua, dis in groups:
        out.append("User-agent: %s\nAllow: /" % ua)
        out += ["Disallow: %s" % d for d in dis]
        out.append("")
    txt = ("# PLAYVERSE — a game directory wants to be read. Everything is crawlable except\n"
           "# non-page endpoints:\n"
           "#   /api/*         anonymous analytics collector\n"
           "#   /*?g=<id>      SPA play deep link: same 200 shell as / and canonical /, not a page\n"
           "# Note: /embed/* is intentionally NOT disallowed so Googlebot can read its\n"
           "# X-Robots-Tag: noindex, nofollow response header.\n\n"
           + "\n".join(out).rstrip() + "\n\nSitemap: %s/sitemap.xml\n" % SITE)
    # Google-Extended opts out of Gemini training while staying in normal search.
    txt += "\nUser-agent: Google-Extended\nDisallow: /\n"
    open(os.path.join(ROOT, "robots.txt"), "w", encoding="utf-8").write(txt)
    print("  robots.txt generated")

_NS = "{http://www.sitemaps.org/schemas/sitemap/0.9}"

def _old_lastmod():
    """Previous sitemap url -> date, read before regeneration so unchanged
    pages keep their old date instead of a fake fresh one."""
    p = os.path.join(ROOT, "sitemap.xml")
    if not os.path.exists(p):
        return {}
    try:
        import xml.etree.ElementTree as ET
        return {u.findtext(_NS + "loc"): (u.findtext(_NS + "lastmod") or "")[:10]
                for u in ET.parse(p).getroot() if u.findtext(_NS + "loc")}
    except Exception:
        return {}

def sitemap(entries, home_changed):
    # entries: ordered [(url, changed)]: EN cats, EN core games, EN long tail,
    # ZH cats, ZH core games. Homepage first.
    old = _old_lastmod()
    lines = ['<?xml version="1.0" encoding="UTF-8"?>',
             '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    home_mod = TODAY if home_changed else (old.get(SITE + "/") or TODAY)
    lines.append('<url><loc>%s/</loc><lastmod>%s</lastmod><changefreq>daily</changefreq><priority>1.0</priority></url>' % (SITE, home_mod))
    for url, changed in entries:
        mod = TODAY if changed else (old.get(url) or TODAY)
        prio = "0.8" if "/category/" in url else "0.6"
        lines.append('<url><loc>%s</loc><lastmod>%s</lastmod><changefreq>weekly</changefreq><priority>%s</priority></url>' % (esc(url), mod, prio))
    lines.append('</urlset>')
    n = len(entries) + 1
    if n > 50000:
        print("FAIL: sitemap would hold %d urls (limit 50,000)" % n)
        sys.exit(1)
    open(os.path.join(ROOT, "sitemap.xml"), "w", encoding="utf-8").write("\n".join(lines))
    print("  sitemap.xml generated with %d urls" % n)
    return n

# ---------- inject into index.html ----------
def inject_index(games, top):
    """Homepage JSON-LD + crawlable link list.

    index.html is the English surface (lang="en", hreflang x-default), so this block
    must be English too — the previous Chinese copy made an English page advertise
    "动作冒险 Three.js 小游戏", which reads as a mismatch to Google and to a visitor who
    does not read Chinese. Chinese entry points live under /zh/ and as ?lang=zh.
    """
    path = os.path.join(ROOT, "index.html")
    s = open(path, encoding="utf-8").read()
    c = COPY["en"]

    # JSON-LD WebSite + ItemList of top games
    items = []
    for i, g in enumerate(top[:30], 1):
        gcover = cover_url(g)
        items.append({"@type": "ListItem", "position": i, "name": g["name"],
                      "url": game_url(g), "image": gcover})
    ld = [
        {"@context": "https://schema.org", "@type": "WebSite",
         "name": "PLAYVERSE — Three.js Games", "alternateName": "threejsgame.com",
         "url": SITE + "/", "description": c["home_desc"],
         "inLanguage": ["en", "zh-CN"],
         "potentialAction": {"@type": "SearchAction",
             "target": {"@type": "EntryPoint", "urlTemplate": SITE + "/?s={search_term_string}"},
             "query-input": "required name=search_term_string"}},
        {"@context": "https://schema.org", "@type": "ItemList",
         "name": c["home_list"], "numberOfItems": len(items), "itemListElement": items},
    ]
    block = "\n".join('<script type="application/ld+json">%s</script>' % json.dumps(x, ensure_ascii=False) for x in ld)
    s = re.sub(r"(<!-- SEO:JSONLD:START -->).*?(<!-- SEO:JSONLD:END -->)",
               lambda m: m.group(1) + "\n" + block + "\n" + m.group(2), s, flags=re.S)

    # crawlable static index: link to category pages + top game pages
    idx = []
    for cat, slug in CAT_SLUG.items():
        # "Others Three.js Games" reads like a fallback; the genre is a catch-all shelf
        label = "More" if cat == "其他" else CAT_EN[cat]
        idx.append('<li><a href="/category/%s">%s</a></li>' % (slug, esc(c["home_cat"] % label)))
    for g in sorted(games, key=lambda x: -x["stars"])[:150]:
        idx.append('<li><a href="/games/g-%s">%s</a> — %s</li>' % (
            g["id"], esc(g["name"]), esc(en_desc_of(g))[:90]))
    idxblock = "<ul>" + "".join(idx) + "</ul>"
    s = re.sub(r"(<!-- SEO:INDEX:START -->).*?(<!-- SEO:INDEX:END -->)",
               lambda m: m.group(1) + "\n" + idxblock + "\n" + m.group(2), s, flags=re.S)

    changed = s != open(path, encoding="utf-8").read()
    if changed:
        open(path, "w", encoding="utf-8").write(s)
    print("  index.html structured data + game index %s" % ("injected" if changed else "unchanged"))
    return changed

def check_en_ascii(files):
    """The one guard that protects the English index: fail loudly if any CJK
    survives in a generated English page. URL-valued attributes and absolute /
    root-relative links are stripped first — they are machine text, not
    rendered copy — and the Chinese tree is never passed in here."""
    bad = []
    for p in files:
        s = open(p, encoding="utf-8").read()
        s = re.sub(r'(?:href|src|item)="[^"]*"', "", s)
        s = re.sub(r"https?://[^\"\\ <]+", "", s)
        if CJK_RE.search(s):
            bad.append(os.path.relpath(p, ROOT))
    if bad:
        print("FAIL: CJK leaked into %d generated English page(s):" % len(bad))
        for b in bad[:20]:
            print("   -", b)
        sys.exit(1)
    print("  check: %d English pages, zero CJK" % len(files))

def check_home_ascii():
    """index.html keeps a couple of deliberate CJK strings (the 中文 button, the 全部
    sentinel values the data uses as category keys), so only the regions injected here
    are asserted English — that is the part that used to be a Chinese link wall."""
    path = os.path.join(ROOT, "index.html")
    s = open(path, encoding="utf-8").read()
    chunks = re.findall(r"<!-- SEO:(?:JSONLD|INDEX):START -->(.*?)<!-- SEO:(?:JSONLD|INDEX):END -->", s, re.S)
    leaked = sum(len(CJK_RE.findall(re.sub(r'(?:href|src|item)="[^"]*"', "", c))) for c in chunks)
    if leaked:
        print("FAIL: %d CJK fragment(s) left in the injected homepage SEO blocks" % leaked)
        sys.exit(1)
    print("  check: homepage SEO blocks (%d) are English" % len(chunks))

def check_alternates(paths):
    """An hreflang alternate must resolve to a generated file, or the pair is a
    404 signal — drop it instead of emitting it."""
    missing = sorted({p for p in paths if not os.path.exists(p)})
    if missing:
        print("FAIL: %d hreflang alternate target file(s) do not exist:" % len(missing))
        for m in missing[:20]:
            print("   -", os.path.relpath(m, ROOT))
        sys.exit(1)
    print("  check: %d hreflang alternates, every target exists" % len(paths))

def main():
    ap = argparse.ArgumentParser(description="Generate bilingual SEO pages for threejsgame.com")
    ap.add_argument("--lang", choices=("en", "zh", "all"), default="all",
                    help="render English, Chinese or both (default: both)")
    ap.add_argument("--limit", type=int, default=None,
                    help="smoke run: first N detail pages only; skips assets and index injection")
    args = ap.parse_args()
    langs = ("en", "zh") if args.lang == "all" else (args.lang,)

    games = load_games()
    print("Loaded %d games" % len(games))
    if args.limit is None:
        for lg in langs:
            make_og_cover(lg)
        make_favicon()
    robots()

    top_all = page_candidates(games)
    core_ids = {str(g["id"]) for g in top_all[:CORE_N]}
    pages = top_all[:args.limit] if args.limit else top_all
    zh_pages = [g for g in pages if str(g["id"]) in core_ids] if "zh" in langs else []
    zh_page_ids = {str(g["id"]) for g in zh_pages}

    # The exact url set this run writes. hreflang twins are announced only for
    # urls here or already on disk, so no alternate ever points at a 404.
    planned_urls = set()
    for lang in langs:
        for slug in CAT_SLUG.values():
            planned_urls.add(cat_url(slug, lang))
        for g in (pages if lang == "en" else zh_pages):
            planned_urls.add(game_url(g, lang))

    alts, en_files = [], []
    entries, counts = [], {}
    for lang in ("en", "zh"):
        if lang not in langs:
            continue
        files = []
        entries += category_pages(games, lang, zh_page_ids, planned_urls, alts, files)
        entries += game_pages(games, lang, pages, core_ids, zh_page_ids, planned_urls, alts, files)
        counts[lang] = len(files)
        if lang == "en":
            en_files = files

    home_changed = inject_index(games, top_all) if args.limit is None else False
    n_sitemap = sitemap(entries, home_changed)
    check_alternates(alts)
    if en_files:
        check_en_ascii(en_files)
        check_home_ascii()
    en_cats = len([u for u, _ in entries if "/category/" in u and not u.startswith(SITE + "/zh/")]) if "en" in langs else 0
    print("SEO generation complete. en pages: %d (%d games + %d categories), zh pages: %d, sitemap entries: %d"
          % (counts.get("en", 0), counts.get("en", 0) - en_cats, en_cats, counts.get("zh", 0), n_sitemap))

if __name__ == "__main__":
    main()
