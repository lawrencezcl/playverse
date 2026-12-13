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


def get(path, timeout=45):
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
    except Exception as e:
        return 0, {}, str(e).encode()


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
check("unknown path serves branded 404.html", "页面走丢了" in nf, "fallback is not 404.html")
check("404 page is noindex", "noindex" in nf.lower(), "404 must not be indexed")

print("\n" + "=" * 56)
print(f"RESULT: {len(PASS)} passed, {len(FAIL)} failed")
if FAIL:
    print("failed:")
    for f in FAIL:
        print("  -", f)
    sys.exit(1)
print("live site matches the v1.1 contract ✅")
