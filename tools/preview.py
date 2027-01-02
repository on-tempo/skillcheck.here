"""Bundle the built site with synthetic read-only analytics. Run from the repo root."""
import base64
import json
import mimetypes
import random
import re
import sqlite3
import sys
import time
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
import db
import usage


def samples():
    # Never read database URLs or use the application's connection factory.
    conn = sqlite3.connect(":memory:")
    conn.execute(db._USAGE[0])
    today = int(time.time()) // 86400
    rng = random.Random(814)
    people = list(range(2600))
    fights = ["isshin","genichiro","demon_of_hatred","ape","chained_ogre_ashina_outskirts",
              "butterfly","owl","owl_father","headless_ape","inner_isshin"]
    for i in range(30):
        day = today-29+i
        size = 72+i*3+rng.randrange(50)
        if i>=23:
            size=[112,148,129,183,155,221,186][i-23]
        for visitor in rng.sample(people,size):
            events = Counter()
            def add(name,item=""):
                assert usage.Event(event=name,item=item).valid()
                events[name,item]+=1
            add("page_view","home")
            boss = rng.choices(fights,weights=[26,21,15,11,9,8,4,3,2,1])[0]
            if rng.random()<.54:
                add("page_view","guide")
                add("guide_view",boss)
            if rng.random()<.16:
                add("page_view","random")
                add("challenge_generated",boss)
            if rng.random()<.22:
                add("page_view","tiers")
                add("tier_assigned",boss)
            if rng.random()<.08:
                add("page_view","rules")
            if rng.random()<.12:
                add("page_view","progress")
                add("login_completed")
            if rng.random()<.71:
                add("page_view","challenge")
                add("boss_selected",boss)
                if rng.random()<.86:
                    for _ in range(rng.randint(1,4)):
                        add("score_calculated",boss)
                    for event,rate in [("progress_saved",.34),("score_submitted",.23),
                                       ("card_downloaded",.09),("link_copied",.12)]:
                        if rng.random()<rate:
                            add(event,boss)
            conn.executemany("INSERT INTO usage_counts VALUES(?,?,?,?,?)",
                             [(day,str(visitor),k,v,n) for (k,v),n in events.items()])
    result={d:usage.report(conn,d,today) for d in (1,7,30)}
    conn.close()
    return result


def bundle(output):
    root = Path("web/dist")
    def inline(match):
        f = root/match.group(1)
        if f.suffix==".css":
            return "<style>"+f.read_text()+"</style>"
        if f.suffix==".js":
            return '<script type="module">'+f.read_text().replace("</script","<\\/script")+"</script>"
        return match.group()
    html = re.sub(r'<(?:link rel="stylesheet"|script type="module") crossorigin (?:href|src)="/(assets/[^"]+)">(?:</script>)?',inline,(root/"index.html").read_text())
    for f in (root/"assets").iterdir():
        if f.suffix in (".jpg",".svg",".png"):
            url="data:"+mimetypes.guess_type(f.name)[0]+";base64,"+base64.b64encode(f.read_bytes()).decode()
            html=html.replace("/assets/"+f.name,url)
    assert "/assets/" not in html and html.count("data:image/jpeg;base64,")>=8
    data=json.dumps(samples(),separators=(",",":"))
    html=html.replace("<body>", """<body><script>window.offlineReports="""+data+""";
if(!location.hash) location.hash='analytics';</script>
<div style="padding:8px;text-align:center;background:#294349;font-size:13px">Offline preview · Sample analytics · <a href="#home" style="color:#ffd3aa">Open site ↗</a></div>""")
    html=html.replace('href="privacy.html"','href="https://skillcheck.here/privacy.html"')
    output.write_text(html)


if __name__=="__main__":
    bundle(Path(sys.argv[1] if len(sys.argv)>1 else "skillcheck-v4.0.html"))
