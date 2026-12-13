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

FILES=$(find dist -type f | wc -l | tr -d ' ')
SIZE=$(du -sh dist | cut -f1)
echo "dist ready: ${FILES} files, ${SIZE}"
