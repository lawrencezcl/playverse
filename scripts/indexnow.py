#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Ping IndexNow with the URLs listed in sitemap.xml.

IndexNow participants (Bing, Yandex, Seznam, Naver, and the crawlers behind
Copilot/Perplexity) accept new URLs from the site owner with no account and no
verification beyond a key file served from the site root — so this works the
day a deploy lands, while Search Console access waits on a human. Google is not
an IndexNow participant, so this complements the GSC sitemap submission, it does
not replace it.

Usage:
    python3 scripts/indexnow.py                # every URL in sitemap.xml
    python3 scripts/indexnow.py --limit 3000   # first 3000 (homepage first)
"""
import argparse, glob, html, json, os, re, sys, urllib.error, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = "threejsgame.com"
ENDPOINT = "https://api.indexnow.org/indexnow"
BATCH = 5000  # the API caps a urlList at 10,000 entries


def read_key():
    files = sorted(glob.glob(os.path.join(ROOT, "indexnow", "*.txt")))
    if not files:
        sys.exit("no key file under indexnow/ — create indexnow/<32-hex>.txt holding that hex")
    key = open(files[0], encoding="utf-8").read().strip()
    if not re.fullmatch(r"[0-9a-f]{32}", key):
        sys.exit("indexnow key must be 32 lowercase hex chars, got %r" % key[:40])
    return key


def read_urls():
    xml = open(os.path.join(ROOT, "sitemap.xml"), encoding="utf-8").read()
    urls = [html.unescape(u).strip() for u in re.findall(r"<loc>(.*?)</loc>", xml)]
    return [u for u in urls if SITE in u]


def post(key, urls):
    body = json.dumps({
        "host": SITE,
        "key": key,
        "keyLocation": "https://%s/%s.txt" % (SITE, key),
        "urlList": urls,
    }).encode()
    req = urllib.request.Request(ENDPOINT, data=body, method="POST",
                                headers={"Content-Type": "application/json; charset=utf-8"})
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            return r.status, ""
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode()[:300]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int, default=0, help="submit at most N urls (0 = all)")
    args = ap.parse_args()

    key = read_key()
    urls = read_urls()
    if args.limit:
        urls = urls[: args.limit]
    print("key %s…  submitting %d urls from sitemap.xml" % (key[:8], len(urls)))
    for i in range(0, len(urls), BATCH):
        chunk = urls[i:i + BATCH]
        status, detail = post(key, chunk)
        # 200 = accepted, 202 = partially accepted, 400 = malformed key/file
        print("  batch %d-%d -> HTTP %d %s" % (i, i + len(chunk) - 1, status, detail))
        if status not in (200, 202):
            sys.exit("IndexNow rejected the batch; the key file must be reachable at "
                     "https://%s/%s.txt after the deploy" % (SITE, key))


if __name__ == "__main__":
    main()
