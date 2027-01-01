"""First-party opt-in counts. Only fixed event names and content IDs are accepted."""
import time
from datetime import date, timedelta

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field

import accounts
import db

router = APIRouter(prefix="/api/analytics")
PAGES = {"home", "challenge", "guide", "random", "tiers", "progress", "rules", "shared"}
BOSS_EVENTS = {"boss_selected", "score_calculated", "score_submitted", "progress_saved",
               "card_downloaded", "link_copied", "tier_assigned", "challenge_generated"}
DAY = 86400
MAX_EVENTS = 600


class Event(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    event: str = Field(max_length=32)
    item: str = Field(default="", max_length=72)

    def valid(self):
        if self.event == "page_view":
            return self.item in PAGES
        if self.event == "guide_view":
            return self.item in db.RULES["bosses"] or self.item == ""
        if self.event == "login_completed":
            return self.item == ""
        return self.event in BOSS_EVENTS and self.item in db.RULES["bosses"]


@router.post("/event", status_code=204)
def capture(body: Event, request: Request):
    if (request.headers.get("origin") != accounts.ORIGIN or
            request.cookies.get("sc_metrics") != "yes" or
            request.headers.get("sec-gpc") == "1"):
        raise HTTPException(403, "Analytics disabled")
    if not body.valid():
        raise HTTPException(422, "Unknown event or content")
    day = int(time.time()) // DAY
    visitor = request.state.analytics_key
    with accounts.connection() as conn:
        user = accounts.session(request, conn)
        if user and accounts.is_admin(user[0]):
            return Response(status_code=204)
        db.lock_submission(conn, visitor)
        hits = conn.execute("SELECT COALESCE(SUM(hits),0) FROM usage_counts "
                            "WHERE day=? AND visitor=?", (day, visitor)).fetchone()[0]
        if hits >= MAX_EVENTS:
            raise HTTPException(429, "Daily analytics limit")
        conn.execute("""INSERT INTO usage_counts(day,visitor,event,item,hits) VALUES(?,?,?,?,1)
            ON CONFLICT(day,visitor,event,item) DO UPDATE SET hits=usage_counts.hits+1""",
                     (day, visitor, body.event, body.item))
    return Response(status_code=204)


def report(conn, days, today):
    start = today - days + 1
    window = (start, today)
    daily = [{"date": (date(1970, 1, 1) + timedelta(days=d)).isoformat(),
              "visitors": 0, "views": 0, "scores": 0} for d in range(start, today + 1)]
    for d, users, views, scores in conn.execute("""
        SELECT day, COUNT(DISTINCT visitor),
           SUM(CASE WHEN event='page_view' THEN hits ELSE 0 END),
           SUM(CASE WHEN event='score_calculated' THEN hits ELSE 0 END)
        FROM usage_counts WHERE day BETWEEN ? AND ? GROUP BY day""", window).fetchall():
        daily[d-start].update(visitors=users, views=int(views), scores=int(scores))
    totals = {}
    for event, hits, users in conn.execute("""
        SELECT event, SUM(hits), COUNT(DISTINCT visitor) FROM usage_counts
        WHERE day BETWEEN ? AND ? GROUP BY event""", window).fetchall():
        totals[event] = {"count": int(hits), "visitors": users}
    users, returning, graders, savers = conn.execute("""
        SELECT COUNT(*), COUNT(CASE WHEN active_days>1 THEN 1 END),
               COUNT(CASE WHEN graded=1 THEN 1 END),
               COUNT(CASE WHEN graded=1 AND saved=1 THEN 1 END)
        FROM (SELECT visitor, COUNT(DISTINCT day) AS active_days,
                     MAX(CASE WHEN event='score_calculated' THEN 1 ELSE 0 END) AS graded,
                     MAX(CASE WHEN event='progress_saved' THEN 1 ELSE 0 END) AS saved
              FROM usage_counts WHERE day BETWEEN ? AND ? GROUP BY visitor) AS activity
        """, window).fetchone()

    def popular(event):
        rows = conn.execute("""SELECT item,SUM(hits) AS total FROM usage_counts
            WHERE day BETWEEN ? AND ? AND event=? GROUP BY item ORDER BY total DESC,item""",
                            (*window, event)).fetchall()
        return [{"id": item, "count": int(n)} for item,n in rows]

    return {"days": days, "daily": daily, "visitors": users, "returning": returning,
            "graders": graders, "savers": savers, "events": totals,
            "opponents": popular("score_calculated"), "pages": popular("page_view")}


@router.get("/summary")
def summary(request: Request, days: int = 7):
    if days not in (1, 7, 30):
        raise HTTPException(422, "Choose 1, 7 or 30 days")
    with accounts.connection() as conn:
        if conn.pg:
            conn.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ")
        else:
            conn.execute("BEGIN")
        user = accounts.session(request, conn)
        if not user or not accounts.is_admin(user[0]):
            raise HTTPException(403, "Administrator access required")
        return report(conn, days, int(time.time()) // DAY)
