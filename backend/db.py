"""Storage layer.

Postgres when DATABASE_URL is set (Railway), SQLite otherwise (local/tests).

Rows are plain tuples on both backends. SQL is written with `?` placeholders and
translated to `%s` for Postgres, so the rest of the code is backend-agnostic.
"""

import hashlib
import threading
import os
import sqlite3

import json
from pathlib import Path

RULES = json.loads((Path(__file__).resolve().parents[1] / 'web/rules.json').read_text(encoding='utf-8'))
SCORING_VERSION = RULES["version"]
BOSSES = {key for key, entry in RULES['bosses'].items() if entry['ranked']}


def penalties(boss):
    return RULES['tiers'][RULES['bosses'][boss]['stars'] - 1]


BOSS_ALIASES = {'headless': 'headless_ape', 'monk': 'corrupted_monk', 'truemonk': 'true_monk', 'dragon': 'divine_dragon', 'hatred': 'demon_of_hatred'}

_COLS = """
  ts          {bigint} NOT NULL,          -- server time, unix seconds
  device      TEXT    NOT NULL,          -- HMAC of anonymous visitor ID; no raw IP
  boss        TEXT    NOT NULL,
  heals       INTEGER NOT NULL,
  revives     INTEGER NOT NULL,
  charmless   INTEGER NOT NULL,
  bell        INTEGER NOT NULL,
  prosthetic  INTEGER NOT NULL,
  art         INTEGER NOT NULL,
  score       INTEGER NOT NULL,          -- computed server-side
  excluded    INTEGER NOT NULL DEFAULT 0, -- 1 = left out of percentile stats
  flag_reason TEXT                        -- 'duplicate' | 'ml' | 'manual'
"""
_SQLITE = [
    "CREATE TABLE IF NOT EXISTS submissions (id INTEGER PRIMARY KEY AUTOINCREMENT,"
    + _COLS.format(bigint="INTEGER")
    + ")"
]
_PG = [
    "CREATE TABLE IF NOT EXISTS submissions (id BIGSERIAL PRIMARY KEY,"
    + _COLS.format(bigint="BIGINT")
    + ")"
]
_USAGE = [
    "CREATE TABLE IF NOT EXISTS usage_counts (day INTEGER NOT NULL, visitor TEXT NOT NULL, "
    "event TEXT NOT NULL, item TEXT NOT NULL, hits INTEGER NOT NULL, "
    "PRIMARY KEY(day,visitor,event,item))"
]
_ACCOUNTS = [
    "CREATE TABLE IF NOT EXISTS login_sessions (token_hash TEXT PRIMARY KEY, "
    "account_id TEXT NOT NULL, display_name TEXT NOT NULL, expires BIGINT NOT NULL)",
    "CREATE TABLE IF NOT EXISTS private_progress (account_id TEXT PRIMARY KEY, "
    "revision BIGINT NOT NULL, payload TEXT NOT NULL)",
]
_INDEXES = [
    "CREATE INDEX IF NOT EXISTS idx_sub_device ON submissions(device, ts)",
    "CREATE INDEX IF NOT EXISTS idx_sub_cohort "
    "ON submissions(boss, charmless, bell, excluded, score)",
]
_initialised: set = set()
_schema_lock = threading.Lock()


def is_production():
    return bool(os.environ.get("RAILWAY_ENVIRONMENT") or
                os.environ.get("RAILWAY_ENVIRONMENT_ID") or
                os.environ.get("APP_ENV") == "production")


def lock_submission(conn, device):
    if conn.pg:
        key = int.from_bytes(hashlib.sha256(device.encode()).digest()[:8], "big", signed=True)
        conn.execute("SELECT pg_advisory_xact_lock(?)", (key,))
    else:
        conn.execute("BEGIN IMMEDIATE")


def score_of(boss: str, heals: int, revives: int) -> int:
    heal, revive = penalties(boss)
    return max(0, 100 - heals * heal - revives * revive)


class Conn:
    def __init__(self, raw, pg: bool):
        self.raw, self.pg = raw, pg

    def execute(self, sql, params=()):
        if self.pg:
            sql = sql.replace("?", "%s")
        cur = self.raw.cursor()
        cur.execute(sql, tuple(params))
        return cur

    def executemany(self, sql, seq):
        if self.pg:
            sql = sql.replace("?", "%s")
        cur = self.raw.cursor()
        cur.executemany(sql, [tuple(p) for p in seq])
        return cur

    def commit(self):
        self.raw.commit()

    def close(self):
        self.raw.close()


def ensure_score_version(conn):
    """Preserve legacy scores. NULL means the original scorer is unknown."""
    if conn.pg:
        conn.execute("ALTER TABLE submissions ADD COLUMN IF NOT EXISTS scoring_version INTEGER")
    else:
        names = {row[1] for row in conn.execute("PRAGMA table_info(submissions)").fetchall()}
        if "scoring_version" not in names:
            conn.execute("ALTER TABLE submissions ADD COLUMN scoring_version INTEGER")


def connect(target=None) -> Conn:
    """target: sqlite file path, or None -> DATABASE_URL (Postgres) / DB_PATH (SQLite)."""
    url = None if target else os.environ.get("DATABASE_URL")
    if not target and is_production() and not url:
        raise RuntimeError("DATABASE_URL is required in production.")
    if url:
        import psycopg

        conn, ddl, key = Conn(psycopg.connect(url), True), _PG, url
    else:
        path = target or os.environ.get("DB_PATH", "skillissue.db")
        conn, ddl, key = Conn(sqlite3.connect(path, timeout=30), False), _SQLITE, path
    try:
        with _schema_lock:
            if key not in _initialised:
                if conn.pg:
                    conn.execute("SELECT pg_advisory_xact_lock(734812901)")
                else:
                    conn.execute("BEGIN IMMEDIATE")
                for stmt in ddl + _INDEXES + _ACCOUNTS + _USAGE:
                    conn.execute(stmt)
                ensure_score_version(conn)
                conn.commit()
                _initialised.add(key)
    except Exception:
        conn.close()
        raise
    return conn


def insert(
    conn,
    *,
    ts,
    device,
    boss,
    heals,
    revives,
    charmless,
    bell,
    prosthetic,
    art,
    excluded=0,
    flag_reason=None
):
    conn.execute(
        """INSERT INTO submissions
           (ts,device,boss,heals,revives,charmless,bell,prosthetic,art,
            score,scoring_version,excluded,flag_reason)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)""",
        (
            ts,
            device,
            boss,
            heals,
            revives,
            int(charmless),
            int(bell),
            int(prosthetic),
            int(art),
            score_of(boss, heals, revives),
            SCORING_VERSION,
            excluded,
            flag_reason,
        ),
    )
