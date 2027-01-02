"""Discord identity and private progress. Public rankings remain anonymous."""
import hashlib
import json
import os
import secrets
import time
from contextlib import contextmanager
from urllib.parse import urlencode

import httpx
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import RedirectResponse, Response
from pydantic import BaseModel, ConfigDict, Field, model_validator

import db

router = APIRouter(prefix="/api/account")
CLIENT = os.getenv("DISCORD_CLIENT_ID")
SECRET = os.getenv("DISCORD_CLIENT_SECRET")
ORIGIN = os.getenv("APP_ORIGIN", "https://skillcheck.here" if db.is_production()
                   else "http://127.0.0.1:8000").rstrip("/")
SECURE = ORIGIN.startswith("https://")
ENABLED = bool(CLIENT and SECRET and (SECURE or (
    not db.is_production() and ORIGIN in {"http://127.0.0.1:8000", "http://127.0.0.1:5173"})))
CALLBACK = ORIGIN + "/api/account/callback"
COOKIE = ("__Host-" if SECURE else "") + "skillcheck_session"
STATE = COOKIE + "_oauth"
TTL = 14 * 86400
OPPONENTS = db.RULES["bosses"]


def is_admin(uid):
    return uid in {s.strip() for s in os.getenv("ANALYTICS_ADMIN_IDS", "").split(",")
                   if s.strip().isascii() and s.strip().isdigit()}


class StrictModel(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")


class Clear(StrictModel):
    boss: str
    heals: int = Field(ge=0, le=999)
    revives: int = Field(ge=0, le=99)
    charmless: bool
    bell: bool
    prosthetic: bool
    art: bool
    cleared: bool

    def score(self):
        return db.score_of(self.boss, self.heals, self.revives)

    @model_validator(mode="after")
    def valid(self):
        if not self.cleared or self.boss not in OPPONENTS:
            raise ValueError("Invalid clear")
        return self


class Entry(StrictModel):
    run: Clear
    at: int | None = Field(ge=1, le=8640000000000000)
    version: int = Field(ge=2, le=2)


class Profile(StrictModel):
    history: list[Entry]
    best: dict[str, Clear]
    tiers: dict[str, str]
    clears: dict[str, bool]

    @model_validator(mode="after")
    def valid(self):
        if (set(self.tiers) | set(self.clears) | set(self.best)) - OPPONENTS.keys():
            raise ValueError("Unknown opponent")
        if any(v not in {"S","A","B","C","D",""} for v in self.tiers.values()):
            raise ValueError("Unknown tier")
        if any(k != v.boss for k, v in self.best.items()):
            raise ValueError("Invalid best")
        for entry in self.history:
            best = self.best.get(entry.run.boss)
            if not best or best.score() < entry.run.score():
                raise ValueError("Missing best")
        return self


class Update(StrictModel):
    revision: int = Field(ge=0, le=2**53-1)
    profile: Profile


@contextmanager
def connection():
    conn = db.connect()
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


def session(request, conn, write=False):
    token = request.cookies.get(COOKIE, "")
    row = conn.execute(
        "SELECT account_id, display_name FROM login_sessions WHERE token_hash=? AND expires>?",
        (digest(token), int(time.time()))).fetchone() if token and ENABLED else None
    if write:
        if not row:
            raise HTTPException(401, "Sign in again")
        if (request.headers.get("origin") != ORIGIN or
                request.headers.get("x-skillcheck") != digest("csrf:" + token)):
            raise HTTPException(403, "Refresh your session")
    return row


@router.get("")
def current(request: Request):
    with connection() as conn:
        user = session(request, conn)
        if not user:
            return {"enabled": ENABLED}
        row = conn.execute("SELECT revision, payload FROM private_progress WHERE account_id=?",
                           (user[0],)).fetchone()
        return {"enabled": True, "name": user[1], "admin": is_admin(user[0]),
                "csrf": digest("csrf:" + request.cookies[COOKIE]),
                "revision": row[0] if row else 0,
                "profile": json.loads(row[1]) if row else None}


@router.get("/login")
def login():
    if not ENABLED:
        raise HTTPException(503, "Discord login unavailable")
    state = secrets.token_urlsafe(32)
    params = urlencode(dict(client_id=CLIENT, response_type="code", scope="identify",
                            redirect_uri=CALLBACK, state=state))
    response = RedirectResponse("https://discord.com/oauth2/authorize?" + params, 303)
    response.set_cookie(STATE, state, max_age=600, httponly=True, secure=SECURE, samesite="lax")
    return response


def discord_user(code):
    with httpx.Client(timeout=8) as client:
        auth = client.post("https://discord.com/api/oauth2/token", data={
            "client_id": CLIENT, "client_secret": SECRET, "grant_type": "authorization_code",
            "code": code, "redirect_uri": CALLBACK})
        auth.raise_for_status()
        token = auth.json()["access_token"]
        result = client.get("https://discord.com/api/v10/users/@me",
                            headers={"Authorization": "Bearer " + token})
        result.raise_for_status()
        user = result.json()
        return user["id"], user.get("global_name") or user["username"]


@router.get("/callback")
def callback(request: Request, state: str = "", code: str = ""):
    failed = RedirectResponse("/#progress?signin=failed", 303)
    failed.delete_cookie(STATE, secure=SECURE)
    expected = request.cookies.get(STATE, "")
    if not ENABLED or not code or not expected or not secrets.compare_digest(state.encode(), expected.encode()):
        return failed
    try:
        uid, name = discord_user(code)
    except (httpx.HTTPError, ValueError, KeyError, TypeError):
        return failed
    token = secrets.token_urlsafe(32)
    now = int(time.time())
    with connection() as conn:
        conn.execute("DELETE FROM login_sessions WHERE expires<=? OR token_hash=?",
                     (now, digest(request.cookies.get(COOKIE, ""))))
        conn.execute("INSERT INTO login_sessions(token_hash,account_id,display_name,expires) VALUES(?,?,?,?)",
                     (digest(token), uid, name, now + TTL))
    response = RedirectResponse("/#progress?signin=ok", 303)
    response.delete_cookie(STATE, secure=SECURE)
    response.set_cookie(COOKIE, token, max_age=TTL, httponly=True, secure=SECURE, samesite="lax")
    return response


@router.post("/progress")
def update(request: Request, body: Update):
    data = body.profile.model_dump_json()
    if len(data.encode()) > 4000000:
        raise HTTPException(413, "Progress too large")
    with connection() as conn:
        uid, _ = session(request, conn, True)
        if body.revision == 0:
            result = conn.execute("INSERT INTO private_progress(account_id,revision,payload) "
                                  "VALUES (?,1,?) ON CONFLICT(account_id) DO NOTHING", (uid, data))
        else:
            result = conn.execute("UPDATE private_progress SET revision=revision+1,payload=? "
                                  "WHERE account_id=? AND revision=?", (data, uid, body.revision))
        if result.rowcount != 1:
            raise HTTPException(409, "Progress changed elsewhere")
    return {"revision": body.revision + 1}


@router.post("/logout")
def logout(request: Request):
    with connection() as conn:
        session(request, conn, True)
        conn.execute("DELETE FROM login_sessions WHERE token_hash=?", (digest(request.cookies[COOKIE]),))
    response = Response(status_code=204)
    response.delete_cookie(COOKIE, secure=SECURE)
    return response
