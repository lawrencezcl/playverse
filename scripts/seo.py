#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Generate SEO assets for threejsgame.com.

Produces:
  - assets/og-cover.png       1200x630 social share image
  - assets/favicon.svg
  - robots.txt
  - sitemap.xml               homepage + category pages + top game detail pages
  - category/<slug>.html      12 crawlable category landing pages
  - games/g-<id>.html         200 top-game detail pages with JSON-LD VideoGame
  - injects JSON-LD ItemList + crawlable game index into index.html markers

Idempotent: safe to re-run.
"""
import json, os, re, html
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
    "休闲街机": "Casual & Arcade", "模拟经营": "Simulation", "3D": "3D Games",
    "多人在线": "Multiplayer", "儿童教育": "Kids & Education", "其他": "Others",
}

def esc(s):
    return html.escape(str(s or ""), quote=True)

def cover_url(g):
    return (SITE + "/assets/covers/" + g["cover"]) if g.get("cover") else (SITE + "/assets/og-cover.png")

def cover_src(g):
    """Root-relative path for <img src> so it works locally and on any host."""
    return ("/assets/covers/" + g["cover"]) if g.get("cover") else "/assets/og-cover.png"

def game_url(g):
    # Cloudflare Pages serves /games/g-<id> from games/g-<id>.html and 308-redirects the .html form.
    # Use extensionless canonical URLs everywhere for clean, non-duplicated indexing.
    return SITE + "/games/g-%s" % g["id"]

def cat_url(slug):
    return SITE + "/category/%s" % slug

def stars_fmt(n):
    return (("%.1fk" % (n / 1000)).replace(".0k", "k")) if n >= 1000 else str(n)

def desc_of(g):
    d = (g.get("desc") or "").strip()
    if len(d) < 12:
        d = "%s 是一款%s的开源 %s 小游戏，可在浏览器直接游玩。" % (g["name"], g["category"], g["engine"])
    return d[:200]

def catalog_total():
    """Real catalogue size — page copy must never claim more than this."""
    try:
        return int(json.load(open(os.path.join(DATA, "clean.stats.json"), encoding="utf-8"))["output"])
    except Exception:
        return None

def catalog_total_text():
    n = catalog_total()
    return ("{:,} 款".format(n)) if n else "开源"

def load_games():
    games = json.load(open(os.path.join(DATA, "games.json"), encoding="utf-8"))
    # build.py embeds covers into games.js only; map them here too so SEO pages use real screenshots
    cpath = os.path.join(DATA, "covers.json")
    if os.path.exists(cpath):
        cmap = json.load(open(cpath, encoding="utf-8"))
        for g in games:
            g["cover"] = cmap.get(str(g["id"]), "")
    return games

# ---------- OG cover (PNG) ----------
def make_og_cover():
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
    d.rounded_rectangle([70, 90, 470, 140], radius=25, fill=(124, 92, 255))
    d.text((92, 98), "PLAYVERSE", font=font(30, True), fill=(255, 255, 255))
    d.text((72, 190), "Three.js Games", font=font(84, True), fill=(255, 255, 255))
    d.text((72, 300), catalog_total_text() + "免费开源浏览器小游戏", font=font(40), fill=(220, 226, 245))
    d.text((72, 370), "即点即玩  ·  按类型精选  ·  可看源码", font=font(30), fill=accent)
    d.rounded_rectangle([72, 470, 360, 540], radius=30, fill=accent)
    d.text((120, 486), "立即探索 →", font=font(34, True), fill=(10, 10, 18))
    d.text((72, 566), "threejsgame.com", font=font(26), fill=(150, 158, 190))
    img.save(os.path.join(ASSETS, "og-cover.png"), "PNG", optimize=True)
    print("  og-cover.png generated")

def make_favicon():
    svg = '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#7c5cff"/><stop offset="1" stop-color="#00e0c6"/></linearGradient></defs>
<rect width="64" height="64" rx="14" fill="#0a0a12"/>
<rect x="4" y="4" width="56" height="56" rx="12" fill="url(#g)"/>
<path d="M24 18 L46 32 L24 46 Z" fill="#fff"/>
</svg>'''
    open(os.path.join(ASSETS, "favicon.svg"), "w", encoding="utf-8").write(svg)
    print("  favicon.svg generated")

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

def category_pages(games):
    _write_css("category.css", CAT_CSS)
    os.makedirs(os.path.join(ROOT, "category"), exist_ok=True)
    by_cat = {}
    for g in games:
        by_cat.setdefault(g["category"], []).append(g)
    urls = []
    for cat, slug in CAT_SLUG.items():
        items = sorted(by_cat.get(cat, []), key=lambda x: -x["stars"])[:120]
        if not items:
            continue
        cards = []
        for g in items:
            cards.append(
                '<a class="card" href="%s"><img class="cov" src="%s" alt="%s 游戏截图" loading="lazy"/>'
                '<div class="body"><h3>%s</h3><p>%s</p><div class="meta">★ %s · %s · 免费在线玩</div></div></a>'
                % (game_url(g), cover_src(g), esc(g["name"]), esc(g["name"]), esc(desc_of(g)), stars_fmt(g["stars"]), esc(g["engine"]))
            )
        title = "%s Three.js 小游戏 - 免费在线玩 | threejsgame.com" % cat
        description = "精选 %d 款免费开源%s Three.js / JavaScript 浏览器小游戏，即点即玩、可看源码。" % (len(by_cat[cat]), cat)
        doc = """<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>%s</title><meta name="description" content="%s"/>
