#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Deploy the static site to Cloudflare Pages via the Direct Upload API.

Auth is read from environment variables CF_EMAIL / CF_KEY / CF_ACCOUNT so
credentials are never written to disk or committed.
"""
import os, sys, json, hashlib, mimetypes, subprocess, urllib.request, urllib.error

EMAIL = os.environ.get("CF_EMAIL", "")
KEY = os.environ.get("CF_KEY", "")
ACCOUNT = os.environ.get("CF_ACCOUNT", "")
PROJECT = os.environ.get("CF_PROJECT", "playverse")
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
API = "https://api.cloudflare.com/client/v4"

HEADERS = {
    "X-Auth-Email": EMAIL,
    "X-Auth-Key": KEY,
    "Content-Type": "application/json",
}


def api(method, path, body=None, headers=None):
    url = API + path
    data = None
    if body is not None:
        data = json.dumps(body).encode()
    h = dict(HEADERS)
    if headers:
        h.update(headers)
    req = urllib.request.Request(url, data=data, headers=h, method=method)
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        raw = e.read().decode()
        print(f"[http {e.code}] {raw[:500]}")
        try:
            return json.loads(raw)
        except Exception:
            return {"success": False, "errors": [{"message": raw[:300]}]}


def ensure_project():
    d = api("GET", f"/accounts/{ACCOUNT}/pages/projects")
    names = [p["name"] for p in (d.get("result") or [])]
    if PROJECT in names:
        print(f"project '{PROJECT}' exists, reusing")
        return True
    d = api("POST", f"/accounts/{ACCOUNT}/pages/projects", {
        "name": PROJECT,
        "production_branch": "main",
        "build_config": {"build_command": None, "destination_dir": None, "root_dir": None},
        "deployment_config": {"compatibility_date": "2026-01-01"},
    })
    ok = d.get("success")
    print(f"create project '{PROJECT}': {ok}")
    if not ok:
        print("errors:", d.get("errors"))
    return ok


def collect_files():
    """Return list of (relative_path, absolute_path) to upload (site bundle only)."""
    wanted = []
    for rel in ["index.html", "assets/style.css", "assets/app.js", "data/games.js", "data/summary.json"]:
        p = os.path.join(ROOT, rel)
        if os.path.exists(p):
            wanted.append((rel, p))
    return wanted


def sha256_file(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def upload(files):
    # Step 1: start upload -> returns jwt + upload id
    d = api("POST", f"/accounts/{ACCOUNT}/pages/projects/{PROJECT}/uploads")
    if not d.get("success"):
        print("start upload failed:", d.get("errors"))
        return False
    session = d["result"]
    jwt = session["jwt"]
    uid = session["id"]
    print(f"upload session: {uid}")

    # Step 2: build multipart body with manifest + files
    boundary = "----FreeJSBoundary7MA4YWxk"
    entries = []
    parts = []
    for rel, path in files:
        with open(path, "rb") as f:
            content = f.read()
        entries.append({
            "path": rel,
            "hash": sha256_file(path),
            "size": len(content),
            "mimeType": mimetypes.guess_type(rel)[0] or "application/octet-stream",
        })
        parts.append(
            f"--{boundary}\r\nContent-Disposition: form-data; name=\"{rel}\"; filename=\"{rel}\"\r\n"
            f"Content-Type: {mimetypes.guess_type(rel)[0] or 'application/octet-stream'}\r\n\r\n".encode()
            + content + b"\r\n"
        )
    manifest = json.dumps(entries).encode()
    head = (f"--{boundary}\r\nContent-Disposition: form-data; name=\"manifest\"\r\n"
            f"Content-Type: application/json\r\n\r\n").encode() + manifest + b"\r\n"
    body = head + b"".join(parts) + f"--{boundary}--\r\n".encode()

    req = urllib.request.Request(
        f"https://upload.cloudflare.com/pages/{jwt}",
        data=body,
        headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=180) as r:
            up = json.loads(r.read().decode())
        print("upload files response:", json.dumps(up, ensure_ascii=False)[:400])
    except urllib.error.HTTPError as e:
        print("upload files http error:", e.code, e.read().decode()[:500])
        return False

    # Step 3: complete deployment
    d = api("POST", f"/accounts/{ACCOUNT}/pages/projects/{PROJECT}/uploads/{uid}", {})
    if not d.get("success"):
        print("complete failed:", d.get("errors"))
        return False
    res = d["result"]
    print("deployed url:", res.get("url"))
    print("deployment id:", res.get("id"))
    return True


def main():
    files = collect_files()
    print("files to deploy:", [r for r, _ in files])
    if not ensure_project():
        sys.exit(1)
    if not upload(files):
        sys.exit(1)
    print("DONE")


if __name__ == "__main__":
    main()
