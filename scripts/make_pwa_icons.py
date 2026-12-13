#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Generate PWA / home-screen icons for PLAYVERSE.

Needs no font: the mark is the brand's "▶" drawn as a polygon, so the icons are
reproducible on any machine (PIL only) and stay crisp at 48px.
Outputs assets/pwa/icon-{192,512}.png, icon-maskable-512.png, apple-touch-icon.png
"""
import os
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "assets", "pwa")

BG = (11, 14, 23)          # --bg
BRAND = (124, 92, 255)     # --brand
TEAL = (0, 224, 198)       # --brand-2
PINK = (255, 77, 141)      # --pink


def gradient(size):
    """Diagonal brand gradient, drawn small then upscaled (cheap + smooth)."""
    small = Image.new("RGB", (64, 64))
    px = small.load()
    for y in range(64):
        for x in range(64):
            t = (x + y) / 126.0
            if t < 0.5:
                k = t / 0.5
                c = tuple(int(BRAND[i] + (PINK[i] - BRAND[i]) * k) for i in range(3))
            else:
                k = (t - 0.5) / 0.5
                c = tuple(int(PINK[i] + (TEAL[i] - PINK[i]) * k) for i in range(3))
            px[x, y] = c
    return small.resize((size, size), Image.BICUBIC)


def play_triangle(draw, size, box_ratio=0.52, offset_x=0.02):
    """Filled ▶ centered in `size`, sized by box_ratio."""
    side = size * box_ratio
    cx, cy = size / 2 + size * offset_x, size / 2
    h = side * 0.5
    pts = [(cx - side * 0.28, cy - h), (cx - side * 0.28, cy + h), (cx + side * 0.52, cy)]
    draw.polygon(pts, fill=(255, 255, 255, 255))


def make(size, maskable=False, out_name=None):
    # maskable icons need a safe zone: keep the mark inside the middle 80%
    canvas = Image.new("RGB", (size, size), BG)
    grad = gradient(size)
    if maskable:
        canvas = grad
    else:
        # rounded-square tile on the dark canvas (iOS/Android both look right)
        mask = Image.new("L", (size, size), 0)
        ImageDraw.Draw(mask).rounded_rectangle([0, 0, size - 1, size - 1],
                                               radius=int(size * 0.22), fill=255)
        canvas = Image.new("RGB", (size, size), BG)
        canvas.paste(grad, (0, 0), mask)
    d = ImageDraw.Draw(canvas)
    play_triangle(d, size, box_ratio=0.40 if maskable else 0.50)
    path = os.path.join(OUT, out_name or ("icon-%d.png" % size))
    canvas.save(path, "PNG", optimize=True)
    print("  %-42s %d bytes" % (os.path.relpath(path, ROOT), os.path.getsize(path)))


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    make(192, out_name="icon-192.png")
    make(512, out_name="icon-512.png")
    make(512, maskable=True, out_name="icon-maskable-512.png")
    # iOS ignores the manifest icons for the home screen
    make(180, out_name="apple-touch-icon.png")
    print("PWA icons ready")
