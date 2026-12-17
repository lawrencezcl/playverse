#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Batch-capture real gameplay frames for playable games and pick the most vibrant one.

Uses Playwright with the system Chrome. For each game:
  - loads the page, dismisses common overlays (cookie/tutorial/start)
  - simulates a short burst of input (clicks + arrow/WASD/space) to reach a lively state
  - captures several frames, scores each for "visual richness", keeps the best
  - saves a cropped, compressed WebP/JPEG cover into assets/covers/

Results are written to data/covers.json: { "<id>": "<cover filename>" }.
Heavy lifting is parallelized across multiple browser pages with concurrency control.
"""
import asyncio, os, sys, json, random, io, argparse
from PIL import Image, ImageStat
from playwright.async_api import async_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
COVER_DIR = os.path.join(ROOT, "assets", "covers")
DATA = os.path.join(ROOT, "data")
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"

DISMISS_JS = """
() => {
  const sels = [
    '[class*=cookie]','[id*=cookie]','[class*=consent]','[id*=gdpr]',
    '[class*=tutorial]','[class*=onboarding]','[class*=welcome]',
    '[class*=modal]','[class*=overlay]','[class*=popup]','[class*=dialog]',
    '[class*=banner]','[aria-label*=close]','[class*=close]'
  ];
  for (const s of sels) {
    document.querySelectorAll(s).forEach(el => {
      const r = el.getBoundingClientRect();
      if (r.width > 40 && r.height > 40 && r.width < innerWidth*0.92 && r.height < innerHeight*0.92) {
        const b = el.querySelector('button,[role=button],a');
        try { (b||el).click(); } catch(e){}
      }
    });
  }
  return true;
}
"""

KEYS = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space", "w", "a", "s", "d", "Enter"]


def richness(img):
    """Score a frame: reward color variety & non-flatness, penalize near-empty/white pages."""
    img = img.convert("RGB")
    img.thumbnail((320, 180))
    stat = ImageStat.Stat(img)
    # average channel std dev -> visual variety
    variance = sum(stat.stddev) / 3
    # mean -> penalize pure white (empty page) and pure black
    mean = sum(stat.mean) / 3
    white_pen = max(0, (mean - 225) / 30)  # 0..~1 for very bright
    black_pen = max(0, (40 - mean) / 40)
    # unique-ish colors
    small = img.resize((64, 36))
    uniq = len(set(small.convert("RGB").tobytes()[i:i+3] for i in range(0, 64*36*3, 3)))
    score = variance * 1.0 + uniq * 0.6 - white_pen * 60 - black_pen * 30
    return score, variance, mean, uniq


def crop_cover(raw_bytes):
    """Crop to a 16:10-ish lively region, return compressed JPEG bytes."""
    img = Image.open(io.BytesIO(raw_bytes)).convert("RGB")
    w, h = img.size
    # target 16:9 cover
    tr = 16 / 9
    if w / h > tr:
        nw = int(h * tr); x = (w - nw) // 2; img = img.crop((x, 0, x + nw, h))
    else:
        nh = int(w / tr); y = int((h - nh) * 0.35); img = img.crop((0, y, w, y + nh))
    img = img.resize((480, 270), Image.LANCZOS)
    buf = io.BytesIO()
    img.save(buf, "JPEG", quality=74, optimize=True)
    return buf.getvalue()


async def capture_one(browser, game, sem):
    gid = str(game["id"])
    name = game.get("name", "game")
    url = game.get("playUrl")
    async with sem:
        ctx = await browser.new_context(
            viewport={"width": 1280, "height": 720},
            device_scale_factor=1,
            user_agent="Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36",
        )
        page = await ctx.new_page()
        # A game that throws alert()/confirm() on load blocks its own main thread, and
        # every CDP call after that waits forever: that is what stalled a whole batch on
        # 2026-12-17. Dismiss dialogs on arrival and put a ceiling on every action.
        page.on("dialog", lambda d: asyncio.ensure_future(d.dismiss()))
        page.set_default_timeout(20000)
        page.set_default_navigation_timeout(15000)
        best = None
        try:
            resp = await page.goto(url, wait_until="domcontentloaded", timeout=12000)
            await page.wait_for_timeout(1800)
            # dismiss overlays
            try: await page.evaluate(DISMISS_JS)
            except Exception: pass
            # a couple of clicks to start games (center + canvas)
            for _ in range(2):
                try: await page.mouse.click(640 + random.randint(-120,120), 360 + random.randint(-80,80))
                except Exception: pass
                await page.wait_for_timeout(250)
            # frame 1 (initial)
            frames = []
            raw = await page.screenshot(type="jpeg", quality=70)
            frames.append(raw)
            # input burst, sample 3 more frames
            for _ in range(3):
                k = random.choice(KEYS)
                try: await page.keyboard.press(k)
                except Exception: pass
                await page.wait_for_timeout(500)
                raw = await page.screenshot(type="jpeg", quality=70)
                frames.append(raw)
            # score each
            for raw in frames:
                try:
                    sc, var, mean, uniq = richness(Image.open(io.BytesIO(raw)))
                except Exception:
                    sc = 0
                if best is None or sc > best[0]:
                    best = (sc, raw)
            cover = crop_cover(best[1])
            # A frame that never left black means the game did not render (WebGL
            # blocked, canvas stayed empty, page is a shell). Shipping it gives the
            # card a dead black box, which is worse than the branded fallback cover.
            if best[0] < 5:
                return (gid, name, None, "flat frame (richness %.1f)" % best[0], len(frames))
            fn = f"{gid}.jpg"
            with open(os.path.join(COVER_DIR, fn), "wb") as f:
                f.write(cover)
            return (gid, name, fn, round(best[0], 1), len(frames))
        except Exception as e:
            return (gid, name, None, str(e)[:60], 0)
        finally:
            try:
                await asyncio.wait_for(ctx.close(), 10)
            except Exception:
                pass


async def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int, default=1000, help="max games to attempt")
    ap.add_argument("--concurrency", type=int, default=6)
    args = ap.parse_args()

    os.makedirs(COVER_DIR, exist_ok=True)
    # seo.load_games() is the bundle-aware loader: data/games.json is gitignored,
    # so reading it here made a fresh clone unable to capture a single cover.
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import seo
    games = seo.load_games()
    playable = [g for g in games if g.get("playUrl")]
    # prioritize: high stars, but spread across categories; cap at limit
    playable.sort(key=lambda g: -(g.get("stars") or 0))

    existing = {}
    map_path = os.path.join(DATA, "covers.json")
    if os.path.exists(map_path):
        existing = json.load(open(map_path, encoding="utf-8"))
    # Filter BEFORE slicing: capping at the top `limit` first meant every run
    # re-scanned the same already-covered head and captured nothing new.
    targets = [g for g in playable if str(g["id"]) not in existing][: args.limit]

    print(f"attempting {len(targets)} games, concurrency={args.concurrency}", flush=True)
    sem = asyncio.Semaphore(args.concurrency)
    results = []
    async with async_playwright() as p:
        browser = await p.chromium.launch(
            executable_path=CHROME, headless=True,
            args=["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"],
        )
        # asyncio.wait_for bounds the whole attempt, so one wedged page cannot hold the
        # batch open: as_completed blocked for 25 minutes on 25 stuck games last run.
        tasks = [asyncio.wait_for(capture_one(browser, g, sem), 150) for g in targets]
        for i, coro in enumerate(asyncio.as_completed(tasks), 1):
            try:
                r = await coro
            except asyncio.TimeoutError:
                continue
            results.append(r)
            gid, name, fn, score, frames = r
            if fn:
                existing[gid] = fn
            if i % 25 == 0:
                ok = sum(1 for x in results if x[2])
                print(f"  {i}/{len(targets)} done, {ok} captured, last={name[:20]} score={score}", flush=True)
                json.dump(existing, open(map_path, "w", encoding="utf-8"), ensure_ascii=False)
        await browser.close()

    json.dump(existing, open(map_path, "w", encoding="utf-8"), ensure_ascii=False)
    ok = sum(1 for x in results if x[2])
    print(f"FINISHED: {ok}/{len(results)} captured this run; total covers={len(existing)}", flush=True)


if __name__ == "__main__":
    asyncio.run(main())
