"""Explicit, paid OpenAI integration check using synthetic tasks and a temporary DB."""

import os
import tempfile
from getpass import getpass
from pathlib import Path

from fastapi.testclient import TestClient

from backend import app
from backend import planner
from backend import storage


def main():
    if app.PUBLIC:
        raise SystemExit("Run this check locally only.")
    os.environ["PACT_AI"] = "openai"
    if not planner.provider():
        os.environ["OPENAI_API_KEY"] = getpass("Temporary API key (hidden): ").strip()
    if not planner.provider():
        raise SystemExit("Missing local OpenAI configuration.")
    with tempfile.TemporaryDirectory() as folder:
        storage.DB = str(Path(folder) / "isolated.sqlite")
        with TestClient(app.app) as client:
            check(client)


def check(client):
    base = "/api/v1/"
    session = client.get(base + "session").json()
    assert session["model"] == "gpt-5.4-mini" and not session["hosted"]
    client.headers.update({"Origin": "http://testserver", "X-Pact": session["csrf"]})

    def ask(path, text):
        response = client.post(base + path, json={"text": text})
        response.raise_for_status()
        data = response.json()
        if not data["remote"] or data["source"] != "gpt-5.4-mini":
            raise SystemExit(
                f"Live test stopped. {data['source']}. Fallback does not count."
            )
        print(
            data["source"],
            path,
            data.get("goal") or data.get("answer"),
            data.get("review", data.get("events")),
        )
        return data

    def execute(path, request, goal):
        response = client.post(base + path, json={"goal": goal, "request": request})
        response.raise_for_status()
        url = "runs/" + response.json()["id"]
        client.get(base + url + "/events").raise_for_status()
        report = client.get(base + url + "/report").json()
        assert report["status"] == "Completed" and not report["audit"]["invalid"]
        print("Verified", report["pair"], report["result"]["total"] // 100, "INR")
        return url, report

    first = ask(
        "plan",
        "Twenty-eight students plus two teachers, science. A ceiling of sixteen thousand rupees, a quarter-hour buffer, step-free access, back by four in the afternoon.",
    )
    assert first["goal"] == dict(
        people=30,
        budget=1600000,
        topic="science",
        accessible=True,
        deadline=960,
        buffer=15,
    )
    assert not first["review"] and not first["defaults"]
    url, trip = execute("runs", "live-science", first["goal"])
    assert trip["result"]["total"] == 1500000
    other = ask(
        "plan",
        "Robotics for 24 students under ₹17,000. Back by 15:00 with a 10 minute transfer. Stairs are fine.",
    )
    assert other["goal"] == dict(
        people=24,
        budget=1700000,
        topic="robotics",
        accessible=False,
        deadline=900,
        buffer=10,
    )
    assert not other["review"] and not other["defaults"]
    _, robot = execute("runs", "live-robotics", other["goal"])
    assert robot["pair"][0] == "Nila"
    result = ask(url + "/ask", "How much did the chosen trip cost?")
    assert "15,000" in result["answer"] and result["events"]
    assert client.get(base + url).json() == trip
    url, attack = execute("experiments/bad-work", "live-replacement", first["goal"])
    assert attack["report"]["passed"] and attack["rejected"] == ["Flint"]
    for text, expected in [
        ("Why was Flint replaced?", "Signed offer rejected"),
        ("How did their reputation scores change?", "78 → 62"),
    ]:
        result = ask(url + "/ask", text)
        assert expected in result["answer"] and result["events"]
    assert client.get(base + url).json() == attack
    print("5 live responses verified. Answering questions preserved both reports.")


if __name__ == "__main__":
    main()
