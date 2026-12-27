import asyncio
from copy import deepcopy

import pytest
from hypothesis import given, strategies as st
from fastapi.testclient import TestClient
from backend import cloud
from backend.app import app
from backend import engine
from backend import storage
from backend import quality


@pytest.fixture(autouse=True)
def isolated(tmp_path, monkeypatch):
    monkeypatch.setattr(storage, "DB", str(tmp_path / "review.sqlite"))
    storage.init()


def execute(g):
    r = engine.fresh(g)
    asyncio.run(engine.Run(r).execute())
    return r


def test_failure_recovery():
    baseline = engine.profiles()
    run = execute(cloud.CloudGoal(topic="cloud", fault=True))
    assert run["status"] == "Completed"
    assert run["rejected"] == ["Bolt"]
    assert run["pair"] == run["nextPair"] == ["Moss", "Kite"]
    assert run["receipts"][0]["after"] == 34
    assert (
        sum(
            e["title"] == "Assignment accepted" and e["actor"] == "Kite"
            for e in run["events"]
        )
        == 1
    )
    assert engine.profiles() == baseline
    assert run["audit"]["checked"] == 9 and not run["audit"]["invalid"]
    assert run["result"]["checked"] == 63 and run["result"]["cost"] == 98
    assert min(run["result"]["losses"].values()) >= 1200
    copy = deepcopy(run)
    copy["catalog"]["zones"][0]["capacity"] += 1
    assert engine.audit(copy)["invalid"]


def test_success_count_separate_from_score():
    for _ in range(3):
        assert execute(cloud.CloudGoal(topic="cloud"))["status"] == "Completed"
    assert execute(cloud.CloudGoal(topic="cloud", demand=24000))["status"] == "No plan"
    for agent in engine.profiles():
        if agent["name"] in ("Lark", "Moss", "Kite"):
            assert agent["jobs"] == 3
            assert agent["score"] == 54


def test_custom():
    rows = [dict(code=str(i), value="Sample") for i in range(6)]
    rows[1]["value"] = ""
    rows[2]["code"] = "00"
    rows[4]["code"] = "0"
    r = execute(quality.QualityGoal(topic="inventory", entries=rows))
    assert r["result"] == dict(rows=6, clean=3, gaps=[2], duplicates=[3, 5])
    with pytest.raises(ValueError):
        quality.QualityGoal(topic="inventory", entries=rows[1:])


def test_cloud_http():
    with TestClient(app) as client:
        client.headers.update(
            {
                "Origin": "http://testserver",
                "X-Pact": client.get("/api/v1/session").json()["csrf"],
            }
        )
        goal = {"topic": "cloud", "fault": True}
        preview = client.post("/api/v1/preview", json=goal).json()
        assert preview["pair"] == ["Bolt", "Kite"]
        body = dict(goal=goal, request="cloud-demo")
        r = client.post("/api/v1/runs", json=body).json()
        url = "/api/v1/runs/" + r["id"]
        assert "Completed" in client.get(url + "/events").text
        assert client.get(url + "/report").json()["result"]["cost"] == 98
        assert client.post("/api/v1/runs", json=body).json()["id"] == r["id"]
        assert (
            client.post(
                "/api/v1/runs", json={**body, "goal": {**goal, "zones": []}}
            ).status_code
            == 422
        )


@given(
    st.lists(
        st.tuples(
            st.integers(0, 2000),
            st.integers(1, 150),
            st.integers(1, 100),
            st.booleans(),
        ),
        min_size=6,
        max_size=6,
    ),
    st.integers(1, 5000),
)
def test_optimizer(raw, demand):
    goal = cloud.CloudGoal(
        topic="cloud",
        demand=demand,
        zones=[
            cloud.Zone(capacity=c, latency=l, cost=p, online=o) for c, l, p, o in raw
        ],
    )
    rows = cloud.catalog(goal)["zones"]
    computed = cloud.optimize(
        goal, rows, *(cloud.measure(role, rows) for role in cloud.ROLES)
    )
    assert computed == cloud.verify(goal, rows)[0]