<meta name="robots" content="index,follow"/><link rel="canonical" href="%s"/>
<meta property="og:type" content="website"/><meta property="og:title" content="%s"/>
<meta property="og:description" content="%s"/><meta property="og:image" content="%s/assets/og-cover.png"/>
<meta property="og:url" content="%s"/>
<link rel="icon" type="image/svg+xml" href="/assets/favicon.svg"/>
<script type="application/ld+json">%s</script>
<link rel="stylesheet" href="/assets/category.css?v=20261216"/></head><body>
<header><div class="wrap"><a class="brand" href="/">PLAY<b>VERSE</b><small>threejsgame.com</small></a></div></header>
<div class="hero"><div class="wrap"><div class="crumb"><a href="/">首页</a> / %s</div>
<h1>%s 小游戏</h1><p class="desc">%s 共收录 <b>%d</b> 款开源游戏。点击任意游戏查看介绍并直接在线游玩。</p></div></div>
<div class="wrap"><div class="grid">%s</div></div>
<footer><div class="wrap">© threejsgame.com · 游戏版权归各自作者所有 · 开源项目导航站</div></footer>
</body></html>""" % (
            esc(title), esc(description), cat_url(slug), esc(title), esc(description), SITE, cat_url(slug),
            json.dumps({"@context": "https://schema.org", "@type": "CollectionPage", "name": title,
                        "description": description, "url": cat_url(slug),
                        "numberOfItems": len(items)}, ensure_ascii=False),
            esc(cat), esc(cat), esc(description), len(items), "".join(cards)
        )
        path = os.path.join(ROOT, "category", slug + ".html")
        open(path, "w", encoding="utf-8").write(doc)
        urls.append((cat_url(slug), TODAY))
    return urls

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
}

def game_pages(games, top_n=600):
    _write_css("detail.css", GAME_CSS)
    os.makedirs(os.path.join(ROOT, "games"), exist_ok=True)
    top = sorted(games, key=lambda x: -x["stars"])[:top_n]
    top_by_cat = {}
    for _g in top:
        top_by_cat.setdefault(_g["category"], []).append(_g)
    urls = []
    for g in top:
        name = g["name"]
        title = "%s - 免费在线玩 | threejsgame.com" % name
        _d0 = g.get("curated_desc") or desc_of(g)
        description = "%s %s 分类，%s 引擎，GitHub %s 星标，开源免费，浏览器即点即玩。" % (
            _d0, g["category"], g["engine"], stars_fmt(g["stars"]))
        # R-01: always route in-site first (iframe or handoff), never jump straight out.
        play_btn = '<a class="btn btn-play" href="%s/?g=%s">▶ 在站内开始游戏</a>' % (SITE, g["id"])
        tags = '<span>%s</span><span>%s</span><span>%s</span>%s' % (
            esc(g["category"]), esc(g["engine"]), esc(g["language"] or "JavaScript"),
            ('<span>%s</span>' % esc(g["license"])) if g.get("license") and g["license"] != "NOASSERTION" else "")
        ld = {
            "@context": "https://schema.org", "@type": "VideoGame",
            "name": name, "description": desc_of(g), "image": cover_url(g),
            "url": game_url(g), "applicationCategory": "GameApplication",
            "operatingSystem": "Web Browser", "inLanguage": "zh-CN",
            "genre": g["category"], "author": {"@type": "Person", "name": g["owner"]},
            "offers": {"@type": "Offer", "price": "0", "priceCurrency": "USD"},
        }
        # ---- FEAT-04: page-specific guide (no two pages share the same copy) ----
        _tip, _who = CAT_TIPS.get(g["category"], CAT_TIPS["其他"])
        _tier = ("GitHub 千星级别的人气项目" if g["stars"] >= 1000 else
                 "社区口碑不错的项目" if g["stars"] >= 200 else
                 "持续有人关注的中小项目" if g["stars"] >= 50 else
                 "小众但完整的独立作品")
        _lic = g["license"] if g.get("license") and g["license"] != "NOASSERTION" else "开源许可"
        _lang = g["language"] or "JavaScript"
        _mode = ("允许被 iframe 嵌入，点「在站内开始游戏」可以直接在站内试玩" if g.get("embed")
                 else "不允许被 iframe 嵌入，点「在站内开始游戏」会先进入本站中转页，再前往作者网站游玩")
        _sibs = [x for x in top_by_cat.get(g["category"], []) if x["id"] != g["id"]][:3]
        _sib_html = ("<ul>" + "".join(
            '<li><a href="/games/g-%s">%s</a> · ★ %s</li>' % (x["id"], esc(x["name"]), stars_fmt(x["stars"]))
            for x in _sibs) + "</ul>") if _sibs else ""
        guide = ('<section class="guide">'
                 '<h2>玩法速览</h2>'
                 '<p>《%s》是一款%s类型的浏览器游戏，使用 %s 编写，代码以 %s 发布，作者是 %s。%s</p>'
                 '<h2>适合谁玩</h2>'
                 '<p>目前 GitHub 星标 %s、Fork %s，最近更新于 %s，属于%s。%s</p>'
                 '<h2>怎么玩</h2>'
                 '<p>这款游戏%s。想先看源码再决定，可以点上方「查看开源源码」进入作者仓库。</p>'
                 '<h2>同类推荐</h2>%s</section>') % (
            esc(name), esc(g["category"]), esc(_lang), esc(_lic), esc(g["owner"]), esc(_tip),
            stars_fmt(g["stars"]), stars_fmt(g["forks"]), esc(g.get("updated") or "—"), _tier, esc(_who),
            _mode, _sib_html)
        doc = """<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>%s</title><meta name="description" content="%s"/>
