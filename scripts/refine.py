#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Filter out engines/frameworks/tutorials/tooling so the catalog stays about PLAYABLE GAMES."""
import json, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")

# Repo names that are well-known engines/frameworks, not games
ENGINE_NAMES = {
    "pixijs","pixi","phaser","phaser3","phaser-js","babylon.js","babylonjs","three.js","threejs",
    "cocos2d","cocos2d-x","cocos-creator","godot","godot-engine","construct","construct3","libgdx",
    "playcanvas","egret","egret-engine","egret-core","layaair","defold","flashdevelop","haxe","typescript",
    "gamedev","game-engine","engine","framework","pixi-js","openfl","heaps","haxeflixel","gideros",
    "phaser3-tutorial","unity","unreal","gamemaker","godot-demo-projects","awesome-gamedev",
    "games","game","game-anything","game-examples","game-demos","game-dev","gamedev-resources",
}

# Strong non-game signals in name + description + topics
EXCLUDE_PATTERNS = [
    r"\bgame engine\b", r"\bgame framework\b", r"\bgame library\b", r"\bphysics engine\b",
    r"\brendering engine\b", r"\bframework for (building|creating|making)\b",
    r"\blibrary for (building|creating|making)\b", r"\bengine for\b",
    r"\btutorial\b", r"\bbeginner", r"\blearn how to\b", r"\bstep[- ]by[- ]step\b",
    r"\bcourse\b", r"\bcheat ?sheet\b", r"\bsyllabus\b",
    r"\bawesome\b", r"\bcurated list\b", r"\bcollection of\b", r"\blist of (games|resources|tools)\b",
    r"\bstarter (kit|template)\b", r"\bboilerplate\b", r"\bscaffold\b", r"\bagent[- ]skills\b",
    r"\bskills for\b", r"\bcli tool\b", r"\bcommand[- ]line tool\b", r"\bgenerator\b",
    r"\bplugin for\b", r"\bsdk\b", r"\bdocumentation\b", r"\bapi wrapper\b",
    r"\bshaders? for\b", r"\bprogramming (book|guide)\b", r"\bgame programming\b",
    r"\bopen[- ]source (game )?engines?\b", r"\bresources for game\b",
]

# Positive signals that override a soft exclusion (it really is a game)
GAME_POSITIVE = [
    r"\ba (fun |simple |classic |browser |little |small |mini )?game\b", r"\bplayable\b",
    r"\bplay (it|online|here|in your browser)\b", r"\b小游戏\b", r"\bgame where you\b",
]

COMPILED_EX = [re.compile(p, re.I) for p in EXCLUDE_PATTERNS]
COMPILED_POS = [re.compile(p, re.I) for p in GAME_POSITIVE]


def should_exclude(g):
    name = (g.get("name") or "").strip().lower()
    desc = g.get("desc") or ""
    topics = " ".join(g.get("topics") or [])
    blob = name + " " + desc + " " + topics

    # engine names as repo name
    if name in ENGINE_NAMES:
        if not any(p.search(desc) for p in COMPILED_POS):
            return True

    positives = any(p.search(blob) for p in COMPILED_POS)
    hits = sum(1 for p in COMPILED_EX if p.search(blob))
    # one strong non-game hit and no clear game signal -> exclude
    if hits >= 1 and not positives:
        return True
    # multiple hits -> exclude even with a weak positive
    if hits >= 2:
        return True
    # no description and no playable link -> low value, drop to keep catalog tight
    if not g.get("desc") and not g.get("playUrl"):
        return True
    return False


def main():
    src = os.path.join(DATA, "games.json")
    games = json.load(open(src, encoding="utf-8"))
    before = len(games)
    kept = [g for g in games if not should_exclude(g)]
    kept.sort(key=lambda g: ((1 if g.get("playUrl") else 0) * 100000 + g.get("stars", 0)), reverse=True)
    with open(src, "w", encoding="utf-8") as f:
        json.dump(kept, f, ensure_ascii=False, indent=1)
    print(f"Refined: {before} -> {len(kept)} games (removed {before - len(kept)} non-game items)")
    print("\nTop 20 after refine:")
    for x in kept[:20]:
        print(f"{x['stars']:>6} ★ | {x['category']:<6} | {x['name'][:38]}")


if __name__ == "__main__":
    main()
