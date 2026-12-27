from copy import deepcopy
import asyncio
from backend import storage as db
from backend.domain import Goal
from backend.engine import Run, fresh, audit


def test_archive(monkeypatch, tmp_path):
    monkeypatch.setattr(db, "DB", str(tmp_path / "evidence.sqlite"))
    db.init()
    r = fresh(Goal(), "fake-reviews")
    asyncio.run(Run(r).execute())
    assert audit(r)["checked"] == 25
    archived = deepcopy(r)
    archived["reviews"][3]["packet"]["payload"]["stars"] = 1
    assert audit(archived)["invalid"] == ["Alias03"]
    assert audit(r)["invalid"] == []


def test_late_write(monkeypatch, tmp_path):
    monkeypatch.setattr(db, "DB", str(tmp_path / "late.sqlite"))
    db.init()

    async def scenario():
        j = Run(fresh(Goal(), hold=True))
        j.task = asyncio.create_task(j.execute())
        while j.r["status"] != "Inspection":
            await asyncio.sleep(0.001)
        j.stop()
        j.resume.set()
        await asyncio.gather(j.task, return_exceptions=True)
        assert not db.get(j.r["id"])["receipts"]
        assert not j.gate.active

    asyncio.run(scenario())
