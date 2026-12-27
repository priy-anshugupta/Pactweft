from contextvars import ContextVar

scope = ContextVar("workspace", default="")
import os, sqlite3, json, time
from contextlib import contextmanager
from .domain import BOLT, TEAM, EXTRAS, Goal, CAT, inspect_offer, search

FINAL = {
    "Completed",
    "No plan",
    "Cancelled",
    "Failed",
    "Interrupted",
    "Blocked",
    "Control failed",
}
DB = os.environ.get("PACT_DB", "pact.sqlite")


@contextmanager
def db():
    con = sqlite3.connect(DB, timeout=5)
    try:
        with con:
            yield con
    finally:
        con.close()


def init():
    with db() as c:
        c.executescript("""
        PRAGMA journal_mode=WAL;
        CREATE TABLE IF NOT EXISTS runs(id TEXT PRIMARY KEY, request TEXT UNIQUE, doc TEXT);
        CREATE TABLE IF NOT EXISTS config(id INTEGER PRIMARY KEY, empty INTEGER);
        INSERT OR IGNORE INTO config VALUES(1,0);
        CREATE TABLE IF NOT EXISTS workspaces(scope TEXT PRIMARY KEY, empty INTEGER DEFAULT 0, touched INTEGER);
        """)
        if "scope" not in [row[1] for row in c.execute("PRAGMA table_info(runs)")]:
            c.execute("ALTER TABLE runs ADD COLUMN scope TEXT NOT NULL DEFAULT ''")
        c.execute("CREATE INDEX IF NOT EXISTS scoped ON runs(scope)")


def touch():
    with db() as c:
        c.execute(
            "DELETE FROM runs WHERE scope IN (SELECT scope FROM workspaces WHERE touched < ?)",
            (time.time() - 86400,),
        )
        c.execute("DELETE FROM workspaces WHERE touched < ?", (time.time() - 86400,))
        c.execute(
            "INSERT INTO workspaces(scope,touched) VALUES(?,?) ON CONFLICT(scope) DO UPDATE SET touched=excluded.touched",
            (scope.get(), time.time()),
        )


def scoped_request(value):
    return scope.get() + ":" + value if scope.get() and value else value


def save(r, request=None):
    with db() as c:
        c.execute(
            "INSERT INTO runs(id,request,doc,scope) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET doc=excluded.doc WHERE runs.scope=excluded.scope",
            (r["id"], scoped_request(request), json.dumps(r), scope.get()),
        )


def get(id, by_request=False):
    with db() as c:
        row = c.execute(
            "SELECT doc FROM runs WHERE "
            + ("request" if by_request else "id")
            + "=? AND scope=?",
            (scoped_request(id) if by_request else id, scope.get()),
        ).fetchone()
        if row:
            return json.loads(row[0])


def history():
    with db() as c:
        return [
            json.loads(row[0])
            for row in c.execute(
                "SELECT doc FROM runs WHERE scope=? ORDER BY rowid DESC", (scope.get(),)
            )
        ]


def reset(empty):
    with db() as c:
        c.execute("DELETE FROM runs WHERE scope=?", (scope.get(),))
        if scope.get():
            c.execute(
                "UPDATE workspaces SET empty=? WHERE scope=?", (int(empty), scope.get())
            )
            return
        c.execute("UPDATE config SET empty=?", (int(empty),))


def roster(case, agents):
    with db() as c:
        empty = (
            not case
            and (
                c.execute("SELECT empty FROM workspaces WHERE scope=?", (scope.get(),))
                if scope.get()
                else c.execute("SELECT empty FROM config")
            ).fetchone()[0]
        )
    team = []
    for template in TEAM + (
        [BOLT] if case == "outage" else [EXTRAS[case]] if case else []
    ):
        name = template["name"]
        p = dict(template, public=agents[name].public, score=50, history=[])
        if empty:
            p["jobs"] = 0
        for j in range(p["jobs"]):
            g = Goal(people=20 + j)
            rows = CAT[p["role"]]
            if inspect_offer(p["role"], g, search(p["role"], g, rows), rows):
                raise ValueError("Broken fixture")
            p["history"].append(
                dict(
                    id=f"Fixture {j + 1}",
                    delta=4,
                    reason=f"Verified sample · {20 + j} people",
                )
            )
            p["score"] += 4
        team.append(p)
    if not case:
        lookup = {p["name"]: p for p in team}
        for r in reversed(history()):
            if r["case"] or r["goal"].get("fault"):
                continue
            for h in r["receipts"]:
                p = lookup[h["name"]]
                p["score"] = h["after"]
                p["jobs"] += int(
                    r["status"] == "Completed"
                    and any(h["name"] in edge for edge in r["edges"])
                )
                p["history"].append({**h, "id": r["id"]})
    return team


def event(r, actor, title, detail="", evidence=None):
    r["events"].append(
        dict(
            seq=len(r["events"]) + 1,
            time=time.time(),
            actor=actor,
            title=title,
            detail=detail,
            evidence=evidence,
        )
    )


def recover():
    with db() as c:
        spaces = c.execute("SELECT DISTINCT scope FROM runs").fetchall()
    for (name,) in spaces:
        token = scope.set(name)
        try:
            recover_space()
        finally:
            scope.reset(token)


def recover_space():
    for r in history():
        if r["status"] not in FINAL:
            r["status"] = "Interrupted"
            event(
                r,
                "Controller",
                "Interrupted",
                "The service restarted. Start a new run.",
            )
            save(r)