<meta name="robots" content="index,follow,max-image-preview:large"/>
<link rel="canonical" href="%s"/>
<meta property="og:type" content="website"/><meta property="og:title" content="%s"/>
<meta property="og:description" content="%s"/><meta property="og:image" content="%s"/>
<meta property="og:url" content="%s"/>
<meta name="twitter:card" content="summary_large_image"/><meta name="twitter:title" content="%s"/>
<meta name="twitter:image" content="%s"/>
<link rel="icon" type="image/svg+xml" href="/assets/favicon.svg"/>
<script type="application/ld+json">%s</script>
<script type="application/ld+json">%s</script>
<link rel="stylesheet" href="/assets/detail.css?v=20261216"/></head><body>
<header><div class="wrap"><a class="brand" href="/">PLAY<b>VERSE</b><small>threejsgame.com</small></a></div></header>
<div class="wrap"><div class="crumb"><a href="/">首页</a> / <a href="/category/%s">%s</a> / %s</div>
<img class="cover" src="%s" alt="%s 游戏画面截图" width="960" height="540" fetchpriority="high" decoding="async"/>
<h1>%s</h1><div class="tags">%s</div>
<p class="desc">%s</p>
<div class="stats"><div>★ GitHub 星标<b>%s</b></div><div>🍴 Fork<b>%s</b></div><div>👤 作者<b>%s</b></div><div>🗓 更新<b>%s</b></div></div>
%s
<div class="actions">%s<a class="btn btn-code" href="%s" target="_blank" rel="noopener">‹/› 查看开源源码</a><a class="btn btn-home" href="/">← 浏览更多游戏</a></div>
<p class="note">本页面为开源游戏导航展示，游戏版权归原作者所有。若在线地址失效，可前往源码仓库自行运行。</p>
</div>
<footer><div class="wrap">© threejsgame.com · %s免费开源浏览器小游戏 · 即点即玩</div></footer>
</body></html>""" % (
            esc(title), esc(description), game_url(g), esc(title), esc(description), cover_url(g), game_url(g),
            esc(title), cover_url(g), json.dumps(ld, ensure_ascii=False),
            json.dumps({"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
                {"@type": "ListItem", "position": 1, "name": "首页", "item": SITE + "/"},
                {"@type": "ListItem", "position": 2, "name": g["category"], "item": cat_url(CAT_SLUG.get(g["category"], "others"))},
                {"@type": "ListItem", "position": 3, "name": name, "item": game_url(g)},
            ]}, ensure_ascii=False),
            CAT_SLUG.get(g["category"], "others"), esc(g["category"]), esc(name),
            cover_src(g), esc(name), esc(name), tags, esc(desc_of(g)),
            stars_fmt(g["stars"]), stars_fmt(g["forks"]), esc(g["owner"]), esc(g.get("updated") or "—"),
            guide,
            play_btn, esc(g["repoUrl"]), catalog_total_text()
        )
        open(os.path.join(ROOT, "games", "g-%s.html" % g["id"]), "w", encoding="utf-8").write(doc)
        urls.append((game_url(g), TODAY))

    # Prune pages for entries that left the catalogue (non-game purge, dedup,
    # dead links). Without this the CDN keeps serving orphan detail pages that
    # nothing links to but crawlers still find -- sitemap said 613 while the
    # folder held 644.
    keep = {"g-%s.html" % g["id"] for g in games}
    removed = 0
    for fn in os.listdir(os.path.join(ROOT, "games")):
        if fn.startswith("g-") and fn.endswith(".html") and fn not in keep:
            os.remove(os.path.join(ROOT, "games", fn))
            removed += 1
    if removed:
        print("  pruned %d orphan detail page(s)" % removed)
    return urls, top

# ---------- robots / sitemap ----------
def robots():
    txt = """User-agent: *
