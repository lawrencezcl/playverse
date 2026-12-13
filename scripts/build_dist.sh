#!/bin/sh
# Build the exact upload payload for Cloudflare Pages Direct Upload.
# Only ships what the site actually needs at runtime — dev artifacts
# (raw collector JSON, .bak backups, scripts/) never reach the CDN.
set -e
ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
cd "$ROOT"

rm -rf dist
mkdir -p dist/data dist/data/extra

cp index.html 404.html robots.txt sitemap.xml _headers _redirects dist/
cp -R assets category games dist/
cp data/games.js data/ops.json data/ads.json dist/data/

find dist -name ".DS_Store" -delete 2>/dev/null || true
find dist -name "*.pyc" -delete 2>/dev/null || true

# Split the 6.3 MB long tail into ~2000-game chunks.
# Shipping it as one file meant a phone had to pull 6.3 MB before the catalogue
# grew past the 600 core entries — in practice nobody scrolled that far, so the
# site claimed 12,749 games while showing 600. Chunks keep every entry reachable
# at ~230 KB (gzip) per step.
python3 - <<'PY'
import json, pathlib, re

src = pathlib.Path("data/games-extra.js").read_text(encoding="utf-8")
m = re.search(r"window\.GAMES_EXTRA\s*=\s*(\[.*?\])\s*;?\s*$", src, re.S)
games = json.loads(m.group(1)) if m else []
CHUNK = 1200
out = pathlib.Path("dist/data/extra")
n = max(1, (len(games) + CHUNK - 1) // CHUNK)
for i in range(n):
    part = games[i * CHUNK:(i + 1) * CHUNK]
    name = "chunk-%02d.js" % (i + 1)
    payload = ("window.__EXTRA_CHUNK__={i:%d,games:%s};"
               % (i + 1, json.dumps(part, ensure_ascii=False, separators=(",", ":"))))
    (out / name).write_text(payload, encoding="utf-8")
    print("  %s  %d games  %.0f KB" % (name, len(part), len(payload.encode()) / 1024))
print("extra split: %d games -> %d chunks" % (len(games), n))
PY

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
