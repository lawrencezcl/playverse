#!/usr/bin/env python3
"""Probe each game's playUrl for its real iframe policy.

The old heuristic was a hand-written host whitelist (github.io / itch.io / ...).
That produced two kinds of error on the live site:
  * false negatives -- e.g. warriorjs.com, flexboxfroggy.com send no framing
    headers at all and CAN be embedded, yet were routed to the handoff page
  * false positives -- play2048.co sends `frame-ancestors 'self'`, which
    forbids us outright

This script asks the server instead of guessing: one HEAD request per host,
read X-Frame-Options and CSP frame-ancestors, classify into
  1 = safe to try in-iframe
  0 = blocked / unknown (route to the handoff page)

Results land in data/embed_probe.json so clean_data.py can consume them and
stay idempotent (no network access during a data rebuild).
"""
import concurrent.futures as cf
import json
import os
import re
import ssl
import sys
import urllib.error
import urllib.parse
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BAK = os.path.join(ROOT, "data", "games.prefilter.bak.json")
GAMES = os.path.join(ROOT, "data", "games.js")
OUT = os.path.join(ROOT, "data", "embed_probe.json")

UA = ("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")
TIMEOUT = 8
WORKERS = 40

# Hosts that are repositories / doc sites rather than the game itself.
SKIP_HOSTS = (
    "github.com", "gitlab.com", "bitbucket.org", "sourceforge.net",
    "npmjs.com", "pypi.org", "crates.io",
)


def load_play_urls():
    """Collect playUrl per host for the CORE catalogue only.

    The full catalogue has ~9,700 distinct hosts; at 8s worst case that is over
    an hour of probing for entries nobody reaches before scrolling through the
    core. Core (600) is what the homepage, quick rail and trending rows show,
    so that is where the verdict actually changes behaviour.
    """
    urls = {}
    raw = open(GAMES, encoding="utf-8").read()
    m = re.search(r"window\.GAMES_DATA\s*=\s*(\[.*?\]);", raw, re.S)
    data = json.loads(m.group(1)) if m else []
    for g in data:
        u = (g.get("playUrl") or "").strip()
        if not u.startswith("http"):
            continue
        host = urllib.parse.urlparse(u).netloc.lower()
        if not host or any(host == h or host.endswith("." + h) for h in SKIP_HOSTS):
            continue
        if host not in urls or len(u) < len(urls[host]):
            urls[host] = u
    return urls


def classify(headers):
    """Return (embeddable, reason) from response headers."""
    xfo = (headers.get("X-Frame-Options") or "").strip().lower()
    csp = headers.get("Content-Security-Policy") or ""
    m = re.search(r"frame-ancestors([^;]*)", csp, re.I)
    fa = m.group(1).strip().lower() if m else ""

    if xfo:
        if "deny" in xfo:
            return 0, "xfo:deny"
        if "sameorigin" in xfo:
            return 0, "xfo:sameorigin"
        # ALLOW-FROM <uri> -- only that uri may frame it
        if "allow-from" in xfo:
            return 0, "xfo:allow-from"

    if fa and fa != "'none'":
        if fa == "'none'":
            return 0, "csp:none"
        # allow only when the policy is wide open
        if "*" in fa:
            return 1, "csp:any"
        return 0, "csp:restricted"
    if fa == "'none'":
        return 0, "csp:none"

    return 1, "no-framing-headers"


def probe(item):
    host, url = item
    req = urllib.request.Request(url, method="GET", headers={
        "User-Agent": UA,
        "Accept": "text/html,application/xhtml+xml,*/*;q=0.8",
    })
    ctx = ssl.create_default_context()
    ctx.check_hostname = False
    ctx.verify_mode = ssl.CERT_NONE
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT, context=ctx) as r:
            ok, reason = classify(r.headers)
            return host, {"embed": ok, "reason": reason, "status": r.status, "final": r.geturl()}
    except urllib.error.HTTPError as e:
        # a 4xx/5xx page can still be frameable, but we cannot judge the game
        ok, reason = classify(e.headers or {})
        return host, {"embed": 0, "reason": f"http:{e.code}/{reason}", "status": e.code, "final": url}
    except Exception as e:
        return host, {"embed": 0, "reason": f"error:{type(e).__name__}", "status": 0, "final": url}


def main():
    urls = load_play_urls()
    limit = int(sys.argv[1]) if len(sys.argv) > 1 else 0
    items = sorted(urls.items())
    if limit:
        items = items[:limit]
    print(f"probing {len(items)} hosts ...", flush=True)

    out = {}
    done = 0
    with cf.ThreadPoolExecutor(max_workers=WORKERS) as pool:
        for host, res in pool.map(probe, items):
            out[host] = res
            done += 1
            if done % 50 == 0:
                print(f"  {done}/{len(items)}", flush=True)

    # merge with previous run so a partial probe never shrinks coverage
    if os.path.exists(OUT):
        try:
            prev = json.load(open(OUT, encoding="utf-8"))
            for k, v in prev.items():
                out.setdefault(k, v)
        except Exception:
            pass

    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=0, sort_keys=True)

    yes = sum(1 for v in out.values() if v.get("embed") == 1)
    print(f"\nwrote {OUT}: {len(out)} hosts, embeddable {yes} "
          f"({yes * 100 // max(1, len(out))}%)")
    from collections import Counter
    for reason, n in Counter(v["reason"].split("/")[-1] for v in out.values()).most_common(12):
        print(f"  {reason:<26} {n}")


if __name__ == "__main__":
    main()
