import asyncio
import pytest
from backend import storage
from backend import quality
from backend.engine import Run, fresh, audit, profiles
from fastapi.testclient import TestClient
from backend.app import app


@pytest.fixture(autouse=True)
def lab(tmp_path, monkeypatch):
    monkeypatch.setattr(storage, "DB", str(tmp_path / "quality.sqlite"))
    storage.init()


@pytest.mark.parametrize("source", ["inventory", "signups"])
@pytest.mark.parametrize(
    "gaps,duplicates", [(True, True), (True, False), (False, True), (False, False)]
)
def test_quality(source, gaps, duplicates):
    g = quality.QualityGoal(topic=source, duplicates=duplicates, gaps=gaps)
    for i in range(2):
        r = fresh(g)
        asyncio.run(Run(r).execute())
        assert r["status"] == "Completed"
        assert r["result"] == dict(
            rows=6,
            duplicates=[5] if duplicates else [],
            gaps=[3] if gaps else [],
            clean=6 - int(gaps) - int(duplicates),
        )
        assert r["edges"] == [["Lark", "Moss"], ["Lark", "Kite"]]
        assert audit(r) == dict(checked=7, invalid=[], issuer_mismatches=[])
        assert [x["delta"] for x in r["receipts"]] == [4 if not i else 0] * 3
    assert next(a for a in profiles() if a["name"] == "Moss")["score"] == 54


def test_replacement(monkeypatch):
    check = quality.check
    attempts = []

    def wrong(slot, rows):
        attempts.append(slot)
        return (
            []
            if slot == "uniqueness" and attempts.count(slot) == 1
            else check(slot, rows)
        )

    monkeypatch.setattr(quality, "check", wrong)
    r = fresh(quality.QualityGoal(topic="signups"))
    asyncio.run(Run(r).execute())
    assert r["status"] == "Completed" and r["rejected"] == ["Moss"]
    assert r["pair"] == ["Vela", "Kite"] and attempts.count("completeness") == 1


def test_task_endpoint():
    with TestClient(app) as client:
        client.headers.update(
            {
                "Origin": "http://testserver",
                "X-Pact": client.get("/api/v1/session").json()["csrf"],
            }
        )
        body = {
            "goal": {"topic": "inventory", "offline": "Kite"},
            "request": "test-quality",
        }
        run = client.post("/api/v1/runs", json=body).json()
        url = "/api/v1/runs/" + run["id"]
        assert "Completed" in client.get(url + "/events").text
        assert client.get(url).json()["pair"] == ["Moss", "Pax"]
        assert client.post(url + "/compare", json={"people": 28}).status_code == 422
        assert client.post("/api/v1/experiments/bad-work", json=body).status_code == 422


def test_preview_is_read_only():
    with TestClient(app) as client:
        client.headers.update(
            {
                "Origin": "http://testserver",
                "X-Pact": client.get("/api/v1/session").json()["csrf"],
            }
        )
        for topic in ["inventory", "signups"]:
            goal = dict(topic=topic, offline="Moss")
            history = client.get("/api/v1/runs").json()
            preview = client.post("/api/v1/preview", json=goal).json()
            assert client.get("/api/v1/runs").json() == history
            rows = preview["records"]
            assert rows[1]["code"] == rows[4]["code"] == "12"
            assert rows[2]["value"] == ""
            assert "Moss" not in preview["pair"]
            started = client.post(
                "/api/v1/runs", json=dict(goal=goal, request="preview-" + topic)
            ).json()
            url = "/api/v1/runs/" + started["id"]
            assert "Completed" in client.get(url + "/events").text
            result = client.get(url).json()
            assert result["pair"] == preview["pair"]
            assert result["catalog"]["records"] == rows
            assert result["result"]["clean"] == 4
