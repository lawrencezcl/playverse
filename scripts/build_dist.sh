#!/bin/sh
# Build the exact upload payload for Cloudflare Pages Direct Upload.
# Only ships what the site actually needs at runtime — dev artifacts
# (raw collector JSON, .bak backups, scripts/) never reach the CDN.
set -e
ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
cd "$ROOT"

rm -rf dist
mkdir -p dist/data dist/data/extra

cp index.html 404.html robots.txt sitemap.xml llms.txt _headers _redirects ga.js dist/
cp manifest.webmanifest sw.js dist/
cp -R assets category games dist/
if [ -d compare ]; then cp -R compare dist/; fi
# First-party remakes: players stay on this origin instead of jumping to author sites.
if [ -d play ]; then cp -R play dist/; fi
# Play JS/CSS keep fixed names, and the zone Browser Cache TTL can hold them for
# hours after a deploy. Stamp each game's own content hash onto its HTML refs.
python3 - <<'PY'
import hashlib, pathlib, re
root = pathlib.Path("dist/play")
if root.is_dir():
    for game in sorted(p for p in root.iterdir() if p.is_dir()):
        h = hashlib.md5()
        for name in ("game.js", "game.css"):
            f = game / name
            if f.exists():
                h.update(f.read_bytes())
        v = h.hexdigest()[:8]
        page = game / "index.html"
        if not page.exists():
            continue
        s = page.read_text(encoding="utf-8")
        s = re.sub(r'(href=")(game\.css)(?:\?v=[^"]*)?(")', r'\1\2?v=%s\3' % v, s)
        s = re.sub(r'(src=")(game\.js)(?:\?v=[^"]*)?(")', r'\1\2?v=%s\3' % v, s)
        page.write_text(s, encoding="utf-8")
        print("  play/%s assets -> v=%s" % (game.name, v))
PY
# zh twins from scripts/seo.py (--lang zh): the Chinese UI is runtime-only on the SPA,
# but a crawler/answer engine needs real Chinese URLs to cite.
if [ -d zh ]; then cp -R zh dist/; fi
cp data/games.js data/ai-games.js data/ai-games-top20.json data/ops.json data/ads.json dist/data/

# Webmaster verification files. Search Console, Bing and Baidu all insist the
# token file must be served from the site root, but this script ships an
# explicit allow-list — so a file dropped into the repo root never reached the
# CDN and the verification could never complete.
for f in google*.html BingSiteAuth.xml baidu_verify_codeva-*.html baidu_verify_code-*.html; do
  if [ -f "$f" ]; then cp "$f" dist/; echo "  verification file: $f"; fi
