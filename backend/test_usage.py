"""Analytics consent, access control and rollup regression checks."""
import os
import tempfile
import time
from unittest.mock import patch

from fastapi.testclient import TestClient

for var in ('DATABASE_URL','RAILWAY_ENVIRONMENT','RAILWAY_ENVIRONMENT_ID','APP_ENV'):
    os.environ.pop(var, None)
tmp = tempfile.TemporaryDirectory()
origin = "https://skillcheck.here"
os.environ.update(DB_PATH=tmp.name+"/usage.db", APP_ORIGIN=origin, ANALYTICS_ADMIN_IDS="42",
                  DISCORD_CLIENT_ID="mock", DISCORD_CLIENT_SECRET="mock")
from app import app
import accounts
import cleanup
import usage


def browser():
    return TestClient(app,base_url=origin,headers={"Origin":origin})


def event(c, name="page_view", item="home", **kwargs):
    return c.post("/api/analytics/event",json={"event":name,"item":item},**kwargs)


admin, a, b = browser(), browser(), browser()
url = "/api/analytics/summary"
assert admin.get(url).status_code == 403
assert event(a).status_code == 403
today = int(time.time())//86400
with accounts.connection() as conn:
    for c,uid in [(admin,"42"),(a,"420")]:
        token = "mock-session-"+uid
        c.cookies.set(accounts.COOKIE,token)
        conn.execute("INSERT INTO login_sessions VALUES(?,?,?,?)",
                     (accounts.digest(token),uid,"Player",int(time.time())+600))
    conn.execute("INSERT INTO usage_counts VALUES (?,?,?,?,?)",(today-30,"old","page_view","home",1))
    cleanup.run(conn)
    assert conn.execute("SELECT COUNT(*) FROM usage_counts").fetchone()[0]==0
assert admin.get('/api/account').json()['admin']
assert a.get(url).status_code==403
assert admin.get(url+"?days=365").status_code==422
assert admin.get(url).json()["visitors"]==0
for c in (a,b,admin):
    c.cookies.set("sc_metrics","yes")
assert event(admin).status_code==204
assert event(a,headers={"Sec-GPC":"1"}).status_code==403
assert event(a,headers={"Origin":"https://example.org"}).status_code==403
assert event(a,"score_calculated","invalid").status_code==422
assert event(a,"page_view","challenge?boss=isshin").status_code==422
assert event(a,"invalid","").status_code==422
assert a.post('/api/analytics/event',json={"event":"page_view","item":"home","text":"secret"}).status_code==422
assert admin.get(url).json()['visitors']==0
for c in (a,b):
    assert event(c).status_code==204
for _ in range(2):
    assert event(a,"score_calculated","isshin").status_code==204
assert event(a,"progress_saved","isshin").status_code==204
assert event(b,"guide_view","").status_code==204
assert event(a,"score_calculated","chained_ogre_ashina_outskirts").status_code==204
with accounts.connection() as conn:
    key=conn.execute("SELECT visitor FROM usage_counts WHERE event='progress_saved'").fetchone()[0]
    conn.execute("INSERT INTO usage_counts VALUES(?,?,?,?,?)",(today-1,key,"page_view","guide",2))
result=admin.get(url).json()
assert result["visitors"]==2 and result["returning"]==1
assert result["graders"]==result["savers"]==1
assert result["events"]["score_calculated"]=={"count":3,"visitors":1}
assert result["events"]["page_view"]=={"count":4,"visitors":2}
assert result["opponents"][0]=={"id":"isshin","count":2}
assert result["daily"][-1]["scores"]==3 and len(result["daily"])==7
assert key not in str(result)
assert admin.get(url+'?days=1').json()['returning']==0
assert len(admin.get(url+'?days=30').json()['daily'])==30
with patch.object(usage,'MAX_EVENTS',1):
    assert event(a).status_code==429
with patch.dict(os.environ,ANALYTICS_ADMIN_IDS=''):
    assert admin.get(url).status_code==403
print("Analytics consent, roles, limits, retention, unique browsers and breakdowns passed.")
