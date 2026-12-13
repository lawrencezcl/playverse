#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Deploy PLAYVERSE to Cloudflare Pages (Direct Upload).

Supports both auth styles:
  1) API Token  (recommended):  export CF_API_TOKEN=...  [CF_ACCOUNT=...]  [CF_PROJECT=...]
  2) Global Key (legacy):       export CF_EMAIL=... CF_KEY=...  CF_ACCOUNT=...

If CF_ACCOUNT / CF_PROJECT are omitted the script auto-discovers them:
it lists the accounts the token can see, then lists Pages projects and picks the
one whose custom domain matches CF_DOMAIN (default threejsgame.com).

Usage:
    python3 scripts/deploy_cf.py --dry-run       # show what would be uploaded
    python3 scripts/deploy_cf.py                 # auto-discover + deploy
"""
import os, sys, json, hashlib, mimetypes, urllib.request, urllib.error

TOKEN = os.environ.get("CF_API_TOKEN", "") or os.environ.get("CLOUDFLARE_API_TOKEN", "")
EMAIL = os.environ.get("CF_EMAIL", "")
KEY = os.environ.get("CF_KEY", "")
ACCOUNT = os.environ.get("CF_ACCOUNT", "") or os.environ.get("CLOUDFLARE_ACCOUNT_ID", "")
PROJECT = os.environ.get("CF_PROJECT", "")
DOMAIN = os.environ.get("CF_DOMAIN", "threejsgame.com")
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
API = "https://api.cloudflare.com/client/v4"

# never upload these
SKIP_DIRS = {".git", ".wrangler", "node_modules", "__pycache__", ".venv"}
SKIP_FILES = {
    "data/games.full.json", "data/games.json", "data/games.prefilter.bak.json",
    "data/collect.stats.json", "data/shot.log", ".DS_Store", ".gitignore",
    "README.md", "产品评估报告.md",
}
SKIP_PREFIX = ("scripts/", ".workbuddy/")


def headers(extra=None):
    h = {"Content-Type": "application/json"}
    if TOKEN:
        h["Authorization"] = "Bearer " + TOKEN
    else:
        h["X-Auth-Email"] = EMAIL
        h["X-Auth-Key"] = KEY
    if extra:
        h.update(extra)
    return h


def api(method, path, body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(API + path, data=data, headers=headers(), method=method)
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        raw = e.read().decode()
        print(f"[http {e.code}] {raw[:400]}")
        try:
            return json.loads(raw)
        except Exception:
            return {"success": False, "errors": [{"message": raw[:300]}]}


def discover_account():
    global ACCOUNT
    if ACCOUNT:
        return True
    d = api("GET", "/accounts?per_page=50")
    rows = d.get("result") or []
    if not rows:
        print("❌ cannot list accounts — token lacks Account:Read or is invalid")
        print("   errors:", d.get("errors"))
        return False
    if len(rows) == 1:
        ACCOUNT = rows[0]["id"]
        print(f"account auto-selected: {rows[0]['name']} ({ACCOUNT})")
        return True
    print("multiple accounts visible, set CF_ACCOUNT to one of:")
    for r in rows:
        print(f"   {r['id']}  {r['name']}")
    return False


def discover_project():
    global PROJECT
    if PROJECT:
        return True
    d = api("GET", f"/accounts/{ACCOUNT}/pages/projects?per_page=100")
    projects = d.get("result") or []
    if not projects:
        print("❌ no Pages projects found for this account")
        print("   errors:", d.get("errors"))
        return False
    for p in projects:
        for dom in (p.get("domains") or []):
            if isinstance(dom, str) and DOMAIN in dom:
                PROJECT = p["name"]
                print(f"project matched by domain {DOMAIN}: {PROJECT}")
                return True
    for p in projects:
        if DOMAIN.split(".")[0] in (p.get("subdomain") or ""):
            PROJECT = p["name"]
            print(f"project matched by subdomain: {PROJECT}")
            return True
    print(f"⚠️ no project bound to {DOMAIN}. Available projects:")
    for p in projects:
        print(f"   {p['name']:<28} subdomain={p.get('subdomain')}  domains={p.get('domains')}")
    if len(projects) == 1:
        PROJECT = projects[0]["name"]
        print(f"falling back to the only project: {PROJECT}")
        return True
    return False


def collect_files():
    out = []
    for dirpath, dirnames, filenames in os.walk(ROOT):
        dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS]
        for fn in filenames:
            ap = os.path.join(dirpath, fn)
            rel = os.path.relpath(ap, ROOT).replace(os.sep, "/")
            if rel in SKIP_FILES or rel.startswith(SKIP_PREFIX):
                continue
            if fn == ".DS_Store" or fn.endswith((".pyc", ".log", ".bak")):
                continue
            out.append((rel, ap))
    out.sort()
    return out


def sha256_file(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def mime_of(rel):
    mt = mimetypes.guess_type(rel)[0]
    if not mt:
        if rel.endswith((".js", ".mjs")):
            mt = "application/javascript"
        elif rel.endswith(".html"):
            mt = "text/html"
        elif rel.endswith(".json"):
            mt = "application/json"
        elif rel.endswith(".css"):
            mt = "text/css"
        elif rel.endswith(".svg"):
            mt = "image/svg+xml"
        elif rel.endswith(".webp"):
            mt = "image/webp"
        elif rel.endswith((".jpg", ".jpeg")):
            mt = "image/jpeg"
        elif rel.endswith(".png"):
            mt = "image/png"
        elif rel.endswith(".xml"):
            mt = "application/xml"
        elif rel.endswith(".txt"):
            mt = "text/plain"
        else:
            mt = "application/octet-stream"
    return mt


def upload(files):
    total = sum(os.path.getsize(p) for _, p in files)
    print(f"uploading {len(files)} files, {total/1024/1024:.1f} MB total")

    d = api("POST", f"/accounts/{ACCOUNT}/pages/projects/{PROJECT}/uploads")
    if not d.get("success"):
        print("❌ start upload failed:", d.get("errors"))
        return False
    session = d["result"]
    jwt, uid = session.get("jwt"), session.get("id")
    print(f"upload session: {uid}")

    boundary = "----PlayverseBoundary7MA4YWxkTrZu0gW"
    entries, parts = [], []
    for rel, path in files:
        with open(path, "rb") as f:
            content = f.read()
        mt = mime_of(rel)
        entries.append({"path": rel, "hash": sha256_file(path), "size": len(content), "mimeType": mt})
        parts.append(
            f'--{boundary}\r\nContent-Disposition: form-data; name="{rel}"; filename="{rel}"\r\n'
            f"Content-Type: {mt}\r\n\r\n".encode() + content + b"\r\n"
        )
    head = (
        f'--{boundary}\r\nContent-Disposition: form-data; name="manifest"\r\n'
        f"Content-Type: application/json\r\n\r\n"
    ).encode() + json.dumps(entries).encode() + b"\r\n"
    body = head + b"".join(parts) + f"--{boundary}--\r\n".encode()

    req = urllib.request.Request(
        f"https://upload.cloudflare.com/pages/{jwt}",
        data=body,
        headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=600) as r:
            up = json.loads(r.read().decode())
        print("upload ok:", json.dumps(up, ensure_ascii=False)[:300])
    except urllib.error.HTTPError as e:
        print("❌ upload http error:", e.code, e.read().decode()[:400])
        return False

    d = api("POST", f"/accounts/{ACCOUNT}/pages/projects/{PROJECT}/uploads/{uid}", {})
    if not d.get("success"):
        print("❌ complete failed:", d.get("errors"))
        return False
    res = d["result"]
    print("\n✅ deployed")
    print("   url:", res.get("url"))
    print("   id :", res.get("id"))
    print("   env:", res.get("environment"))
    return True


def main():
    files = collect_files()
    if "--dry-run" in sys.argv:
        for rel, p in files:
            print(f"  {os.path.getsize(p):>10,}  {rel}")
        print(f"{len(files)} files, {sum(os.path.getsize(p) for _, p in files)/1024/1024:.1f} MB")
        return
    if not (TOKEN or (EMAIL and KEY)):
        print("❌ missing credentials.")
        print("   API Token : export CF_API_TOKEN=<token with Account:Read + Cloudflare Pages:Edit>")
        print("   legacy    : export CF_EMAIL=... CF_KEY=...")
        sys.exit(2)
    if not discover_account() or not discover_project():
        sys.exit(1)
    if not upload(files):
        sys.exit(1)


if __name__ == "__main__":
    main()
