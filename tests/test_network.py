import asyncio
from copy import deepcopy
import pytest
from fastapi.testclient import TestClient
from hypothesis import given, strategies as st
from cryptography.exceptions import InvalidSignature
from backend import storage as db
from backend.app import app
from backend.engine import fresh, Run, profiles, review, projection
from backend.domain import (
    CAT,
    Goal,
    join,
    oracle,
    search,
    inspect_offer,
    discover,
    classify,
    EXTRAS,
)
from backend.identity import Gateway, Agent


@pytest.fixture(autouse=True)
def isolated(tmp_path, monkeypatch):
    monkeypatch.setattr(db, "DB", str(tmp_path / "lab.sqlite"))
    db.init()


def launch(g=Goal(), case=""):
    r = fresh(g, case)
    asyncio.run(Run(r).execute())
    return r


@pytest.mark.parametrize(
    "p,b,t,expected",
    [
        (30, 16000, 15, 15000),
        (30, 14999, 15, None),
        (30, 15000, 15, 15000),
        (29, 16000, 15, 13440),
        (30, 16000, 10, 14400),
    ],
)
def test_prices(p, b, t, expected):
    r = launch(Goal(people=p, budget=b * 100, buffer=t))
    assert r["result"]["total"] == (expected * 100 if expected else None)
    assert len(r["edges"]) == (2 if expected else 0)
    assert r["pair"] == ["Iris", "Rook"]


@pytest.mark.parametrize("case", EXTRAS)
def test_lab(case):
    for _ in range(10):
        r = launch(case=case)
        assert r["report"]["passed"]
        if case == "bad-work":
            assert r["report"]["recovered"]
            assert (
                sum(
                    e["actor"] == "Iris" and e["title"] == "Assignment accepted"
                    for e in r["events"]
                )
                == 1
            )
    assert profiles()[3]["score"] == 74


def test_policy():
    a = launch()
    b = launch()
    assert all(h["delta"] == 4 for h in a["receipts"])
    assert all(h["delta"] == 0 for h in b["receipts"])
    before = db.history()
    assert projection(a, {"people": 29})["result"]["total"] == 1344000
    assert projection(a, {"offline": "Rook"})["pair"] == ["Iris", "Wren"]
    assert db.history() == before
    with pytest.raises(ValueError):
        projection(a, {"people": 1, "buffer": 10})


def test_selection():
    t = profiles()
    assert discover(t, "robotics")[0][0][0] == "Nila"
    t[3]["owner"] = t[0]["owner"]
    assert discover(t, "science")[0][0][1] == "Wren"
    t[4]["tools"] = []
    assert discover(t, "science")[0] == []
    db.reset(True)
    assert all(p["score"] == 50 for p in profiles())
    assert classify("program a rover")["topic"] == "robotics"
    assert classify("zzz")["topic"] is None


def test_gateway():
    actor = Agent("One")
    gw = Gateway(fresh(Goal()), {"One": actor})
    g = gw.grant(actor, "venue")
    p = actor.send(g, "propose", {"amount": 2})
    assert gw.receive("One", p)
    assert not gw.receive("One", p)
    p["payload"]["amount"] = 5
    with pytest.raises(PermissionError):
        gw.receive("One", p)
    with pytest.raises(PermissionError):
        gw.receive("One", actor.send(g, "plan", []))
    with pytest.raises(InvalidSignature):
        gw.receive("One", Agent("Other").send(g, "propose", []))
    gw.revoke()
    with pytest.raises(PermissionError):
        gw.receive("One", actor.send(g, "propose", []))


def test_notes():
    args = ["A", "B", {"A", "B"}, {"A": "x", "B": "y"}, set()]
    assert review(*args) == "Note only"
    assert review(*args) == "Duplicate"
    args[2].remove("A")
    assert review(*args) == "Missing collaboration"


def test_restart():
    r = fresh(Goal())
    db.save(r)
    db.recover()
    assert db.get(r["id"])["status"] == "Interrupted"


def test_http():
    with TestClient(app) as c:
        body = {"request": "test-stop", "hold": True}
        assert c.post("/api/v1/runs", json=body).status_code == 403
        c.headers.update(
            {
                "Origin": "http://testserver",
                "X-Pact": c.get("/api/v1/session").json()["csrf"],
            }
        )

        def post(path, b={}):
            return c.post("/api/v1/" + path, json=b)

        id = post("runs", body).json()["id"]
        assert post("runs", body).json()["id"] == id
        assert post("runs", {**body, "hold": False}).status_code == 409
        assert post("runs", {"request": "another-one"}).status_code == 409
        for _ in range(2):
            r = post(f"runs/{id}/stop").json()
            assert r["status"] == "Cancelled" and not r["receipts"]
        assert post(f"runs/{id}/continue").status_code == 409
        assert "Cancelled" in c.get(f"/api/v1/runs/{id}/events").text


@given(
    st.integers(1, 50),
    st.integers(0, 2000000),
    st.integers(0, 60),
    st.lists(st.integers(1, 50), min_size=7, max_size=7),
    st.booleans(),
)
def test_catalog(n, b, t, caps, access):
    cat = deepcopy(CAT)
    for x, k in zip(cat["venue"] + cat["transport"], caps):
        x["capacity"] = k
    g = Goal(people=n, budget=b, buffer=t, accessible=access)
    out = []
    for role in cat:
        p = search(role, g, cat[role])
        assert not inspect_offer(role, g, p, cat[role])
        out.append(p)
    assert [list(x) for x in join(g, *out)] == oracle(g, cat).get("options", [])
