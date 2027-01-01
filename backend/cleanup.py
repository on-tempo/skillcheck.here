"""Delete expired records without opening the web server."""
import os, time
import db

def run(conn):
    cutoff = int(time.time()) - int(os.environ.get("RETENTION_DAYS", "90")) * 86400
    conn.execute("DELETE FROM submissions WHERE ts<?", (cutoff,))
    conn.execute("DELETE FROM login_sessions WHERE expires<=?", (int(time.time()),))
    conn.execute("DELETE FROM usage_counts WHERE day<?", (int(time.time()) // 86400 - 29,))
    conn.commit()

if __name__ == '__main__':
    conn = db.connect()
    try:
        run(conn)
    finally:
        conn.close()
