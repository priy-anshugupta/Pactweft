"""Offline, controlled comparison. No writes to the operator's store."""

from collections import Counter
from statistics import median
import tempfile, asyncio, time
from pathlib import Path
from backend import storage
from backend.domain import Goal, classify, oracle, CAT, join, search
from backend.engine import Run, fresh

PROMPTS = [
    [
        "a science class outing",
        "visit a sound lab",
        "learn about physics",
        "optics workshop",
        "light and sound waves",
        "science museum",
        "experiment with light",
        "learn acoustics",
        "a lab about lenses",
        "a science field trip",
    ],
    [
        "robotics club",
        "rover programming",
        "robot coding lab",
        "build a rover",
        "program robots",
        "visit a robot factory",
        "robotics enrollment",
        "learn automation",
        "experiment with a robot",
        "engineering machines",
    ],
    [
        "order some snacks",
        "soccer match",
        "play football",
        "paint art",
        "dance club",
        "music trip",
        "sports event",
        "lunch together",
        "watch a movie",
        "visit a farm",
    ],
]


async def evaluate():
    for label, items in zip(["science", "robotics", "unrelated"], PROMPTS):
        print(label, dict(Counter(classify(x)["topic"] or "abstain" for x in items)))
    for mode in ("central", "fixed", "discovery"):
        good = 0
        recovered = 0
        invalid = 0
        times = []
        messages = 0
        for i in range(30):
            g = Goal(people=16 + i % 15, budget=1600000 + 10000 * i, buffer=10 + i % 6)
            expected = oracle(g, CAT)["total"]
            assert expected is not None
            r = fresh(g)
            unavailable = i % 3 == 0
            for agent in r["team"]:
                if agent["name"] == "Rook" and unavailable:
                    agent["available"] = False
                if mode == "fixed" and agent["name"] in ("Nila", "Wren"):
                    agent["available"] = False
            now = time.perf_counter()
            if mode == "central":
                options = join(
                    g,
                    search("venue", g, CAT["venue"]),
                    search("transport", g, CAT["transport"]),
                )
                actual = options[0][0] if options else None
            else:
                await Run(r).execute()
                actual = (r["result"] or {}).get("total")
                messages += r.get("audit", {}).get("checked", 0)
            times.append((time.perf_counter() - now) * 1000)
            good += actual == expected
            recovered += unavailable and actual == expected
            invalid += actual is not None and actual != expected
        print(
            mode,
            good,
            recovered,
            invalid,
            round(median(times), 2),
            round(sorted(times)[28], 2),
            messages,
        )


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as d:
        storage.DB = str(Path(d) / "evaluation.sqlite")
        storage.init()
        asyncio.run(evaluate())
