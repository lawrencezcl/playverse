#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Score each cover by how much it actually pops on a dark UI.

The homepage rail used to be ordered by GitHub stars, which is a proxy for
"famous", not for "looks good in a thumbnail". A 13k-star grid game with a
beige 4x4 board got the first slot while a neon arcade shooter sat at the back.

This walks assets/covers/, measures saturation / colour spread / local contrast
per image with PIL (no network, no browser) and writes data/cover_scores.json =
{ "<game id>": <0..100> } for app.js to sort the rail by.
"""
import json
import os
import sys

from PIL import Image, ImageStat

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
COVERS = os.path.join(ROOT, "assets", "covers")
MAP = os.path.join(ROOT, "data", "covers.json")
OUT = os.path.join(ROOT, "data", "cover_scores.json")


def score(path):
    try:
        im = Image.open(path).convert("RGB")
        im.thumbnail((160, 160))
        hsv = im.convert("HSV")
        h, s, v = hsv.split()
        # saturation: flat grey boards score ~0, neon art scores high
        sat = ImageStat.Stat(s).mean[0] / 255.0
        # colour spread: how much the frame varies in hue+tone (busy vs empty)
        std = sum(ImageStat.Stat(im).stddev) / (3 * 128.0)
        # luminance: penalise near-black frames (dark UI screenshots vanish)
        lum = ImageStat.Stat(v).mean[0] / 255.0
        lum_pen = 1.0 if lum > 0.45 else (0.75 + lum * 0.55)
        # saturation variance separates "a few flat colours" from "rich art"
        sat_std = ImageStat.Stat(s).stddev[0] / 128.0

        raw = (0.42 * min(sat * 1.9, 1.0)
               + 0.26 * min(std * 1.6, 1.0)
               + 0.22 * min(sat_std * 1.7, 1.0)
               + 0.10 * min(lum * 1.5, 1.0))
        return round(min(raw, 1.0) * lum_pen * 100, 1)
    except Exception:
        return None


def main():
    cmap = json.load(open(MAP, encoding="utf-8")) if os.path.exists(MAP) else {}
    out, missing, skipped = {}, 0, 0
    for gid, fname in cmap.items():
        p = os.path.join(COVERS, fname)
        if not os.path.exists(p):
            missing += 1
            continue
        v = score(p)
        if v is None:
            skipped += 1
            continue
        out[gid] = v

    json.dump(out, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, sort_keys=True)

    vals = sorted(out.values(), reverse=True)
    print(f"scored {len(out)} covers (missing {missing}, unreadable {skipped})")
    if vals:
        n = len(vals)
        print(f"  top    {vals[0]:.1f}")
        print(f"  median {vals[n // 2]:.1f}")
        print(f"  bottom {vals[-1]:.1f}")
    print(f"wrote {OUT}")


if __name__ == "__main__":
    sys.exit(main())
