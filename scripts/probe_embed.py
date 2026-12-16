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
import socket
import ssl
import sys
import urllib.error
import urllib.parse
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BAK = os.path.join(ROOT, "data", "games.prefilter.bak.json")
GAMES = os.path.join(ROOT, "data", "games.js")
CATALOG = os.path.join(ROOT, "data", "games.json")
OUT = os.path.join(ROOT, "data", "embed_probe.json")

UA = ("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")
TIMEOUT = 6
WORKERS = 64

# Hosts that are repositories / doc sites rather than the game itself.
SKIP_HOSTS = (
    "github.com", "gitlab.com", "bitbucket.org", "sourceforge.net",
    "npmjs.com", "pypi.org", "crates.io",
)


def norm_host(host):
    """Canonical host key: lower-case, no leading www. (matches clean_data.py)."""
    host = (host or "").strip().lower()
    if host.startswith("www."):
        host = host[4:]
    return host


def load_play_urls():
    """Collect playUrl per host for the WHOLE catalogue (core + long tail).

    Originally this only read the 600-entry core bundle. That left 7,500+ hosts
    unprobed, so every long-tail game fell back to the static suffix whitelist
    and ~44% of the catalogue had no embed verdict at all (TD-9: long-tail
    embed success rate). The 12-15 traffic review showed 482 of the 922 live
    long-tail entries that external traffic still requests have no embed flag,
    so those visitors hit the outbound handoff page instead of playing in-site.

    data/games.json (clean full catalog) is the source; games.js is the fallback.
    """
    urls = {}
    if os.path.exists(CATALOG):
        try:
            data = json.load(open(CATALOG, encoding="utf-8"))
        except Exception:
            data = []
    else:
        data = []
    if not data:
        raw = open(GAMES, encoding="utf-8").read()
        m = re.search(r"window\.GAMES_DATA\s*=\s*(\[.*?\]);", raw, re.S)
        data = json.loads(m.group(1)) if m else []
    for g in data:
        u = (g.get("playUrl") or "").strip()
        if not u.startswith("http"):
            continue
        host = norm_host(urllib.parse.urlparse(u).netloc)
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
    # v1.7 FIX-06: a hostname with no DNS record at all can never serve a game
    # -> a real "not embeddable" verdict (0), not an unknown (-1). Hosts whose
    # DNS is hijacked/missing still fail later as network errors and stay -1.
    try:
        socket.getaddrinfo(host, 443, proto=socket.IPPROTO_TCP)
    except socket.gaierror:
        return host, {"embed": 0, "reason": "dns:nxdomain", "status": 0, "final": url}
    except Exception:
        pass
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
        # Network failures are NOT a framing verdict: the probe host may be
        # geo-blocked / rate-limited / behind a resetting middlebox (seen in the
        # 2026-12-15 full sweep: 1,541 URLError, incl. live *.vercel.app and
        # itch.io games). Mark -1 = unknown so clean_data falls back to the
        # host heuristic instead of demoting a working game to the handoff page.
        return host, {"embed": -1, "reason": f"error:{type(e).__name__}", "status": 0, "final": url}


def main():
    urls = load_play_urls()
    prev = {}
    if os.path.exists(OUT):
        try:
            prev = json.load(open(OUT, encoding="utf-8"))
        except Exception:
            prev = {}
    # normalise legacy "www." keys so lookups in clean_data.py always hit
    known = {}
    for k, v in prev.items():
        known.setdefault(norm_host(k), v)

    # Only probe hosts that have no verdict yet. Re-probing all 560+ core hosts
    # every run was slow and could flap a verdict on a single bad response.
    # v1.7 FIX-06: --retry-unknown re-probes only hosts whose last verdict was
    # -1 (network error). Use it from a network that can reach *.vercel.app /
    # *.itch.io (the 2026-12-16 local network could not: DNS answered but the
    # TLS handshake never completed, so all 1,566 stayed unknown).
    retry_unknown = "--retry-unknown" in sys.argv
    pos = [a for a in sys.argv[1:] if not a.startswith("--")]
    if retry_unknown:
        items = sorted((h, u) for h, u in urls.items() if known.get(h, {}).get("embed") == -1)
        print(f"retry-unknown: {len(items)} hosts with embed=-1 will be re-probed", flush=True)
    else:
        items = sorted((h, u) for h, u in urls.items() if h not in known)
    limit = int(pos[0]) if pos else 0
    if limit:
        items = items[:limit]
    print(f"catalogue hosts {len(urls)}, already probed {len(known)}, probing {len(items)} ...", flush=True)

    out = dict(known)
    done = 0
    with cf.ThreadPoolExecutor(max_workers=WORKERS) as pool:
        for host, res in pool.map(probe, items):
            out[host] = res
            done += 1
            if done % 100 == 0:
                print(f"  {done}/{len(items)}", flush=True)

    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=0, sort_keys=True)

    yes = sum(1 for v in out.values() if v.get("embed") == 1)
    unk = sum(1 for v in out.values() if v.get("embed") == -1)
    print(f"\nwrote {OUT}: {len(out)} hosts, embeddable {yes} "
          f"({yes * 100 // max(1, len(out))}%), unknown/network-error {unk}")
    from collections import Counter
    for reason, n in Counter(v["reason"].split("/")[-1] for v in out.values()).most_common(12):
        print(f"  {reason:<26} {n}")


if __name__ == "__main__":
    main()
