#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Collect open-source JS browser games from GitHub into a structured dataset."""
import subprocess, json, time, urllib.request, urllib.error, os, sys, hashlib
from datetime import datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
os.makedirs(DATA, exist_ok=True)

TOKEN = subprocess.check_output(["gh", "auth", "token"], text=True).strip()
HEADERS = {
    "Authorization": f"Bearer {TOKEN}",
    "Accept": "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "freejs-games-collector",
}
BASE = "https://api.github.com"

QUERIES = [
    "topic:javascript-game stars:>0",
    "topic:html5-game stars:>0",
    "topic:web-game stars:>0",
    "topic:browser-game stars:>0",
    "topic:canvas-game stars:>0",
    "topic:js13kgames",
    "topic:game language:javascript stars:>50",
    "topic:game language:typescript stars:>50",
    "topic:2d-game language:javascript",
    "topic:puzzle-game language:javascript",
    "topic:platformer language:javascript",
    "topic:roguelike language:javascript",
    "topic:retro-game",
    "topic:arcade-game",
    "topic:threejs game in:description,topics",
    "topic:webgl game in:description,topics",
    "topic:phaser game in:description,topics",
    "topic:pixijs game in:description,topics",
    "game in:name language:javascript stars:>100",
    "game in:name language:javascript stars:>20 pushed:>2021-01-01",
    "topic:gamejam language:javascript",
    "topic:incremental-game",
    "topic:text-adventure language:javascript",
    "topic:visual-novel language:javascript",
    "topic:chess language:javascript",
    "topic:snake language:javascript",
    "topic:tetris language:javascript",
    "topic:flappy-bird",
    "topic:space-invaders",
    "topic:breakout language:javascript",
    "topic:simulation language:javascript stars:>50",
    "topic:strategy-game language:javascript",
    "topic:rpg language:javascript",
    "topic:racing language:javascript",
    "topic:shooter language:javascript",
    "topic:memory-game language:javascript",
    "topic:card-game language:javascript",
    "topic:physics-game language:javascript",
    "topic:multiplayer-game language:javascript",
]

MAX_PAGES = 10


def api_get(path):
    req = urllib.request.Request(BASE + path, headers=HEADERS)
    for attempt in range(6):
        try:
            with urllib.request.urlopen(req, timeout=40) as r:
                return json.loads(r.read().decode())
        except urllib.error.HTTPError as e:
            if e.code in (403, 429):
                reset = int(e.headers.get("X-RateLimit-Reset", 0) or 0)
                wait = max(reset - int(time.time()), 5)
                wait = min(wait, 95)
                print(f"    [rate-limit] waiting {wait}s", flush=True)
                time.sleep(wait)
                continue
            print(f"    [http-error] {e.code} {e.read()[:160]}", flush=True)
            return None
        except Exception as ex:
            print(f"    [retry] {ex}", flush=True)
            time.sleep(3)
    return None


# ---------- classification ----------
CATEGORIES = [
    ("动作冒险", ["action", "adventure", "platformer", "platform", "jump", "metroidvania"]),
    ("解谜益智", ["puzzle", "puzzler", "sokoban", "maze", "logic", "brain", "match-3", "sudoku"]),
    ("策略战棋", ["strategy", "tactic", "rts", "turn-based", "chess", "checkers", "board-game", "card-game", "poker"]),
    ("角色扮演", ["rpg", "role-playing", "dungeon", "roguelike", "roguelite", "visual-novel", "text-adventure", "adventure-rpg"]),
    ("射击", ["shooter", "fps", "shooting", "space-invaders", "galaga", "bullet-hell", "tower-defense"]),
    ("竞速体育", ["racing", "race", "car", "f1", "sports", "football", "soccer", "basketball", "tennis", "golf", "billiards"]),
    ("休闲街机", ["casual", "arcade", "retro", "classic", "tetris", "snake", "flappy", "breakout", "pacman", "pinball", "memory", "match", "clicker", "incremental", "idle"]),
    ("模拟经营", ["simulation", "sim", "tycoon", "management", "farming", "city-builder", "building", "economic", "sandbox"]),
    ("3D", ["threejs", "three.js", "webgl", "3d", "voxel", "minecraft"]),
    ("多人在线", ["multiplayer", "multi-player", "online-game", "mmo", "pvp", "networked"]),
    ("儿童教育", ["educational", "education", "kids", "learning", "math-game", "typing", "language-game"]),
]

