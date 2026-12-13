#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Audit the catalogue for entries that are NOT games.

Why this exists: the site claims "N 款游戏", and the previous filter let the
noun "game" inside a description count as proof of playability -- so
"Lightweight C++11 graphics **middleware for games**" (magnum), "ECS **library
for games**" (bitECS) and "**framework** to create RPGs" (RPG-JS) all shipped as
playable games. Shipping 12k entries where ~10% of the visible ones are engines
is a trust problem, not a data problem.

Output: data/non_game_audit.md with three buckets, so the decision is reviewable
instead of buried in a regex:
  DROP   -- strong evidence it is a library/engine/template/dataset/server/tutorial
  KEEP   -- strong evidence it is playable (and no library evidence)
  REVIEW -- ambiguous, needs a human (listed with the evidence that fired)

Nothing is deleted here; clean_data.py applies data/non_game_ids.json.
"""
import json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")

# --- names that are, unambiguously, an engine / library / framework -----------
LIB_NAMES = {
    "magnum", "bitecs", "bit-ecs", "rpgjs", "rpg.js", "rpg-js", "kontra",
    "melonjs", "melon.js", "pixi", "pixijs", "phaser", "phaser3",
    "babylon.js", "babylonjs", "three.js", "threejs", "cocos2d", "cocos2d-x",
    "cocos-creator", "godot", "godot-engine", "construct", "construct3",
    "libgdx", "playcanvas", "egret", "layaair", "defold", "openfl", "heaps",
    "haxeflixel", "gideros", "unity", "unreal", "gamemaker", "bevy",
    "bevy_game_template", "bevy-game-template", "excalibur", "excaliburjs",
    "impact", "impactjs", "quintus", "enchant.js", "crafty", "craftyjs",
    "turbulenz", "copperscript", "panda2", "panda3d", "love2d", "love",
    "haxepunk", "flixel", "aga", "ct.js", "ctjs", "microstudio", "gdevelop",
    "gdevelop5", "armory", "waveengine", "stride", "monogame", "fna",
    "raylib", "sdl", "sfml", "bgfx", "ogre", "irrlicht", "torque3d",
    "hilo", "egret-core", "laya", "whitestorm", "whitestorm.js", "oimo",
    "cannon.js", "ammo.js", "planck.js", "box2d", "matter.js", "p2.js",
    "cards-database", "flying-squid", "free-games-claimer", "webgal",
    "playverse", "gamedev", "game-engine", "engine", "framework",
}

# --- description/topic phrases that mean "not a game", only infrastructure ---
LIB_PHRASES = (
    r"\bmiddleware\b", r"\blibrary\b", r"\bframework\b", r"\bengine for\b",
    r"\bsdk\b", r"\btoolkit\b", r"\bboilerplate\b", r"\btemplate\b",
    r"\bscaffold\b", r"\bstarter (?:kit|template)\b", r"\bapi wrapper\b",
    r"\bwrapper for\b", r"\bdatabase\b", r"\bdataset\b", r"\bserver for\b",
    r"\bdocumentation\b", r"\bcheat ?sheet\b", r"\bcurated list\b",
    r"\bawesome[- ]list\b", r"\bcollection of (?:resources|links|tutorials)\b",
    r"\btutorials?\b", r"\bcourse\b", r"\bbook\b", r"\bslides?\b",
    r"\brenderer\b", r"\bcompiler\b", r"\bplugin\b", r"\bide for\b",
    r"\bport of the\b", r"\bbindings?\b", r"\bgame server\b",
    r"\bheadless\b", r"\bphysics (?:library|engine)\b",
    r"\b(?:ecs|entity component system) (?:library|engine|framework)\b",
    r"\bsprite ?sheet (?:maker|generator)\b", r"\bdistributed game server\b",
)
LIB_RE = re.compile("|".join(LIB_PHRASES), re.I)

# --- description phrases that mean "you can actually play this" --------------
PLAY_RE = re.compile(
    r"\bplay(?:able|s|ing)? (?:it|now|online|here|in (?:your|the) browser)\b|"
    r"\bplayable\b|\bclick to play\b|\bbrowser game\b|\bplay in your browser\b|"
    r"\bweb game\b|小游戏|即可游玩|在线试玩", re.I)
# noun-only mentions: NOT proof (this is the old loophole)
NOUN_ONLY = re.compile(r"\bgame\b|\bgames\b|\bgaming\b|游戏", re.I)

# Concrete game nouns. A repo that names one of these is a game even if its
# blurb also says "library"/"framework" in passing.
GAME_NOUN_RE = re.compile(
    r"minesweeper|tetris|snake|solitaire|2048|chess|checkers|go\b|mahjong|"
    r"puzzle|quiz|trivia|wordle|sudoku|maze|clicker|idle game|roguelike|"
    r"platformer|shooter|tower defen|card game|board game|rpg|metroidvania|"
    r"pac-?man|breakout|arkanoid|flappy|match-?3|pinball|fighting game", re.I)

TEMPLATE_NAME_RE = re.compile(
    r"template|boilerplate|scaffold|starter|example|sample|demo-?kit|"
    r"awesome|curated|cheat-?sheet|roadmap|syllabus|course|tutorial|"
    r"cheatsheet|-list$|^list-|database|-docs?$|-wiki$|sdk$|-cli$", re.I)



# ============================================================================
# Human decisions (2026-12-13). The rules above only auto-drop when the *name*
# is infrastructure; anything judged by description alone needs a person, because
# a README saying "framework" is usually a game built *with* one.
# ============================================================================
# Hand-verified drops (core-600 REVIEW bucket): editors, engine servers, plugins,
# asset catalogues, one deep-learning repo that has nothing to do with games.
MANUAL_DROP = {
    38603315: "Hilo 是跨端游戏开发方案(SDK)，不是游戏",
    1335944000: "dsh-tavern 是 Agent 应用，不是游戏",
    1595792: "RPG-JS 是 RPG 框架",
    241652591: "Pokémon TCG 卡牌数据库",
    353128532: "Bevy 游戏模板",
    31837372: "kontra 是 JS 游戏微库",
    41393164: "flying-squid 是 Minecraft 服务端",
    230985081: "Mirage 是 Unity 网络库",
    175081471: "Phaser 多人 .io 示例",
    80662421: "Phaser-CE webpack 项目模板",
    1144678348: "Claude 插件，生成游戏用",
    87777008: "easycanvas 是 Canvas 库",
    250267452: "SVG 世界地图库",
    1176412963: "threejs 游戏框架",
    120477367: "《HTML5 Games》书籍配套代码",
    220213948: "RPG Maker 插件",
    45791057: "Pathfinder 人物卡工具",
    62978331: "基于 Egret 的开发框架",
    1205883851: "深度学习框架，与游戏无关",
    54915143: "围棋棋盘 JS 库",
    146569507: "2kb WebGL sprite 渲染器",
    1457715099: "PC/主机游戏库管理工具",
    1134614009: "LittleJS 开发工具包",
    341879722: "性能监控库",
    34920966: "chess 可视化库",
    1305746024: "免费素材索引",
    1165121002: "无障碍游戏清单(不是游戏)",
    487535926: "3D 软件渲染器",
    1155729172: "3D 平台跳跃框架",
    1089692142: "RPG 编辑器",
    190853027: "游戏服务器时间工具",
    425262845: "React+Phaser 教程项目",
    161215895: "gameBase 是游戏基础结构模板，用 Heaps 框架",
    228596376: "PhaserEditor2D 是 HTML5 游戏开发 IDE",
    981708: "GameJs 是 canvas 之上的薄库",
    409447446: "rune 是多人游戏开发 SDK",
    55438752: "PhaserEditor 是游戏开发 IDE",
    84123212: "Phaser 多人游戏示例项目",
    110319135: "mydog 是分布式游戏服务器框架",
    764146539: "Mana Potion 是游戏开发工具包",
    4468786: "TheGamesDB 是游戏数据库",
    1184273138: "NullGraph 是 WebGPU 渲染框架",
    19087483: "gamepad.js 是手柄事件绑定库",
    257348730: "fifa-api 是多人游戏服务端",
    161463051: "X4 工具与数据库",
    # 第二轮：core 里"名字带工具/引擎/服务/API/模板"的残留（人眼扫过后确认）
    448725523: "WebGAL_Terre 是 WebGAL 的图形编辑器",
    1446725818: "dsh-game-studio 是 AI 生成游戏的工具",
    972729432: "GameServerManager 是游戏服务器部署面板",
    1135285844: "bmad game dev studio 是开发模块",
    455421162: "enari-engine 是 FPS 引擎/playground",
    342444656: "games-wabot 是 WhatsApp RPG 机器人",
    258034550: "js-chess-engine 是国际象棋引擎",
    337248959: "vcs-game-maker 是 Atari 2600 编程工具",
    127028226: "chessbot 是 Telegram 机器人",
    178628492: "TRPG 掷骰机器人",
    1301075215: "PetitMaker 是地图编辑器",
    213037729: "rsc-server 是 RuneScape 私服模拟器",
    1019297598: "Open3DStudio 是 3D AIGC 软件",
    206397358: "gamebot 是 Discord 机器人",
    80478550: "SymbolArtEditorOnline 是符号画编辑器",
    144496848: "continuum-engine 是放置游戏引擎",
    256822151: "权游语录 API",
    715273704: "War Thunder 载具数据 API",
    1010682521: "threejs 游戏开发模板",
    150991157: "翻译文件，不是游戏",
    675186656: "Phaser 示例合集",
}

# Hand-verified keeps: the rules fired on the word "library"/"framework" but
# these are genuine games (a game built *with* an engine still is a game).
MANUAL_KEEP = {
    70352847: "javascript-guessing-game 就是猜数字游戏，README 在调侃库太多",
    1110128989: "Aurora OS 是可玩的模拟操作系统游戏",
    38781975: "level13 是增量文字冒险游戏",
    1390713648: "opensro 是丝路传说 Web 重制",
    594077698: "Super Mario 复刻游戏",
    11211339: "Three.js 游戏演示",
    1359485937: "以撒的结合 WASM 移植，可玩",
}


def audit(games):
    drop, keep, review = [], [], []
    for g in games:
        name = (g.get("name") or "").strip()
        lname = name.lower()
        desc = (g.get("desc") or "").strip()
        topics = " ".join(g.get("topics") or [])
        blob = " ".join([desc, topics])
        base = re.sub(r"[^a-z0-9._-]", "", lname)

        lib_hits = []
        if lname in LIB_NAMES or base in LIB_NAMES:
            lib_hits.append("name")
        m = LIB_RE.search(blob)
        if m:
            lib_hits.append("desc:" + m.group(0).strip().lower())
        if TEMPLATE_NAME_RE.search(lname):
            lib_hits.append("name-kw")

        play_hits = []
        if PLAY_RE.search(blob):
            play_hits.append("play")
        # a playUrl on a known game host is decent evidence of a runnable thing,
        # but engines host docs there too -- only count it as weak evidence
        if g.get("playUrl") and re.search(r"(github\.io|itch\.io|glitch\.me|netlify\.app|vercel\.app|pages\.dev)", g.get("playUrl") or ""):
            play_hits.append("hosted")

        # Precision matters more than recall here -- deleting a real game is far
        # worse than keeping one engine. Two guards send a row to REVIEW instead
        # of DROP:
        #   1) it names a concrete game (Minesweeper / chess / 2048 ...)
        #   2) its *name* contains the word "game" -- "Crossy-Road-Game",
        #      "angry-birds-mini-game" are games whose README happens to say
        #      "made with the Phaser framework"; "gamejs"/"gameBase"/"gamepad.js"
        #      are engines and do NOT match this word-boundary test.
        guard = bool(GAME_NOUN_RE.search(name + " " + desc)) or bool(
            re.search(r"(?:^|[^a-z])game(?:s)?(?:[^a-z]|$)", lname))

        row = (g, lib_hits, play_hits, desc[:110])
        if lib_hits and not play_hits and not guard:
            drop.append(row)
        elif lib_hits:
            # library evidence AND game-ish evidence -> human decision, never auto
            review.append(row)
        else:
            keep.append(row)
    return drop, keep, review


def main():
    # Always audit the PRISTINE source: data/games.json is the cleaned output,
    # so re-running against it would find nothing (the entries are already gone)
    # and would silently empty the drop list.
    bak = os.path.join(DATA, "games.prefilter.bak.json")
    src = bak if os.path.exists(bak) else os.path.join(DATA, "games.json")
    games = json.load(open(src, encoding="utf-8"))
    print("audit source:", os.path.basename(src))
    # CORE mirrors clean_data.py: top 600 playable by stars -> first paint
    _playable = sorted([g for g in games if g.get("playUrl")],
                       key=lambda g: -(g.get("stars") or 0))[:600]
    core = _playable
    print(f"loaded {len(games)} games ({len(core)} core)")

    drop, keep, review = audit(games)
    core_ids = {g["id"] for g in core}
    print(f"DROP={len(drop)}  KEEP={len(keep)}  REVIEW={len(review)}")
    print(f"DROP in core: {sum(1 for r in drop if r[0]['id'] in core_ids)}")

    lines = ["# 非游戏条目审计", "",
             f"- 全量 {len(games)} 条 / core {len(core)} 条",
             f"- DROP {len(drop)} / REVIEW {len(review)} / KEEP {len(keep)}", ""]
    for title, rows in (("DROP（强证据：库/引擎/模板/数据/服务/教程）", drop),
                        ("REVIEW（既是库又像游戏，需人眼判断）", review)):
        lines.append(f"## {title}")
        lines.append("")
        lines.append("| core | id | 名称 | 命中证据 | desc |")
        lines.append("|---|---|---|---|---|")
        for g, lib, play, desc in sorted(rows, key=lambda r: (r[0]["id"] not in core_ids, -(r[0].get("stars") or 0))):
            mark = "✓" if g["id"] in core_ids else ""
            ev = ",".join(lib + play)
            d = desc.replace("|", "/").replace("\n", " ")
            lines.append(f"| {mark} | {g['id']} | {g.get('name','')} | {ev} | {d} |")
        lines.append("")

    out = os.path.join(DATA, "non_game_audit.md")
    open(out, "w", encoding="utf-8").write("\n".join(lines))
    print("wrote", out)

    # ---- the list clean_data.py actually obeys ------------------------------
    # precision-first: auto-drop only when the *name* is infrastructure (engine,
    # template, cli, database, awesome-list). Description-only evidence stays in
    # the audit file for a human, because "framework" in a README usually means
    # "this game was built with one".
    name_drop = {g["id"]: "名称即基础设施: " + ",".join(lib)
                 for g, lib, play, desc in drop
                 if any(e in ("name", "name-kw") for e in lib)}
    final = dict(name_drop)
    final.update({k: v for k, v in MANUAL_DROP.items()})

    # Round 3: the long tail. 604 entries the regex flagged only on description
    # were read one by one and recorded in data/non_game_manual_tail.json with a
    # per-entry reason. Same rule as MANUAL_DROP -- a description mentioning
    # "library" is not evidence, so this list is the evidence.
    tail_path = os.path.join(DATA, "non_game_manual_tail.json")
    tail_reasons = {}
    if os.path.exists(tail_path):
        tail_reasons = {str(k): v for k, v in
                        json.load(open(tail_path, encoding="utf-8")).items()}
        final.update(tail_reasons)
    for k in MANUAL_KEEP:
        final.pop(k, None)
    for k in name_drop:
        if k in MANUAL_KEEP:
            final.pop(k, None)

    out_ids = {str(k): v for k, v in sorted(final.items(), key=lambda kv: int(kv[0]))}
    open(os.path.join(DATA, "non_game_ids.json"), "w", encoding="utf-8").write(
        json.dumps(out_ids, ensure_ascii=False, indent=1))
    core_hit = sum(1 for k in final if k in core_ids)
    print(f"non_game_ids: {len(final)} (core {core_hit}) -> data/non_game_ids.json")
    print(f"  名称判定 {len(name_drop)} + core 人工复核 {len(MANUAL_DROP)} + "
          f"长尾逐条复核 {len(tail_reasons)} - 人工保留 "
          f"{len([k for k in MANUAL_KEEP if k not in final])}")


if __name__ == "__main__":
    main()
