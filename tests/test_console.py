"""Offline regression suite. The only HTTP provider here is a stub."""

import asyncio
import json
import time

from fastapi.testclient import TestClient
import httpx
import pytest
from backend import app as server
from backend import storage
from backend import planner


@pytest.fixture(autouse=True)
def sandbox(tmp_path, monkeypatch):
    monkeypatch.setattr(storage, "DB", str(tmp_path / "case.sqlite"))
    monkeypatch.setenv("PACT_AI", "offline")
    planner.calls.clear()
    yield
    planner.calls.clear()


@pytest.mark.parametrize(
    "text,fields",
    [
        (
            "28 students and 2 teachers, budget ₹16,000, by 4 pm",
            dict(people=30, budget=1600000, deadline=960),
        ),
        (
            "Robotics for 24 students under ₹17,000. Back by 15:00 with a 10 minute transfer. Stairs are fine.",
            dict(
                people=24,
                budget=1700000,
                deadline=900,
                buffer=10,
                accessible=False,
                topic="robotics",
            ),
        ),
        (
            "Depart at 9 am and get back at 3:30 pm. 18k rupees for 27 people.",
            dict(deadline=930, budget=1800000, people=27),
        ),
        (
            "program a rover, 27 people, 16k rupees",
            dict(topic="robotics", people=27, budget=1600000),
        ),
    ],
)
def test_local(text, fields):
    result = asyncio.run(planner.plan(text))
    assert result["remote"] is False
    assert not set(fields).intersection(result["defaults"] + result["review"])
    assert fields.items() <= result["goal"].items()


def test_conflicting_numbers():
    result = asyncio.run(planner.plan("22 people or 32 people, ₹200000, back by 12:90"))
    assert result["review"] == ["budget", "deadline", "people"]


def test_hosted_provider(monkeypatch):
    monkeypatch.setattr(planner, "PUBLIC", "https://testserver")
    monkeypatch.setenv("PACT_AI", "openai")
    monkeypatch.setenv("OPENAI_API_KEY", "unusable")
    assert not planner.provider()
    monkeypatch.setenv("PACT_AI", "groq")
    monkeypatch.setenv("GROQ_API_KEY", "stub")
    outputs = [
        '{"people":28,"rupees":null,"buffer":null,"deadline":null,"accessible":null,"topic":"robotics"}',
        '{"execute":true}',
        "unavailable",
    ]

    async def post(client, url, headers, json):
        assert url == "https://api.groq.com/openai/v1/chat/completions"
        assert json["model"] == "openai/gpt-oss-20b"
        assert json["response_format"]["json_schema"]["strict"]
        reply = outputs.pop(0)
        return httpx.Response(
            429 if reply == "unavailable" else 200,
            json={"choices": [{"message": {"content": reply}}]},
        )

    monkeypatch.setattr(httpx.AsyncClient, "post", post)
    assert (
        asyncio.run(planner.plan("twenty eight students for robotics"))["goal"][
            "people"
        ]
        == 28
    )
    assert not asyncio.run(planner.plan("30 people"))["remote"]
    assert asyncio.run(planner.plan("29 people"))["goal"]["people"] == 29
    assert not outputs
    assert (
        asyncio.run(planner.plan("never@send.example"))["source"]
        == "Sensitive text withheld"
    )
    monkeypatch.setenv("PACT_AI_DAILY_LIMIT", "3")
    assert asyncio.run(planner.plan("29 people"))["source"] == "AI limit reached"


def test_monitor_checks_without_session():
    with TestClient(server.app) as client:
        for path in ("/", "/healthz"):
            response = client.head(path)
            assert response.status_code == 200
            assert response.content == b""
            assert "set-cookie" not in response.headers
        assert client.head("/api/v1/agents").status_code == 403
        assert client.get("/api/v1/session").status_code == 200
        assert client.post("/api/v1/reset/blank", json={}).status_code == 403
        assert client.post("/api/v1/reset/blank", content=b"x" * 8193).status_code == 413


def test_two_hosted_visitors(monkeypatch):
    origin = "https://testserver"
    for module in (planner, server):
        monkeypatch.setattr(module, "PUBLIC", origin)
    base = "/api/v1/"
    with TestClient(server.app, base_url=origin) as client:
        assert client.get("/healthz").json() == {"ok": True}
        assert client.get(base + "agents").status_code == 403

        def session():
            client.cookies.clear()
            response = client.get(base + "session")
            assert "Secure" in response.headers["set-cookie"]
            return client.cookies["operator"], response.json()["csrf"]

        def switch(pair):
            client.cookies.clear()
            client.cookies.set("operator", pair[0])
            client.headers.update({"Origin": origin, "X-Pact": pair[1]})

        a, b = session(), session()
        assert a != b
        switch(a)
        body = {"request": "matching-id", "hold": True}
        run = client.post(base + "runs", json=body).json()["id"]
        path = base + "runs/" + run
        for _ in range(100):
            if client.get(path).json()["status"] == "Inspection":
                break
            time.sleep(0.01)
        assert client.get(path).json()["status"] == "Inspection"
        switch(b)
        assert client.get(base + "runs").json() == []
        assert client.get(path + "/report").status_code == 404
        assert client.post(path + "/stop", json={}).status_code == 404
        assert client.post(path + "/continue", json={}).status_code == 409
        assert client.post(base + "reset/blank", json={}).status_code == 200
        assert all(p["score"] == 50 for p in client.get(base + "agents").json())
        other = client.post(base + "runs", json={**body, "hold": False}).json()
        assert other["id"] != run
        assert "Completed" in client.get(base + "runs/" + other["id"] + "/events").text
        switch(a)
        assert client.get(path).json()["status"] == "Inspection"
        assert client.post(path + "/continue", json={}).status_code == 200
        assert "Completed" in client.get(path + "/events").text
        assert len(client.get(base + "runs").json()) == 1
        assert client.get(path).json()["result"]["total"] == 1500000
        before = client.get(path).json()
        answer = client.post(path + "/ask", json={"text": "cost?"}).json()
        assert "15,000" in answer["answer"] and answer["events"]
        assert before == client.get(path).json()
        assert "cost?" not in json.dumps(before)
        assert (
            client.post(
                base + "plan",
                json={"text": "30 people"},
                headers={"Origin": "https://elsewhere.example"},
            ).status_code
            == 403
        )
