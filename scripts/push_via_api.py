#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Push the current HEAD commit to GitHub over the REST API.

Why this exists: this machine cannot reach github.com:443 (connection times out,
and git's socks proxy path fails with SSL_ERROR_SYSCALL), while api.github.com
answers fine. So instead of `git push`, replay the commit as blobs -> tree ->
commit -> ref update.

Usage:
    python3 scripts/push_via_api.py                 # push HEAD to origin main
    python3 scripts/push_via_api.py --dry-run

Reads the token from `gh auth token` (or GITHUB_TOKEN).
"""
import base64, json, os, subprocess, sys, urllib.request, urllib.error

REPO = os.environ.get("GH_REPO", "lawrencezcl/playverse")
BRANCH = os.environ.get("GH_BRANCH", "main")
API = "https://api.github.com"
DRY = "--dry-run" in sys.argv


def sh(*args):
    return subprocess.run(args, cwd=os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
                          capture_output=True, text=True, check=True).stdout


def token():
    t = os.environ.get("GITHUB_TOKEN")
    if t:
        return t.strip()
    return sh("gh", "auth", "token").strip()


TOKEN = token()


def api(method, path, body=None, allow=(200, 201)):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(
        API + path, data=data, method=method,
        headers={
            "Authorization": "Bearer " + TOKEN,
            "Accept": "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28",
            "Content-Type": "application/json",
            "User-Agent": "playverse-push",
        })
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            raw = r.read().decode()
            return r.status, (json.loads(raw) if raw else {})
    except urllib.error.HTTPError as e:
        raw = e.read().decode()
        if e.code in allow:
            return e.code, (json.loads(raw) if raw else {})
        raise SystemExit(f"[http {e.code}] {method} {path} -> {raw[:400]}")


def main():
    head = sh("git", "rev-parse", "HEAD").strip()
    parent = sh("git", "rev-parse", "HEAD^").strip()
    msg = sh("git", "log", "-1", "--format=%B").strip()
    raw = sh("git", "log", "-1", "--format=%an|%ae|%cn|%ce").strip().split("|")
    author_name, author_email, committer_name, committer_email = raw

    # what changed in this commit
    ns = sh("git", "diff", "--name-status", f"{parent}", f"{head}").strip().splitlines()
    changed = []
    for line in ns:
        parts = line.split("\t")
        status, path = parts[0], parts[-1]
        mode = "100755" if sh("git", "ls-tree", head, "--", path).split()[0] == "100755" else "100644"
        changed.append((status, path, mode))

    print(f"repo    : {REPO} ({BRANCH})")
    print(f"commit  : {head[:10]}  parent {parent[:10]}")
    print(f"files   : {len(changed)}")
    for st, p, _ in changed:
        print(f"  {st}  {p}")
    if DRY:
        print("\ndry-run: nothing sent")
        return

    # 1) confirm the parent really is the branch tip (avoid clobbering)
    st, ref = api("GET", f"/repos/{REPO}/git/ref/heads/{BRANCH}")
    remote_sha = ref["object"]["sha"]
    if remote_sha != parent:
        # A previous API push created a commit whose SHA differs from the local one
        # while carrying byte-identical content (GitHub rewrites author/committer
        # metadata). In that case the *tree* still matches, so re-parenting onto the
        # remote tip is safe: the file delta is identical, nothing is overwritten.
        local_tree = sh("git", "rev-parse", f"{parent}^{{tree}}").strip()
        _, remote_commit = api("GET", f"/repos/{REPO}/git/commits/{remote_sha}")
        remote_tree = remote_commit["tree"]["sha"]
        if local_tree == remote_tree:
            print(f"remote {BRANCH} is at {remote_sha[:10]} (content-identical to local "
                  f"parent {parent[:10]}, trees both {local_tree[:10]}) -> re-parenting")
            parent = remote_sha
        else:
            print(f"\n⚠️  remote {BRANCH} is at {remote_sha[:10]}, local parent is {parent[:10]}")
            print(f"   trees differ ({remote_tree[:10]} vs {local_tree[:10]})")
            print("   refusing to replay (would need a real merge/rebase)")
            sys.exit(1)
    print(f"remote tip ok: {parent[:10]}")

    # 2) create blobs
    entries = []
    for status, path, mode in changed:
        if status.startswith("D"):
            entries.append({"path": path, "mode": mode, "type": "blob", "sha": None})
            continue
        blob = subprocess.run(["git", "cat-file", "blob", f"{head}:{path}"],
                              cwd=os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
                              capture_output=True, check=True).stdout
        st, res = api("POST", f"/repos/{REPO}/git/blobs",
                      {"content": base64.b64encode(blob).decode(), "encoding": "base64"})
        entries.append({"path": path, "mode": mode, "type": "blob", "sha": res["sha"]})
        print(f"  blob {res['sha'][:10]}  {path}  ({len(blob):,}B)")

    # 3) tree on top of the parent tree
    _, parent_commit = api("GET", f"/repos/{REPO}/git/commits/{parent}")
    st, tree = api("POST", f"/repos/{REPO}/git/trees",
                   {"base_tree": parent_commit["tree"]["sha"], "tree": entries})
    print(f"  tree {tree['sha'][:10]}")

    # 4) commit
    st, commit = api("POST", f"/repos/{REPO}/git/commits", {
        "message": msg,
        "tree": tree["sha"],
        "parents": [parent],
        "author": {"name": author_name, "email": author_email},
        "committer": {"name": committer_name, "email": committer_email},
    })
    print(f"  commit {commit['sha'][:10]}")

    # 5) move the branch
    st, upd = api("PATCH", f"/repos/{REPO}/git/refs/heads/{BRANCH}",
                  {"sha": commit["sha"], "force": False})
    print(f"\n✅ pushed: {BRANCH} -> {upd['object']['sha'][:10]}")
    if commit["sha"] != head:
        print(f"   note: local HEAD is {head[:10]} (same content, GitHub-authored sha differs "
              f"only if author/committer metadata differed)")


if __name__ == "__main__":
    main()
