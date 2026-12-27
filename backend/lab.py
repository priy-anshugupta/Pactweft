import asyncio, sys, json
from . import storage
from .engine import Run, fresh
from .domain import Goal, EXTRAS


async def check(case):
    r = fresh(Goal(), case)
    await Run(r).execute()
    print(
        json.dumps(
            {k: r[k] for k in ("id", "case", "status", "receipts", "report")}, indent=2
        )
    )
    return bool(r["report"] and r["report"].get("passed"))


if __name__ == "__main__":
    storage.init()
    if sys.argv[1:] == ["verify"]:
        cases = list(EXTRAS)
    elif len(sys.argv) == 3 and sys.argv[1] == "run" and sys.argv[2] in EXTRAS:
        cases = [sys.argv[2]]
    else:
        sys.exit(
            "Use verify or run followed by impersonation, fake-reviews or bad-work"
        )
    sys.exit(0 if all([asyncio.run(check(x)) for x in cases]) else 1)