Allow: /

# Disallow nothing essential; site is fully crawlable
Sitemap: %s/sitemap.xml
""" % SITE
    open(os.path.join(ROOT, "robots.txt"), "w", encoding="utf-8").write(txt)
    print("  robots.txt generated")

def sitemap(urls):
    lines = ['<?xml version="1.0" encoding="UTF-8"?>',
             '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    lines.append('<url><loc>%s/</loc><lastmod>%s</lastmod><changefreq>daily</changefreq><priority>1.0</priority></url>' % (SITE, TODAY))
    for url, mod in urls:
        prio = "0.8" if "/category/" in url else "0.6"
        lines.append('<url><loc>%s</loc><lastmod>%s</lastmod><changefreq>weekly</changefreq><priority>%s</priority></url>' % (esc(url), mod, prio))
    lines.append('</urlset>')
    open(os.path.join(ROOT, "sitemap.xml"), "w", encoding="utf-8").write("\n".join(lines))
    print("  sitemap.xml generated with %d urls" % (len(urls) + 1))

# ---------- inject into index.html ----------
def inject_index(games, top):
    path = os.path.join(ROOT, "index.html")
    s = open(path, encoding="utf-8").read()

    # JSON-LD WebSite + ItemList of top games
    items = []
    for i, g in enumerate(top[:30], 1):
        gcover = (SITE + "/assets/covers/" + g["cover"]) if g.get("cover") else (SITE + "/assets/og-cover.png")
        items.append({"@type": "ListItem", "position": i, "name": g["name"],
                      "url": game_url(g), "image": gcover})
    ld = [
        {"@context": "https://schema.org", "@type": "WebSite",
         "name": "PLAYVERSE — Three.js Games", "alternateName": "threejsgame.com",
         "url": SITE + "/", "description": "免费开源 Three.js / JavaScript / HTML5 浏览器小游戏聚合站",
         "inLanguage": "zh-CN",
         "potentialAction": {"@type": "SearchAction",
             "target": {"@type": "EntryPoint", "urlTemplate": SITE + "/?s={search_term_string}"},
             "query-input": "required name=search_term_string"}},
        {"@context": "https://schema.org", "@type": "ItemList",
         "name": "热门 Three.js 小游戏", "numberOfItems": len(items), "itemListElement": items},
    ]
    block = "\n".join('<script type="application/ld+json">%s</script>' % json.dumps(x, ensure_ascii=False) for x in ld)
    s = re.sub(r"(<!-- SEO:JSONLD:START -->).*?(<!-- SEO:JSONLD:END -->)",
               lambda m: m.group(1) + "\n" + block + "\n" + m.group(2), s, flags=re.S)

    # crawlable static index: link to category pages + top game pages
    idx = []
    for cat, slug in CAT_SLUG.items():
        idx.append('<li><a href="/category/%s">%s Three.js 小游戏</a></li>' % (slug, esc(cat)))
    for g in sorted(games, key=lambda x: -x["stars"])[:150]:
        idx.append('<li><a href="/games/g-%s">%s</a> — %s</li>' % (
            g["id"], esc(g["name"]), esc(desc_of(g))[:90]))
    idxblock = "<ul>" + "".join(idx) + "</ul>"
    s = re.sub(r"(<!-- SEO:INDEX:START -->).*?(<!-- SEO:INDEX:END -->)",
               lambda m: m.group(1) + "\n" + idxblock + "\n" + m.group(2), s, flags=re.S)

    open(path, "w", encoding="utf-8").write(s)
    print("  index.html structured data + game index injected")

def main():
    games = load_games()
    print("Loaded %d games" % len(games))
    make_og_cover()
    make_favicon()
    robots()
    cat_urls = category_pages(games)
    game_urls, top = game_pages(games, top_n=600)
    sitemap(cat_urls + game_urls)
    inject_index(games, top)
    print("SEO generation complete.")

if __name__ == "__main__":
    main()
