#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Capture real gameplay frames for the 295 AI-made games.

Reuses the proven frame-scoring logic from screenshot_games.py. Targets:
  - all 56 confirmed-playable games
  - the 8 article-featured games
  - a slice of 'page accessible' games with rich tags
Writes covers into assets/covers/ai-<id>.jpg and updates ai_games.json's
cover field + regenerates ai-games.js.
"""
import asyncio, os, sys, json, random, io, argparse
from PIL import Image
from playwright.async_api import async_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
COVER_DIR = os.path.join(ROOT, "assets", "covers")
DATA = os.path.join(ROOT, "data")
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"

DISMISS_JS = """
() => {
  const sels = ['[class*=cookie]','[id*=cookie]','[class*=consent]','[class*=gdpr]',
    '[class*=tutorial]','[class*=onboarding]','[class*=welcome]','[class*=modal]',
    '[class*=overlay]','[class*=popup]','[class*=dialog]','[aria-label*=close]'];
  for (const s of sels) document.querySelectorAll(s).forEach(el => {
    const r = el.getBoundingClientRect();
    if (r.width>40 && r.height>40 && r.width<innerWidth*0.92 && r.height<innerHeight*0.92) {
      const b = el.querySelector('button,[role=button],a'); try {(b||el).click();} catch(e){}
    }
  });
  return true;
}
"""
KEYS = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space", "w", "a", "s", "d", "Enter"]


def richness(img):
    img = img.convert("RGB"); img.thumbnail((320, 180))
    from PIL import ImageStat
    stat = ImageStat.Stat(img)
    variance = sum(stat.stddev) / 3
    mean = sum(stat.mean) / 3
    white_pen = max(0, (mean - 225) / 30)
    black_pen = max(0, (40 - mean) / 40)
    small = img.resize((64, 36))
    uniq = len(set(small.convert("RGB").tobytes()[i:i+3] for i in range(0, 64*36*3, 3)))
    return variance * 1.0 + uniq * 0.6 - white_pen * 60 - black_pen * 30


def crop_cover(raw):
    img = Image.open(io.BytesIO(raw)).convert("RGB")
    w, h = img.size; tr = 16/9
    if w/h > tr:
        nw = int(h*tr); x=(w-nw)//2; img=img.crop((x,0,x+nw,h))
    else:
        nh=int(w/tr); y=int((h-nh)*0.35); img=img.crop((0,y,w,y+nh))
    img=img.resize((480,270), Image.LANCZOS)
    buf=io.BytesIO(); img.save(buf,"JPEG",quality=76,optimize=True)
    return buf.getvalue()


async def capture_one(browser, g, sem):
    gid = str(g["id"]); name = g.get("name","game"); url = g.get("playUrl")
    async with sem:
        ctx = await browser.new_context(
            viewport={"width":1280,"height":720}, device_scale_factor=1,
            user_agent="Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36")
        page = await ctx.new_page()
        page.on("dialog", lambda d: asyncio.ensure_future(d.dismiss()))
        page.set_default_timeout(15000); page.set_default_navigation_timeout(12000)
        best=None
        try:
            await page.goto(url, wait_until="domcontentloaded", timeout=7000)
            await page.wait_for_timeout(1500)  # AI games (WebGL) load slower
            try: await page.evaluate(DISMISS_JS)
            except Exception: pass
            for _ in range(2):
                try: await page.mouse.click(640+random.randint(-120,120), 360+random.randint(-80,80))
                except Exception: pass
                await page.wait_for_timeout(300)
            frames=[]
            frames.append(await page.screenshot(type="jpeg", quality=70))
            for _ in range(3):
                try: await page.keyboard.press(random.choice(KEYS))
                except Exception: pass
                await page.wait_for_timeout(550)
                frames.append(await page.screenshot(type="jpeg", quality=70))
            for raw in frames:
                try: sc = richness(Image.open(io.BytesIO(raw)))
                except Exception: sc = 0
                if best is None or sc > best[0]: best=(sc,raw)
            if best[0] < 5:
                return (gid,name,None,"flat %.1f"%best[0])
            fn="ai-%s.jpg"%gid
            open(os.path.join(COVER_DIR,fn),"wb").write(crop_cover(best[1]))
            return (gid,name,fn,round(best[0],1))
        except Exception as e:
            return (gid,name,None,str(e)[:50])
        finally:
            try: await asyncio.wait_for(ctx.close(),8)
            except Exception: pass


async def main():
    ap=argparse.ArgumentParser()
    ap.add_argument("--limit",type=int,default=200)
    ap.add_argument("--concurrency",type=int,default=10)
    args=ap.parse_args()
    games=json.load(open(os.path.join(DATA,"ai_games.json"),encoding="utf-8"))
    # Only games without a cover; skip slow/anti-bot chatgpt.site hosts on this pass.
    games=[g for g in games if not g.get("cover")]
    def pri(g):
        featured = g.get("featured",0)
        playable = 1 if ("可玩" in g.get("aiStatus","") and "页面可访问" not in g.get("aiStatus","")) else 0
        slow = 1 if "chatgpt.site" in g.get("playUrl","") else 0
        return (featured*1000 + playable*100 + len(g.get("topics",[])) - slow*500)
    games.sort(key=pri, reverse=True)
    targets=games[:args.limit]
    print("skip slow hosts: %d chatgpt.site games"%sum(1 for g in games[:args.limit] if "chatgpt.site" in g.get("playUrl","")),flush=True)
    print("attempting %d AI games, concurrency=%d"%(len(targets),args.concurrency),flush=True)
    sem=asyncio.Semaphore(args.concurrency)
    results=[]
    async with async_playwright() as p:
        browser=await p.chromium.launch(executable_path=CHROME,headless=True,
            args=["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"])
        tasks=[asyncio.wait_for(capture_one(browser,g,sem),45) for g in targets]
        for i,coro in enumerate(asyncio.as_completed(tasks),1):
            try: r=await coro
            except asyncio.TimeoutError: continue
            results.append(r)
            if i%20==0:
                ok=sum(1 for x in results if x[2])
                print("  %d/%d done, %d captured, last=%s"%(i,len(targets),ok,r[1][:18]),flush=True)
        await browser.close()
    # merge results into ai_games.json. Reload the FULL catalog first: `games` was
    # filtered to cover-less targets, so writing it back would DELETE already-covered
    # games (incl. the 10 article picks). Always merge into the source of truth.
    all_games=json.load(open(os.path.join(DATA,"ai_games.json"),encoding="utf-8"))
    cmap={r[0]:r[2] for r in results if r[2]}
    for g in all_games:
        if str(g["id"]) in cmap: g["cover"]=cmap[str(g["id"])]
    json.dump(all_games,open(os.path.join(DATA,"ai_games.json"),"w",encoding="utf-8"),ensure_ascii=False,indent=1)
    with open(os.path.join(DATA,"ai-games.js"),"w",encoding="utf-8") as f:
        f.write("/* AI-made browser games (GPT-6.3 Astra collection) — generated by scripts/build_ai_games.py */\n")
        f.write("window.AI_GAMES_DATA = ")
        json.dump(all_games,f,ensure_ascii=False,separators=(",",":"))
        f.write(";\n")
    ok=sum(1 for x in results if x[2])
    print("FINISHED: %d/%d captured; total covers=%d"%(ok,len(results),sum(1 for g in all_games if g["cover"])),flush=True)


if __name__=="__main__":
    asyncio.run(main())