ENGINES = [
    ("Three.js", ["threejs", "three.js", "three-js"]),
    ("Phaser", ["phaser"]),
    ("PixiJS", ["pixijs", "pixi.js", "pixi-js"]),
    ("WebGL", ["webgl"]),
    ("Canvas", ["canvas"]),
    ("SVG", ["svg"]),
    ("Babylon.js", ["babylon"]),
    ("PlayCanvas", ["playcanvas"]),
    ("Construct", ["construct-3", "construct3"]),
    ("Godot-Web", ["godot"]),
]


def classify(text, topics):
    blob = (text + " " + " ".join(topics)).lower()
    for name, kws in CATEGORIES:
        if any(k in blob for k in kws):
            return name
    return "其他"


def detect_engine(text, topics, language):
    blob = (text + " " + " ".join(topics)).lower()
    for name, kws in ENGINES:
        if any(k in blob for k in kws):
            return name
    if language in ("JavaScript", "TypeScript"):
        return "原生 JS"
    return "HTML5"


def make_play_url(repo):
    hp = (repo.get("homepage") or "").strip()
    if hp.startswith("http://") or hp.startswith("https://"):
        return hp
    if repo.get("has_pages"):
        return f"https://{repo['owner']['login']}.github.io/{repo['name']}/"
    return ""


EXCLUDE_WORDS = ["awesome-", "curated", "collection of", "list of games", "tutorial", "course", "boilerplate", "template repo"]


def is_game(repo):
    text = ((repo.get("name") or "") + " " + (repo.get("description") or "")).lower()
    topics = repo.get("topics") or []
    blob = text + " " + " ".join(topics)
    if repo.get("fork") or repo.get("archived"):
        return False
    if any(w in blob for w in ["game engine", "game framework", "game library", "physics engine"]):
        if not any(w in blob for w in ["playable", "a game", "小游戏", "game demo"]):
            return False
    game_hit = any(k in blob for k in ["game", "games", "gamedev", "playable", "minigame", "小游戏", "游戏", "gamejam", "js13k", "arcade", "puzzle", "platformer", "roguelike", "tetris", "snake", "chess"])
    if not game_hit:
        return False
    return True


def main():
    seen = {}
    stats = []
    for qi, q in enumerate(QUERIES, 1):
        print(f"[{qi}/{len(QUERIES)}] {q}", flush=True)
        for page in range(1, MAX_PAGES + 1):
            data = api_get(f"/search/repositories?q={urllib.parse.quote(q)}&per_page=100&page={page}&sort=stars&order=desc")
            if not data or "items" not in data:
                break
            items = data["items"]
            stats.append((q, page, len(items)))
            for repo in items:
                if not is_game(repo):
                    continue
                fn = repo["full_name"]
                if fn in seen:
                    continue
                desc = repo.get("description") or ""
                topics = repo.get("topics") or []
                rec = {
                    "id": repo["id"],
                    "name": repo["name"],
                    "fullName": fn,
                    "owner": repo["owner"]["login"],
                    "desc": desc,
                    "homepage": repo.get("homepage") or "",
                    "repoUrl": repo["html_url"],
                    "playUrl": make_play_url(repo),
                    "stars": repo.get("stargazers_count", 0),
                    "forks": repo.get("forks_count", 0),
                    "language": repo.get("language") or "",
                    "topics": topics[:12],
                    "license": (repo.get("license") or {}).get("spdx_id") if repo.get("license") else "",
                    "created": (repo.get("created_at") or "")[:10],
                    "updated": (repo.get("pushed_at") or "")[:10],
                    "category": classify(desc + " " + repo["name"], topics),
                    "engine": detect_engine(desc + " " + repo["name"], topics, repo.get("language")),
                }
                seen[fn] = rec
            print(f"    page {page}: {len(items)} results, {len(seen)} unique games so far", flush=True)
            if len(items) < 100:
                break
        # checkpoint
        with open(os.path.join(DATA, "games.raw.json"), "w", encoding="utf-8") as f:
            json.dump(list(seen.values()), f, ensure_ascii=False, indent=1)
    games = list(seen.values())
    # score: playable first, then stars
    for g in games:
        g["score"] = (1 if g["playUrl"] else 0) * 100000 + g["stars"]
    games.sort(key=lambda g: g["score"], reverse=True)
    with open(os.path.join(DATA, "games.json"), "w", encoding="utf-8") as f:
        json.dump(games, f, ensure_ascii=False, indent=1)
    print(f"\nDONE: {len(games)} games -> data/games.json", flush=True)
    with open(os.path.join(DATA, "collect.stats.json"), "w", encoding="utf-8") as f:
        json.dump({"queries": stats, "total": len(games)}, f, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    import urllib.parse
    main()
