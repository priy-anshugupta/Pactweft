"""Run each registered specialist, including backups, with real signed messages."""

import asyncio

import pytest

from backend import engine
from backend import storage
from backend.cloud import CloudGoal
from backend.domain import Goal
from backend.quality import QualityGoal


@pytest.fixture(autouse=True)
def isolated(tmp_path, monkeypatch):
    monkeypatch.setattr(storage, "DB", str(tmp_path / "agents.sqlite"))
    storage.init()


@pytest.mark.parametrize(
    "goal, unavailable, expected",
    [
        (Goal(), set(), ["Iris", "Rook"]),
        (Goal(topic="robotics", budget=1700000), {"Rook"}, ["Nila", "Wren"]),
        (QualityGoal(topic="inventory"), set(), ["Moss", "Kite"]),
        (QualityGoal(topic="signups"), {"Moss", "Kite"}, ["Vela", "Pax"]),
        (CloudGoal(topic="cloud"), set(), ["Moss", "Kite"]),
        (CloudGoal(topic="cloud"), {"Moss", "Kite"}, ["Vela", "Pax"]),
    ],
)
def test_signed_assignments(goal, unavailable, expected):
    r = engine.fresh(goal)
    for member in r["team"]:
        if member["name"] in unavailable:
            member["available"] = False
    asyncio.run(engine.Run(r).execute())
    assert r["status"] == "Completed"
    assert r["pair"] == expected
    assert r["edges"] == [["Lark", name] for name in expected]
    assert r["audit"]["checked"] >= 5 and not r["audit"]["invalid"]
    for title in ("Assignment accepted", "Proposal verified"):
        assert sorted(e["actor"] for e in r["events"] if e["title"] == title) == sorted(
            expected
        )
    assert {h["name"] for h in r["receipts"]} == {"Lark", *expected}


@pytest.mark.parametrize(
    "goal,normal,slow",
    [
        (Goal(), 0.95, 2.2),
        (CloudGoal(topic="cloud", fault=True), 1.4, 2.8),
        (QualityGoal(topic="signups"), 0.95, 2.2),
    ],
)
def test_independent_pacing(goal, normal, slow):
    r = engine.fresh(goal)
    assert engine.Run(r).checkpoint_delay() == 0
    assert engine.Run(r, guided=True).checkpoint_delay() == normal
    tour = engine.Run(r, guided=True, walkthrough=True)
    assert tour.checkpoint_delay() == slow
    r.update(pair=["First", "Second"], rejected=["First"])
    assert tour.checkpoint_delay() == pytest.approx(slow + 1.2)
    assert engine.Run(r, guided=True).checkpoint_delay() == normal
