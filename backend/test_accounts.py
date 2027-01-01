"""Use a disposable SQLite database and mock only the external Discord exchange."""
import os
import tempfile
from unittest.mock import patch
from urllib.parse import parse_qs, urlsplit

from fastapi.testclient import TestClient

for key in ("DATABASE_URL", "RAILWAY_ENVIRONMENT", "RAILWAY_ENVIRONMENT_ID", "APP_ENV"):
    os.environ.pop(key, None)
tmp = tempfile.TemporaryDirectory()
origin = "https://skillcheck.here"
os.environ.update(DB_PATH=tmp.name + "/account.db", APP_ORIGIN=origin,
                  DISCORD_CLIENT_ID="mock", DISCORD_CLIENT_SECRET="mock")
from app import app
import accounts
import db

api = "/api/account"


def client():
    return TestClient(app, base_url=origin, follow_redirects=False)


def login(c, uid):
    start = c.get(api + "/login")
    params = parse_qs(urlsplit(start.headers["location"]).query)
    assert params["scope"] == ["identify"]
    assert params["redirect_uri"] == [origin + api + "/callback"]
    with patch.object(accounts, "discord_user", return_value=(uid, "Player")):
        response = c.get(api + "/callback", params={"state": params["state"][0], "code":"mock"})
    assert response.headers["location"] == "/#progress?signin=ok"
    assert "HttpOnly" in response.headers["set-cookie"] and "Secure" in response.headers["set-cookie"]
    return {"origin":origin, "x-skillcheck":c.get(api).json()["csrf"]}


a, b, other = client(), client(), client()
assert a.get(api).json() == {"enabled":True}
with patch.object(accounts,"discord_user") as exchange:
    assert "failed" in a.get(api+"/callback?state=wrong&code=x").headers["location"]
    exchange.assert_not_called()
run = dict(boss="isshin", heals=2, revives=0, charmless=False, bell=False,
           prosthetic=False, art=False, cleared=True)
profile = dict(clears={"isshin":True}, tiers={"isshin":"S"}, best={"isshin":run},
               history=[dict(run=run, at=None, version=2)])
body = dict(profile=profile, revision=0)
route = api+"/progress"
assert a.post(route,json=body).status_code == 401
headers = login(a, "1")
assert a.post(route,json=body).status_code == 403
assert a.post(route,json=body,headers={**headers,"origin":"https://example.org"}).status_code == 403
assert a.post(route,json=body,headers=headers).json() == {"revision":1}
assert a.post(route,json=body,headers=headers).status_code == 409
assert a.post(route,json={**body,"profile":{**profile,"tiers":{"isshin":"X"}}},headers=headers).status_code == 422
login(b, "2")
assert b.get(api).json()["profile"] is None
other_headers = login(other, "1")
assert other.get(api).json()["profile"] == profile
assert other.post(route,json={**body,"revision":1},headers=other_headers).json()=={"revision":2}
assert a.post(route,json={**body,"revision":1},headers=headers).status_code == 409
token=a.cookies.get(accounts.COOKIE)
assert a.post(api+"/logout",headers=headers).status_code == 204
assert a.get(api).json()=={"enabled":True}
assert client().get(api,headers={"cookie":accounts.COOKIE+"="+token}).json()=={"enabled":True}
assert other.get(api).json()["revision"]==2
with accounts.connection() as conn:
    assert conn.execute("SELECT COUNT(*) FROM submissions").fetchone()[0]==0
    conn.execute("UPDATE login_sessions SET expires=0")
assert other.get(api).json()=={"enabled":True}
with patch.object(accounts,"ENABLED",False):
    assert a.get(api+"/login").status_code==503
print("Discord mock login, session isolation, CSRF, expiry, logout, private sync and conflicts passed.")