done
# IndexNow key file: the engine reads https://threejsgame.com/<key>.txt to prove
# the ping came from the site owner, so it has to live at the site root.
if [ -d indexnow ]; then cp indexnow/*.txt dist/; echo "  indexnow key file(s): $(ls indexnow | wc -l | tr -d ' ')"; fi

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
    payload = ("window.__EXTRA_CHUNK__={i:%d,total:%d,games:%s};"
               % (i + 1, n, json.dumps(part, ensure_ascii=False, separators=(",", ":"))))
    (out / name).write_text(payload, encoding="utf-8")
    print("  %s  %d games  %.0f KB" % (name, len(part), len(payload.encode()) / 1024))
print("extra split: %d games -> %d chunks" % (len(games), n))

# id -> chunk index (0 = core first-paint catalogue). Two consumers:
#  - functions/games/[id].js: decides whether a legacy /games/g-<id> 404 is a
#    live long-tail entry that should 301 to the SPA deep link;
#  - assets/app.js: ?g=<id>&c=<chunk> deep link loads exactly one chunk.
core_src = pathlib.Path("data/games.js").read_text(encoding="utf-8")
cm = re.search(r"window\.GAMES_DATA\s*=\s*(\[.*?\])\s*;?\s*$", core_src, re.S)
core = json.loads(cm.group(1)) if cm else []
index_lines = []
index_lines.extend("%s 0" % g["id"] for g in core)
index_lines.extend("%s %d" % (g["id"], i // CHUNK + 1) for i, g in enumerate(games))
# AI-made games ship in the first-paint ai-games.js bundle (chunk 0), so deep links
# to them must resolve too.
ai_src = pathlib.Path("data/ai-games.js")
if ai_src.exists():
    am = re.search(r"AI_GAMES_DATA\s*=\s*(\[.*?\])\s*;?\s*$", ai_src.read_text(encoding="utf-8"), re.S)
    ai_games = json.loads(am.group(1)) if am else []
    index_lines.extend("%s 0" % g["id"] for g in ai_games)
else:
    ai_games = []
(pathlib.Path("dist/data") / "game-index.tsv").write_text(
    "\n".join(index_lines) + "\n", encoding="utf-8")
print("game-index.tsv: %d ids (core %d + extra %d + ai %d)" % (len(index_lines), len(core), len(games), len(ai_games)))
PY

# Content-hash cache buster.
# app.js / style.css / data/games.js keep FIXED filenames, and the zone's
# "Browser Cache TTL" (4h) overrides whatever max-age _headers asks for — so a
# deploy can leave a browser running old JS against new HTML (seen in practice:
# age=408 HIT on a stale app.js). Deriving ?v= from the file contents makes
# every deploy self-invalidating: no manual version to forget.
python3 - <<'PY'
import hashlib, pathlib, re

h = hashlib.md5()
# data/games.js belongs in the hash: it is versioned by the SAME ?v=, so if the
# catalogue changes without a new v, ?v= keeps pointing at a 4h-cached copy of
# the old data (happened: 12,663 entries served after a 12,644 build).
# data/games-extra.js also shares the same ?v= via the split chunk files (their
# embed verdicts/play URLs change with TD-9 probes), so it must count too.
for f in ("assets/app.js", "assets/style.css", "data/games.js", "data/games-extra.js", "data/ai-games.js"):
    h.update(pathlib.Path(f).read_bytes())
v = h.hexdigest()[:8]

# 1) rewrite the ?v= already present on the versioned assets
pat_asset = re.compile(r"(assets/(?:app\.js|style\.css))\?v=[^\"']*")
# 2) data/games.js has no query yet — add one. app.js reuses this same ?v= for
#    data/extra/chunk-NN.js (fixed names, same 4h TTL problem).
pat_data = re.compile(r'(src=)"(/?)data/games\.js"')   # leading / kept: /embed/ depth

# the service worker carries the same hash: a new build = a new cache name,
# which is what evicts the previous shell instead of leaving it to rot.
sw = pathlib.Path("dist/sw.js")
t = sw.read_text(encoding="utf-8")
t2, n_sw = re.subn(r"const V = '[^']*';", "const V = '%s';" % v, t, count=1)
sw.write_text(t2, encoding="utf-8")
print("dist/sw.js: V=%s (%d)" % (v, n_sw))

for page in ("dist/index.html", "dist/404.html"):
    p = pathlib.Path(page)
    s = p.read_text(encoding="utf-8")
    s, n1 = pat_asset.subn(lambda m: "%s?v=%s" % (m.group(1), v), s)
    s, n2 = pat_data.subn(lambda m: '%s"%sdata/games.js?v=%s"' % (m.group(1), m.group(2), v), s)
    pat_ai = re.compile(r'(src=)"(/?)data/ai-games\.js"')
    s, n3 = pat_ai.subn(lambda m: '%s"%sdata/ai-games.js?v=%s"' % (m.group(1), m.group(2), v), s)
    p.write_text(s, encoding="utf-8")
    print("%s: assets x%d, games.js x%d, ai-games.js x%d -> v=%s" % (page, n1, n2, n3, v))
PY

FILES=$(find dist -type f | wc -l | tr -d ' ')
SIZE=$(du -sh dist | cut -f1)
echo "dist ready: ${FILES} files, ${SIZE}"
