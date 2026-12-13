#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Initialise / migrate the D1 schema for PLAYVERSE analytics.

Idempotent: every statement is IF NOT EXISTS, so running it twice is safe.

Auth (same as deploy):
    CF_EMAIL + CF_KEY      legacy Global API Key  (what this machine uses)
    CF_API_TOKEN           scoped token

Usage:
    python3 scripts/d1_setup.py
    python3 scripts/d1_setup.py --db <uuid>     # override database
"""
import os, sys, json, urllib.request, urllib.error

API = "https://api.cloudflare.com/client/v4"
ACCOUNT = os.environ.get("CF_ACCOUNT", "93ea6fabc5fb21ec27efdcf73a632a91")
DB = os.environ.get("CF_D1_DB", "0da87bbf-5a8c-4a48-beac-00a8ce82b9b4")
TOKEN = os.environ.get("CF_API_TOKEN", "")
EMAIL = os.environ.get("CF_EMAIL", "lawrencezcl@gmail.com")
KEY = os.environ.get("CF_KEY", "")

for i, a in enumerate(sys.argv):
    if a == "--db" and i + 1 < len(sys.argv):
        DB = sys.argv[i + 1]

SCHEMA = [
    # one row per tracked event (18 event names, see assets/app.js EVENTS)
    """CREATE TABLE IF NOT EXISTS events (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        e           TEXT    NOT NULL,
        ts          INTEGER NOT NULL,
        day         TEXT    NOT NULL,
        uid         TEXT,
        sid         TEXT,
        game_id     INTEGER,
        keyword     TEXT,
        duration_sec REAL,
        mode        TEXT,
        embed       TEXT,
        end_reason  TEXT,
        path        TEXT,
        ref         TEXT,
        country     TEXT,
        ua          TEXT,
        extra       TEXT,
        created_at  INTEGER NOT NULL
    )""",
    "CREATE INDEX IF NOT EXISTS idx_events_day_e  ON events(day, e)",
    "CREATE INDEX IF NOT EXISTS idx_events_game   ON events(game_id, day)",
    "CREATE INDEX IF NOT EXISTS idx_events_sid    ON events(sid)",
    "CREATE INDEX IF NOT EXISTS idx_events_uid    ON events(uid, day)",
]


def headers():
    h = {"Content-Type": "application/json"}
    if TOKEN:
        h["Authorization"] = "Bearer " + TOKEN
    else:
        h["X-Auth-Email"] = EMAIL
        h["X-Auth-Key"] = KEY
    return h


def query(sql, params=None):
    body = {"sql": sql}
    if params:
        body["params"] = params
    req = urllib.request.Request(
        f"{API}/accounts/{ACCOUNT}/d1/database/{DB}/query",
        data=json.dumps(body).encode(),
        headers=headers(),
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        raw = e.read().decode()
        print(f"[http {e.code}] {raw[:500]}")
        return {"success": False, "errors": [{"message": raw[:300]}]}


def main():
    if not (TOKEN or KEY):
        print("❌ missing credentials: export CF_KEY=... (or CF_API_TOKEN=...)")
        sys.exit(2)
    print(f"database: {DB}")
    ok = True
    for stmt in SCHEMA:
        d = query(stmt)
        label = stmt.strip().split("\n")[0][:64]
        if d.get("success"):
            print(f"  ok   {label}")
        else:
            ok = False
            print(f"  FAIL {label} -> {d.get('errors')}")

    # sanity: confirm the table is queryable
    d = query("SELECT COUNT(*) AS n FROM events")
    if d.get("success"):
        rows = (d.get("result") or [{}])[0].get("results") or []
        print(f"\nrows in events: {rows[0]['n'] if rows else '?'}")
    else:
        ok = False
        print("verify failed:", d.get("errors"))

    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
