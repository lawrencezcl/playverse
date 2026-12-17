#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Push data/covers.json into the two runtime bundles.

clean_data.py owns the `cover` field, but it reads data/games.json /
data/games.prefilter.bak.json — both gitignored, so neither exists on a fresh
clone. That left screenshot_games.py able to capture covers and write the map,
with no way to get the filenames into the files the site actually loads.

This patches the bundles in place and touches nothing else: read the array,
set `cover`, write the array back into the original bytes around it. Run it
after screenshot_games.py + score_covers.py, before build_dist.sh.
"""
import json, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")


def patch_bundle(fn, var, cmap):
    path = os.path.join(DATA, fn)
    t = open(path, encoding="utf-8").read()
    i = t.find("window.%s" % var)
    if i < 0:
        print("  ! %s not found in %s" % (var, fn))
        return [], 0
    j = t.index("[", i)
    arr, end = json.JSONDecoder().raw_decode(t[j:])
    changed = 0
    for g in arr:
        c = cmap.get(str(g.get("id")), "")
        if g.get("cover") != c:
            g["cover"] = c
            changed += 1
    out = t[:j] + json.dumps(arr, ensure_ascii=False, separators=(",", ":")) + t[j + end:]
    open(path, "w", encoding="utf-8").write(out)
    return arr, changed


def rewrite_cover_scores(core_ids):
    """Same rule clean_data uses: the rail only sorts the first-paint catalogue."""
    path = os.path.join(DATA, "cover_scores.json")
    if not os.path.exists(path):
        return
    scores = json.load(open(path, encoding="utf-8"))
    kept = {k: v for k, v in scores.items() if k in core_ids}
    gp = os.path.join(DATA, "games.js")
    t = open(gp, encoding="utf-8").read()
    i = t.find("window.__COVER_SCORES__")
    if i < 0:
        print("  ! no __COVER_SCORES__ line in games.js — skipped")
        return
    j = t.index("{", i)
    _, end = json.JSONDecoder().raw_decode(t[j:])
    open(gp, "w", encoding="utf-8").write(
        t[:j] + json.dumps(kept, ensure_ascii=False, separators=(",", ":")) + t[j + end:])
    print("  __COVER_SCORES__: %d core entries (from %d scored)" % (len(kept), len(scores)))


def main():
    cmap = json.load(open(os.path.join(DATA, "covers.json"), encoding="utf-8"))
    print("covers.json: %d entries" % len(cmap))
    core, n1 = patch_bundle("games.js", "GAMES_DATA", cmap)
    extra, n2 = patch_bundle("games-extra.js", "GAMES_EXTRA", cmap)
    print("  games.js: %d cover field(s) updated" % n1)
    print("  games-extra.js: %d cover field(s) updated" % n2)
    rewrite_cover_scores({str(g.get("id")) for g in core})
    with_cover = sum(1 for g in core + extra if g.get("cover"))
    print("bundles now carry %d cover(s) of %d entries" % (with_cover, len(core) + len(extra)))


if __name__ == "__main__":
    main()
