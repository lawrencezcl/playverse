#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Data quality pipeline (R-04 / R-05 / R-08).

Reads data/games.json (the refined catalog) and produces a de-duplicated,
quality-graded, two-tier site bundle:

  data/games.js        -> window.GAMES_DATA   (CORE: premium playable, first paint)
  data/games-extra.js  -> window.GAMES_EXTRA  (EXTRA: rest of the clean catalog, lazy loaded)
  data/games.json      -> rewritten clean full catalog (source of truth for rebuilds)
  data/summary.json    -> refreshed statistics incl. quality tiers
  data/clean.stats.json-> audit log of what was removed / reclassified

Design goals (from PM report 司南 2026-12-13):
  * R-04 de-duplicate by normalized name (727 groups / 3760 rows)
  * R-05 retire dead playUrls (repo / video / package-manager links -> source only)
  * R-08 rebalance categories (shrink the oversized "其他" bucket)
  * R-07 first paint < 1MB: only CORE ships in the initial bundle

The pipeline is idempotent: running it twice on its own output is stable.
"""
import json, os, re, collections, shutil
from datetime import datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
SRC = os.path.join(DATA, "games.json")
# Pre-filter backup keeps the ORIGINAL full-field records. Always read from it
# so re-running this pipeline is idempotent (the cleaned games.json is slim).
BAK = os.path.join(DATA, "games.prefilter.bak.json")
COVERS = os.path.join(DATA, "covers.json")

# --- hosts that are NOT a playable game (repo / video / package registry) ---
BAD_HOST_TOKENS = (
    "github.com", "gitlab.com", "bitbucket.org", "npmjs", "youtube", "youtu.be",
    "play.google.com", "google.com/play", "nuget.org", "crates.io", "pypi.org",
    "github.io/blob", "/blob/", "/tree/", "/releases", "/issues", "/wiki",
)

# --- strong non-game signals ---
BAD_NAME_KW = (
    "template", "example", "tutorial", "boilerplate", "scaffold", "starter-kit",
    "phaser-examples", "gamedev-template", "awesome-", "curated-list", "cheat-sheet",
    "syllabus", "course", "sdk", "api-wrapper", "documentation",
)
ENGINE_NAMES = {
    "pixijs", "pixi", "phaser", "phaser3", "phaser-js", "babylon.js", "babylonjs",
    "three.js", "threejs", "cocos2d", "cocos2d-x", "cocos-creator", "godot",
    "godot-engine", "construct", "construct3", "libgdx", "playcanvas", "egret",
    "layaair", "defold", "flashdevelop", "gamedev", "game-engine", "engine",
    "framework", "openfl", "heaps", "haxeflixel", "gideros", "unity", "unreal",
    "gamemaker", "awesome-gamedev",
}
GAME_POSITIVE = re.compile(
    r"\b(a |fun |simple |classic |browser |little |small |mini )?game\b|playable|"
    r"play (it|online|here|in your browser)|小游戏|game where you", re.I)

# --- R-01: hosts that are generally iframe-friendly (heuristic whitelist) ---
#     Matching these -> candidate for in-site iframe play; everything else
#     falls back to the interstitial "即将前往" page. Conservative by design:
#     the front-end still needs a load-timeout fallback because X-Frame-Options
#     cannot be read cross-origin.
EMBED_HOST_SUFFIXES = (
    "github.io", "glitch.me", "netlify.app", "pages.dev", "vercel.app",
    "codepen.io", "jsfiddle.net", "jsdelivr.net", "raw.githack.com",
    "itch.io", "playcanvas.com", "gamemaker.io", "scratch.mit.edu",
    "puzzlescript.net", "js13kgames.com", "kongregate.com",
)

# --- real per-host iframe verdicts (scripts/probe_embed.py) ---
# Missing file is fine: the pipeline falls back to the whitelist above, so a
# rebuild never depends on the network.
# --- curated non-game list (scripts/audit_non_game.py) ----------------------
# The regex rules cannot tell "a game built with Phaser" from "a Phaser starter
# template"; both say "framework". So the final call for anything judged by
# description lives in a reviewable JSON file instead of a regex: every entry in
# it was looked at by a human (reason included) and is dropped from the site.
NON_GAME_PATH = os.path.join(DATA, "non_game_ids.json")
NON_GAME_IDS = {}
if os.path.exists(NON_GAME_PATH):
    try:
        NON_GAME_IDS = json.load(open(NON_GAME_PATH, encoding="utf-8"))
    except Exception:
        NON_GAME_IDS = {}

PROBE_PATH = os.path.join(DATA, "embed_probe.json")
EMBED_PROBE = {}
if os.path.exists(PROBE_PATH):
    try:
        EMBED_PROBE = json.load(open(PROBE_PATH, encoding="utf-8"))
    except Exception:
        EMBED_PROBE = {}

# --- https iframe hardening (2026-12-17 traffic review) ---
# threejsgame.com ships CSP `frame-src https:`, and browsers treat an http://
# iframe on an https:// page as blockable mixed content. An embed=1 game whose
# playUrl is http:// therefore can never render in the player. Worse, Chrome
# still fires iframe.load on the CSP-blocked frame, so the site recorded a fake
# play_start for a blank box (reproduced live on 48744267 FXGLGames).
#  * every embeddable http:// playUrl is upgraded to https:// (same host/path);
#  * a URL that https-serves but redirects through an http:// hop (browser
#    blocks the hop and the player waits 8s for iframe_timeout) is pinned to
#    the final https URL from embed_probe.json. 13899796 (micropolisJS) is the
#    exact game a real SG visitor hit in the 2026-12-16 traffic review.
PLAY_URL_OVERRIDES = {
    "13899796": "https://www.graememcc.co.uk/micropolisJS/",
}

# --- category rebalance: pull obvious items out of "其他" into existing buckets ---
#    (ordered; first match wins). Targets are existing CAT_META buckets in app.js.
REBALANCE_RULES = [
    ("解谜益智", r"puzzle|wordle|crossword|sudoku|maze|riddle|trivia|数独|字谜|解谜|迷宫"),
    ("策略战棋", r"chess|card|poker|solitaire|tower.?defen|strategy|rts|棋盘|国际象棋|卡牌|塔防|策略"),
    ("角色扮演", r"rpg|role.?play|visual.?novel|dungeon|adventure|冒险|角色扮演|视觉小说"),
    ("动作冒险", r"platformer|jump.?and.?run|metroid|fighting|platform|横版|跳跃|格斗|动作"),
    ("竞速体育", r"racing|racer|sport|football|basketball|赛车|竞速|体育|球"),
    ("模拟经营", r"simulat|tycoon|management|building|farm|business|模拟|经营|养成|建造"),
    ("休闲街机", r"arcade|casual|clicker|idle|snake|tetris|match.?3|街机|休闲|贪吃蛇|俄罗斯方块"),
    ("射击", r"shooter|fps|space.?shooter|bullet.?hell|射击|飞机|枪战"),
    ("儿童教育", r"educat|kids|children|learn|abc|math|教育|儿童|学习"),
    ("3D", r"\b3d\b|webgl|three.?js|voxel|minecraft|沙盒"),
    ("多人在线", r"multiplayer|mmo|online.?game|多人|联机"),
]
CATS = ["动作冒险", "解谜益智", "策略战棋", "角色扮演", "射击", "竞速体育",
        "休闲街机", "模拟经营", "3D", "多人在线", "儿童教育", "其他"]


def norm_name(s):
    return re.sub(r"[^a-z0-9\u4e00-\u9fa5]", "", (s or "").lower())


def is_bad_play(url):
    if not url:
        return False
    u = url.lower()
    return any(t in u for t in BAD_HOST_TOKENS)


def is_non_game(g):
    name = (g.get("name") or "").strip().lower()
    blob = " ".join([name, g.get("desc") or "", " ".join(g.get("topics") or [])])
    base = re.sub(r"[^a-z0-9-]", "", name)
    if name in ENGINE_NAMES or base in ENGINE_NAMES:
        if not GAME_POSITIVE.search(g.get("desc") or ""):
            return True
    if any(k in name for k in BAD_NAME_KW):
        if not GAME_POSITIVE.search(blob):
            return True
    return False


def is_embeddable(g):
    """R-01: iframe-friendliness, decided by a real HTTP probe when available.

    The previous heuristic was a host whitelist, and it guessed wrong in both
    directions on the live site: warriorjs.com / flexboxfroggy.com send no
    framing headers at all (embeddable) yet were routed to the handoff page,
    while play2048.co sends `frame-ancestors 'self'` (not embeddable at all).
    scripts/probe_embed.py records the actual response headers per host into
    data/embed_probe.json; that verdict wins. Unprobed hosts fall back to the
    static whitelist.
    """
    url = g.get("playUrl") or ""
    if not url:
        return False
    if g.get("_force_embed"):
        return True
    m = re.match(r"https?://([^/]+)", url, re.I)
    if not m:
        return False
    host = m.group(1).lower()
    if host.startswith("www."):
        host = host[4:]

    # Exact host first (also tolerate legacy "www." keys), then walk parent
    # domains (a.b.example.com -> b.example.com -> example.com) instead of
    # scanning the whole probe table per game: 8k hosts x 12k games was O(n*m).
    rec = EMBED_PROBE.get(host) or EMBED_PROBE.get("www." + host)
    if rec is None:
        parts = host.split(".")
        for i in range(1, len(parts) - 1):
            cand = ".".join(parts[i:])
            rec = EMBED_PROBE.get(cand) or EMBED_PROBE.get("www." + cand)
            if rec is not None:
                break
    if rec is not None and rec.get("embed") in (0, 1):
        return rec.get("embed") == 1
    # embed == -1 (probe could not reach the host) or no record: keep the
    # static heuristic rather than demoting a game we simply failed to probe.

    return any(host == s or host.endswith("." + s) for s in EMBED_HOST_SUFFIXES)


def rebalance(g):
    if g.get("category") != "其他":
        return g.get("category"), False
    blob = " ".join([g.get("name") or "", g.get("desc") or "", " ".join(g.get("topics") or [])])
    for cat, pat in REBALANCE_RULES:
        if re.search(pat, blob, re.I):
            return cat, True
    return "其他", False


def quality_rank(g):
    """Higher = better representative / more premium."""
    play = 1 if (g.get("playUrl") and not is_bad_play(g["playUrl"])) else 0
    cover = 1 if g.get("cover") else 0
    return play * 1000000 + cover * 100000 + (g.get("stars") or 0)


def main():
    # Prefer the pristine backup so re-runs are stable and full-field.
    src = BAK if os.path.exists(BAK) else SRC
    games = json.load(open(src, encoding="utf-8"))

    # Inject real gameplay screenshot covers (same source build.py uses).
    cover_map = {}
    if os.path.exists(COVERS):
        cover_map = json.load(open(COVERS, encoding="utf-8"))
    for g in games:
        g["cover"] = cover_map.get(str(g["id"]), "")

    stats = {"input": len(games), "dropped": collections.Counter(),
             "play_retired": 0, "reclassified": 0, "dupe_removed": 0}

    cleaned = []
    for g in games:
        if str(g.get("id")) in NON_GAME_IDS:
            stats["dropped"]["non_game_curated"] += 1
            continue
        if is_non_game(g):
            stats["dropped"]["non_game"] += 1
            continue
        # 0-star with neither playable link nor cover -> no visitor value
        if (g.get("stars") or 0) == 0 and not g.get("playUrl") and not g.get("cover"):
            stats["dropped"]["empty_zero_star"] += 1
            continue
        # retire dead playUrl: keep the entry as "source only"
        if g.get("playUrl") and is_bad_play(g["playUrl"]):
            g["playUrl"] = ""
            g["deadLink"] = True
            stats["play_retired"] += 1
        # https iframe hardening: see PLAY_URL_OVERRIDES comment above
        if str(g.get("id")) in PLAY_URL_OVERRIDES:
            if is_embeddable(g):
                g["_force_embed"] = True
            g["playUrl"] = PLAY_URL_OVERRIDES[str(g.get("id"))]
            stats["play_https_fixed"] = stats.get("play_https_fixed", 0) + 1
        elif g.get("playUrl") and g["playUrl"].lower().startswith("http://") and is_embeddable(g):
            g["playUrl"] = "https://" + g["playUrl"][7:]
            stats["play_https_fixed"] = stats.get("play_https_fixed", 0) + 1
        cat, changed = rebalance(g)
        if changed:
            g["category"] = cat
            stats["reclassified"] += 1
        cleaned.append(g)

    # de-duplicate by normalized name; keep the best representative, merge aliases
    cleaned.sort(key=quality_rank, reverse=True)
    seen = {}
    deduped = []
    for g in cleaned:
        key = norm_name(g.get("name", ""))
        if not key:
            key = "id:" + str(g["id"])
        if key in seen:
            seen[key].setdefault("aliases", []).append(g["fullName"])
            stats["dupe_removed"] += 1
            continue
        seen[key] = g
        deduped.append(g)
    deduped.sort(key=quality_rank, reverse=True)

    # tier split (R-07): CORE = top N playable games (first paint, gzip < 100KB);
    # EXTRA = the rest of the clean catalog (lazy-loaded on demand).
    # A game is "covered in-site" (R-01) if it has a playUrl; embed ones play in
    # iframe, the rest go through the handoff page. Top 600 all have playUrl,
    # comfortably clearing the >=500 coverage target.
    CORE_N = 600
    playable = [g for g in deduped if g.get("playUrl")]
    rest = [g for g in deduped if not g.get("playUrl")]
    core = playable[:CORE_N]
    extra = playable[CORE_N:] + rest

    # R-10: curated差异化 description for Top 300 (unique selling point + how-to).
    # Built from real fields so each is unique; long tail keeps template desc.
    def curated(g):
        bits = []
        cat = g.get("category") or "趣味"
        eng = g.get("engine") or "网页"
        if g.get("topics"):
            tags = "、".join([t for t in g["topics"][:3] if t and len(t) < 20])
            if tags:
                bits.append("围绕「" + tags + "」主题")
        bits.append("用" + eng + "打造的" + cat + "作品")
        if (g.get("stars") or 0) >= 1000:
            bits.append("在开源社区收获超过 " + stars_k(g.get("stars")) + " 星标")
        head = "《" + (g.get("name") or "这款游戏") + "》是一款" + "，".join(bits) + "。"
        if g.get("desc"):
            d = re.sub(r"\s+", " ", g["desc"]).strip()[:70]
            head += d + ("…" if len(g["desc"]) > 70 else "。")
        head += "点击即可在站内试玩，喜欢就收藏，下次一键回来接着玩。"
        return head

    def stars_k(n):
        n = n or 0
        return (str(round(n / 1000)) + "k") if n >= 1000 else str(n)

    for i, g in enumerate(core[:300]):
        g["curated_desc"] = curated(g)

    # slim payload: drop null-ish / verbose fields to keep first paint small.
    # core is capped at CORE_N entries and desc is truncated so games.js stays
    # under the 100KB gzip budget (R-07); full desc remains available for the
    # long tail via the lazy extra bundle.
    DESC_CAP = 130
    def slim(g, core_mode=False):
        out = {k: g[k] for k in ("id", "name", "fullName", "owner", "desc", "homepage",
                                 "repoUrl", "playUrl", "stars", "forks", "language",
                                 "topics", "license", "updated", "category", "engine", "cover")
               if k in g}
        if core_mode and isinstance(out.get("desc"), str) and len(out["desc"]) > DESC_CAP:
            out["desc"] = out["desc"][:DESC_CAP].rstrip() + "…"
        # trim noisy long tail fields
        if isinstance(out.get("topics"), list):
            out["topics"] = out["topics"][:4]
        if out.get("license") in (None, "", "NOASSERTION"):
            out.pop("license", None)
        if g.get("deadLink"):
            out["deadLink"] = True
        if g.get("aliases"):
            out["aliases"] = g["aliases"][:6]
        if is_embeddable(g):
            out["embed"] = 1
        if g.get("curated_desc"):
            out["curated_desc"] = g["curated_desc"]
        return out

    core_s = [slim(g, core_mode=True) for g in core]
    extra_s = [slim(g) for g in extra]

    # write bundles
    # whole-catalog counters for the hero stats (core only holds CORE_N entries, but the
    # headline numbers must describe the real catalog, not the first-paint slice)
    total_all = len(deduped)
    playable_all = sum(1 for g in deduped if g.get("playUrl"))

    with open(os.path.join(DATA, "games.js"), "w", encoding="utf-8") as f:
        f.write("/* Core catalog (R-04/R-05/R-07) — generated by scripts/clean_data.py. */\n")
        f.write("window.__TOTAL__ = %d;\n" % total_all)
        f.write("window.__PLAYABLE__ = %d;\n" % playable_all)
        f.write("window.__CATS__ = %d;\n" % len(set(g.get("category") for g in deduped)))
        # Whole-catalogue per-category counts. The category tiles used to compute
        # from GAMES (the 600-entry core) and printed "171 款游戏" for 其他 while the
        # site advertised 12,749 -- the numbers contradicted each other on screen.
        cat_all = {}
        for g in deduped:
            c = g.get("category") or "其他"
            cat_all[c] = cat_all.get(c, 0) + 1
        f.write("window.__CAT_COUNTS__ = ")
        json.dump(cat_all, f, ensure_ascii=False, separators=(",", ":"), sort_keys=True)
        f.write(";\n")
        # per-cover "how much it pops" score (scripts/score_covers.py). The rail sorts
        # by this instead of stars, so a screenshot that reads well wins the first slot
        # over a famous game whose board is a flat beige grid.
        scores_path = os.path.join(DATA, "cover_scores.json")
        scores = {}
        if os.path.exists(scores_path):
            try:
                scores = json.load(open(scores_path, encoding="utf-8"))
            except Exception:
                scores = {}
        if scores:
            core_ids = {str(g.get("id")) for g in core_s}
            f.write("window.__COVER_SCORES__ = ")
            json.dump({k: v for k, v in scores.items() if k in core_ids},
                      f, ensure_ascii=False, separators=(",", ":"))
            f.write(";\n")
        f.write("window.GAMES_DATA = ")
        json.dump(core_s, f, ensure_ascii=False, separators=(",", ":"))
        f.write(";\n")
    with open(os.path.join(DATA, "games-extra.js"), "w", encoding="utf-8") as f:
        f.write("/* Extra catalog, lazy-loaded on demand — generated by scripts/clean_data.py. */\n")
        f.write("window.GAMES_EXTRA = ")
        json.dump(extra_s, f, ensure_ascii=False, separators=(",", ":"))
        f.write(";\n")

    # clean full catalog stays local (gitignored) for rebuilds
    with open(SRC, "w", encoding="utf-8") as f:
        json.dump([slim(g) for g in deduped], f, ensure_ascii=False, separators=(",", ":"))

    cats = collections.Counter(g["category"] for g in deduped)
    summary = {
        "generatedAt": datetime.now().isoformat(timespec="seconds"),
        "totalGames": len(deduped),
        "coreGames": len(core),
        "extraGames": len(extra),
        "playable": sum(1 for g in deduped if g.get("playUrl")),
        "categories": dict(cats.most_common()),
        "engines": dict(collections.Counter(g.get("engine", "") for g in deduped).most_common()),
    }
    with open(os.path.join(DATA, "summary.json"), "w", encoding="utf-8") as f:
        json.dump(summary, f, ensure_ascii=False, indent=2)

    stats["output"] = len(deduped)
    stats["core"] = len(core)
    stats["play_https_fixed"] = stats.get("play_https_fixed", 0)
    stats["extra"] = len(extra)
    stats["core_bytes"] = os.path.getsize(os.path.join(DATA, "games.js"))
    stats["extra_bytes"] = os.path.getsize(os.path.join(DATA, "games-extra.js"))
    stats["categories"] = dict(cats.most_common())
    with open(os.path.join(DATA, "clean.stats.json"), "w", encoding="utf-8") as f:
        json.dump(stats, f, ensure_ascii=False, indent=2)

    print(json.dumps(stats, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
