#!/bin/sh
# Build the exact upload payload for Cloudflare Pages Direct Upload.
# Only ships what the site actually needs at runtime — dev artifacts
# (raw collector JSON, .bak backups, scripts/) never reach the CDN.
set -e
ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
cd "$ROOT"

rm -rf dist
mkdir -p dist/data

cp index.html 404.html robots.txt sitemap.xml _headers _redirects dist/
cp -R assets category games dist/
cp data/games.js data/games-extra.js data/ops.json data/ads.json dist/data/

find dist -name ".DS_Store" -delete 2>/dev/null || true
find dist -name "*.pyc" -delete 2>/dev/null || true

# Content-hash cache buster.
# app.js / style.css keep fixed filenames, so the edge may serve a stale copy
# after a deploy (seen in practice: age=408 on an old app.js while index.html
# was already new). Bumping ?v= from the file contents makes every deploy
# self-invalidating — no manual version bump to forget.
python3 - <<'PY'
import hashlib, pathlib, re

h = hashlib.md5()
for f in ("assets/app.js", "assets/style.css"):
    h.update(pathlib.Path(f).read_bytes())
v = h.hexdigest()[:8]

pat = re.compile(r"(assets/(?:app\.js|style\.css))\?v=[^\"']*")
for page in ("dist/index.html", "dist/404.html"):
    p = pathlib.Path(page)
    s = p.read_text(encoding="utf-8")
    new, n = pat.subn(lambda m: f"{m.group(1)}?v={v}", s)
    if n:
        p.write_text(new, encoding="utf-8")
    print(f"{page}: {n} reference(s) -> v={v}")
PY

FILES=$(find dist -type f | wc -l | tr -d ' ')
SIZE=$(du -sh dist | cut -f1)
echo "dist ready: ${FILES} files, ${SIZE}"
