#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Post-deploy smoke check for threejsgame.com.

Read-only: issues plain HTTP GETs against the live site and asserts the v1.1
contract (headers, deep links, data payload, redirects).

Usage:
    python3 scripts/verify_live.py            # check https://threejsgame.com
    python3 scripts/verify_live.py --base http://127.0.0.1:8000
"""
import sys, json, gzip, urllib.request, urllib.error, time

BASE = "https://threejsgame.com"
for i, a in enumerate(sys.argv):
    if a == "--base" and i + 1 < len(sys.argv):
        BASE = sys.argv[i + 1].rstrip("/")

PASS, FAIL = [], []


def get(path, timeout=45, tries=3):
    """Connection errors are retried: ~75 back-to-back TLS handshakes against the edge
    blip often enough that a single failed socket read looked like a broken deployment."""
    for n in range(tries):
        try:
            return _get_once(path, timeout)
        except Exception as e:
            if n == tries - 1:
                return 0, {}, str(e).encode()
            time.sleep(1.5)
    return 0, {}, b"unreachable"


def _get_once(path, timeout):
    req = urllib.request.Request(
        BASE + path,
        headers={"User-Agent": "playverse-smoke/1.1", "Accept-Encoding": "gzip"},
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            raw = r.read()
            if r.headers.get("Content-Encoding") == "gzip":
                try:
                    raw = gzip.decompress(raw)
                except Exception:
                    pass
            return r.status, dict(r.headers), raw
    except urllib.error.HTTPError as e:
        raw = e.read()
        if (e.headers.get("Content-Encoding") or "").lower() == "gzip":
            try:
                raw = gzip.decompress(raw)
            except Exception:
                pass
        return e.code, dict(e.headers), raw
    # a socket-level failure propagates so get() can retry it


def check(name, ok, detail=""):
    (PASS if ok else FAIL).append(name)
    print(f"  {'PASS' if ok else 'FAIL'}  {name}{('  ← ' + detail) if detail and not ok else ''}")


print(f"target: {BASE}\n")

# 1. homepage
print("[1] homepage")
st, h, body = get("/")
html = body.decode("utf-8", "replace")
check("GET / = 200", st == 200, str(st))
check("index.html is ours (PLAYVERSE)", "PLAYVERSE" in html.upper() or "playverse" in html, "brand missing")
check("no blocking games-extra.js tag", '<script src="data/games-extra.js"' not in html, "P0-01 regression")
check("player layer present", 'id="playerLayer"' in html)
check("handoff layer present", 'id="handoffLayer"' in html)
check("legal layer present", 'id="legalOverlay"' in html)

# 2. security headers
print("[2] headers")
st, h, _ = get("/")
low = {k.lower(): v for k, v in h.items()}
csp = low.get("content-security-policy", "")
check("CSP present", bool(csp))
check("CSP frame-ancestors self", "frame-ancestors 'self'" in csp)
check("CSP object-src none", "object-src 'none'" in csp)
check("X-Content-Type-Options nosniff", low.get("x-content-type-options", "").lower() == "nosniff")
check("Strict-Transport-Security", "strict-transport-security" in low)

# 3. core data payload
print("[3] data payload")
st, h, body = get("/data/games.js")
check("GET /data/games.js = 200", st == 200, str(st))
txt = body.decode("utf-8", "replace")
check("exposes __TOTAL__", "__TOTAL__" in txt)
check("exposes __PLAYABLE__", "__PLAYABLE__" in txt)
check("exposes GAMES_DATA", "GAMES_DATA" in txt)
core_bytes = len(body)
gz = len(gzip.compress(body))
check(f"core gzip <= 102400 (actual {gz:,}B)", gz <= 102400, f"{gz:,}B")

# parse counts
def grab(key):
    import re
    m = re.search(key + r"\s*=\s*(\d+)", txt)
    return int(m.group(1)) if m else None

total, playable = grab("__TOTAL__"), grab("__PLAYABLE__")
check("total > 12000", (total or 0) > 12000, str(total))
check("playable > 0", (playable or 0) > 0, str(playable))
print(f"       total={total} playable={playable} core_gzip={gz:,}B")

# 4. lazy tail payload (chunked — see build_dist.sh)
print("[4] lazy tail chunks")
st, h, body = get("/data/extra/chunk-01.js")
check("GET /data/extra/chunk-01.js = 200", st == 200, str(st))
check("chunk-01 carries games", b"__EXTRA_CHUNK__" in body, f"{len(body):,}B")
st2, _, _ = get("/data/extra/chunk-99.js")
check("missing chunk 404s (stops the loader)", st2 == 404, str(st2))

# 5. ops / ads config
print("[5] ops & ads")
st, h, body = get("/data/ops.json")
check("GET /data/ops.json = 200", st == 200, str(st))
try:
    ops = json.loads(body)
    check("ops has slots array", isinstance(ops.get("slots"), (list, dict)) or "slots" in ops, str(list(ops)[:5]))
except Exception as e:
    check("ops json parses", False, str(e))
st, h, body = get("/data/ads.json")
check("GET /data/ads.json = 200", st == 200, str(st))
try:
    ads = json.loads(body)
    check("ads disabled by default", ads.get("enabled") is False, str(ads.get("enabled")))
except Exception as e:
    check("ads json parses", False, str(e))

# 6. deep link + seo
print("[6] pages")
st, h, body = get("/games/")
check("GET /games/ container i.e. 404 or 200 handled", st in (200, 404), str(st))
# a real generated detail page
import re
st, h, sm = get("/sitemap.xml")
check("sitemap 200", st == 200, str(st))
urls = re.findall(r"<loc>([^<]+)</loc>", sm.decode("utf-8", "replace"))
print(f"       sitemap urls: {len(urls)}")
check("sitemap >= 600 urls", len(urls) >= 600, str(len(urls)))

detail = None
for u in urls:
    if "/games/" in u:
        detail = u.replace(BASE, "") if u.startswith(BASE) else None
        if detail:
            break
if detail:
    st, h, body = get(detail)
    check(f"detail page 200 ({detail})", st == 200, str(st))
    check("detail CTA points in-site ?g=", "?g=" in body.decode("utf-8", "replace"), "CTA not in-site")
else:
    print("       (no /games/ url in sitemap)")

# 7. redirects
print("[7] category pages")
for p in ["/category/puzzle", "/category/action"]:
    st, h, body = get(p)
    check(f"{p} -> 200", st == 200, str(st))
    html = body.decode("utf-8", "replace")
    check(f"{p} has content", "threejs" in html.lower(), "empty page")

# 8. 404 handling
print("[8] not-found")
st, h, body = get("/this-path-should-not-exist-9f3a2b")
nf = body.decode("utf-8", "replace")
check("unknown path returns 404 (no soft-404)", st == 404, str(st))
check("unknown path serves branded 404.html", "This page went missing" in nf, "fallback is not 404.html")
check("404 page is noindex", "noindex" in nf.lower(), "404 must not be indexed")

# 9. v1.7 contract: tightened CSP, externalised styles, new UI hooks, edge cache
print("[9] v1.7")
st, h, body = get("/")
low = {k.lower(): v for k, v in h.items()}
csp = low.get("content-security-policy", "")
check("CSP style-src 'self' (no unsafe-inline)", "style-src 'self'" in csp and "unsafe-inline" not in csp, csp[:120])
home = body.decode("utf-8", "replace")
check("homepage has search history + sync panel + a2hs hooks",
      all(x in home for x in ('id="searchHist"', 'id="syncPanel"', 'id="a2hsBanner"', 'id="offlineBar"')))
for p in ("/assets/detail.css", "/assets/category.css", "/assets/404.css"):
    st, _, b = get(p)
    check("GET %s = 200" % p, st == 200, str(st))
st, _, b = get("/assets/detail.css")
check("detail.css has guide rules", b".guide" in b)
st, _, js = get("/assets/app.js")
jt = js.decode("utf-8", "replace")
check("app.js ships v1.7 sync code + related games", "PV1-" in jt and "modalRelated" in jt)
if detail:
    st, h, body = get(detail)
    dt = body.decode("utf-8", "replace")
    lowd = {k.lower(): v for k, v in h.items()}
    check("detail page uses external detail.css (no <style>)", "/assets/detail.css" in dt and "<style" not in dt)
    check("detail page has v1.7 guide block", 'class="guide"' in dt
          and ("Similar games" in dt or "同类推荐" in dt))
    check("detail page served via edge cache handler", lowd.get("x-pv-edge") in ("HIT", "MISS"), str(lowd.get("x-pv-edge")))
st, _, body = get("/this-path-should-not-exist-9f3a2b")
check("404 page uses external 404.css (no <style>)", b"/assets/404.css" in body and b"<style" not in body)

# 10. v1.8 contract: bilingual surfaces, /embed/ framing, GEO files
print("[10] v1.8")
CJK = re.compile(r"[\u4e00-\u9fff]")
by_kind = {"zh_game": None, "zh_cat": None, "en_game": None}
for u in urls:
    rel = u.replace(BASE, "") if u.startswith(BASE) else u
    if "/zh/games/" in rel and not by_kind["zh_game"]:
        by_kind["zh_game"] = rel
    elif "/zh/category/" in rel and not by_kind["zh_cat"]:
        by_kind["zh_cat"] = rel
    elif "/games/g-" in rel and not by_kind["en_game"]:
        by_kind["en_game"] = rel
check("sitemap carries /zh/ twins", bool(by_kind["zh_game"]) and bool(by_kind["zh_cat"]),
      str(len([u for u in urls if "/zh/" in u])))

# the frameable player document — Cloudflare does NOT apply _headers to Functions,
# so this route must carry its own relaxed framing policy
st, h, body = get("/embed/g-76954504")
lowe = {k.lower(): v for k, v in h.items()}
cspe = lowe.get("content-security-policy", "")
check("GET /embed/g-<id> = 200", st == 200, str(st))
check("embed CSP allows any ancestor", "frame-ancestors *" in cspe, cspe[-90:])
check("embed response has no X-Frame-Options", "x-frame-options" not in lowe, str(lowe.get("x-frame-options")))
check("embed is noindex", "noindex" in lowe.get("x-robots-tag", "").lower(), str(lowe.get("x-robots-tag")))
check("embed serves the SPA shell", b'playerLayer' in body and b"assets/app.js" in body)
check("embed edge-cache handler answered", lowe.get("x-pv-edge") in ("HIT", "MISS"), str(lowe.get("x-pv-edge")))
check("embed is cacheable", "max-age=3600" in lowe.get("cache-control", ""), lowe.get("cache-control", ""))
st, _, _ = get("/embed/g-0abc")
check("malformed embed id 404s", st == 404, str(st))

# ... and the rest of the site must still refuse to be framed
st, h, _ = get("/")
lowh = {k.lower(): v for k, v in h.items()}
csp0 = lowh.get("content-security-policy", "")
check("home CSP still frame-ancestors 'self'", "frame-ancestors 'self'" in csp0, csp0[-90:])
check("home has exactly one frame-ancestors directive", csp0.count("frame-ancestors") == 1, csp0)
check("home keeps X-Frame-Options SAMEORIGIN",
      lowh.get("x-frame-options", "").upper() == "SAMEORIGIN", str(lowh.get("x-frame-options")))

if by_kind["zh_game"]:
    st, h, body = get(by_kind["zh_game"])
    zt = body.decode("utf-8", "replace")
    check("zh detail page 200", st == 200, str(st))
    check("zh page declares zh-CN", 'lang="zh-CN"' in zt, by_kind["zh_game"])
    check("zh page points back at the English twin", 'hreflang="en"' in zt and 'hreflang="x-default"' in zt)
if by_kind["zh_cat"]:
    st, _, body = get(by_kind["zh_cat"])
    check("zh category page 200", st == 200, str(st))
if by_kind["en_game"]:
    st, _, body = get(by_kind["en_game"])
    et = re.sub(r'(?:href|src|item)="[^"]*"', "", body.decode("utf-8", "replace"))
    et = re.sub(r"https?://[^\"\ <]+", "", et)
    leaked = CJK.findall(et)
    check("English game page has no CJK in copy", not leaked, "".join(leaked[:8]))

# GEO / AI-crawler surface
st, h, body = get("/llms.txt")
lt = body.decode("utf-8", "replace")
check("GET /llms.txt = 200", st == 200, str(st))
check("llms.txt states the catalogue + play URL pattern", "PLAYVERSE" in lt and "/games/g-" in lt)
check("llms.txt is bilingual", bool(CJK.search(lt)))
st, _, body = get("/robots.txt")
rt = body.decode("utf-8", "replace")
check("robots disallows /embed/", "Disallow: /embed/" in rt, rt[:80])
check("robots allows AI crawlers", all(x in rt for x in ("GPTBot", "ClaudeBot", "PerplexityBot")), "")
st, h, _ = get("/assets/og-cover-zh.png")
check("Chinese OG card exists", st == 200, str(st))
st, h, _ = get("/sw.js")
check("sw.js served no-store", "no-store" in {k.lower(): v for k, v in h.items()}.get("cache-control", ""),
      str({k.lower(): v for k, v in h.items()}.get("cache-control")))

# bilingual copy in the runtime data files (ops.slots is a dict of slot objects,
# ads.slots is a list whose entries each carry a fallback block)
st, _, body = get("/data/ops.json")
check("GET /data/ops.json = 200", st == 200, str(st))
if st == 200:
    try:
        slots = list((json.loads(body).get("slots") or {}).values())
        check("ops slots carry English copy", len(slots) >= 3 and all(x.get("title_en") for x in slots),
              ",".join(sorted({k for x in slots for k in x})[:6]))
    except Exception as e:
        check("ops json parses", False, str(e))
st, _, body = get("/data/ads.json")
check("GET /data/ads.json = 200", st == 200, str(st))
if st == 200:
    try:
        raw = json.loads(body).get("slots")
        vals = list(raw.values()) if isinstance(raw, dict) else list(raw or [])
        fb = [x.get("fallback") or {} for x in vals if isinstance(x, dict)]
        check("ad fallbacks carry English copy", len(fb) >= 3 and all(f.get("title_en") for f in fb),
              str([list(f)[:3] for f in fb][:1]))
    except Exception as e:
        check("ads json parses", False, str(e))

print("\n" + "=" * 56)
print(f"RESULT: {len(PASS)} passed, {len(FAIL)} failed")
if FAIL:
    print("failed:")
    for f in FAIL:
        print("  -", f)
    sys.exit(1)
print("live site matches the v1.1 contract ✅")
