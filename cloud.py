"""A synthetic service recovery exercise. No external connections or actions."""

from itertools import combinations
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field


class Zone(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")
    capacity: int = Field(ge=0, le=5000)
    latency: int = Field(ge=1, le=500)
    cost: int = Field(ge=1, le=500)
    online: bool = True


NAMES = ("North", "East", "West", "South", "Central", "Harbor")
SAMPLE = (
    (900, 45, 46),
    (700, 65, 39),
    (550, 33, 27),
    (650, 52, 32),
    (1500, 145, 10),
    (850, 27, 18),
)
ROLES = ("capacity", "latency")


class CloudGoal(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")
    topic: Literal["cloud"]
    demand: int = Field(1200, ge=1, le=25000)
    limit: int = Field(80, ge=1, le=500)
    fault: bool = False
    zones: list[Zone] = Field(
        default_factory=lambda: [
            Zone(capacity=c, latency=l, cost=p, online=i != 5)
            for i, (c, l, p) in enumerate(SAMPLE)
        ],
        min_length=6,
        max_length=6,
    )


def catalog(goal):
    return {
        "zones": [
            dict(name=n, **z.model_dump())
            for n, z in zip(NAMES, goal.zones, strict=True)
        ]
    }


def measure(role, rows):
    if role == "capacity":
        return {z["name"]: z["capacity"] if z["online"] else 0 for z in rows}
    if role == "latency":
        return {z["name"]: z["latency"] for z in rows}
    raise ValueError("Invalid assignment")


def validate(role, proposal, rows):
    for z in rows:
        truth = 0 if role == "capacity" and not z["online"] else z[role]
        actual = proposal.get(z["name"])
        if actual != truth:
            return f"{z['name']} · claimed {actual}, measured {truth} {'requests/s' if role == 'capacity' else 'ms'}"
    if len(rows) != len(proposal):
        return "Unexpected zone"


def optimize(goal, rows, capacity, latency):
    """Branch and bound. Losing the largest zone gives the worst residual throughput."""
    best = None

    def search(index, selected, total, largest, cost):
        nonlocal best
        if total - largest >= goal.demand:
            candidate = (cost, len(selected), selected, total - largest)
            if best is None or candidate < best:
                best = candidate
            return
        if index == len(rows) or best and cost >= best[0]:
            return
        z = rows[index]
        name = z["name"]
        c = capacity[name]
        if c > 0 and latency[name] <= goal.limit:
            search(
                index + 1,
                selected + [name],
                total + c,
                max(largest, c),
                cost + z["cost"],
            )
        search(index + 1, selected, total, largest, cost)

    search(0, [], 0, 0, 0)
    return best


def verify(goal, rows):
    """Independent checker explicitly removes each chosen zone in every nonempty subset."""
    best = None
    feasible = 0
    checked = 0
    for n in range(1, len(rows) + 1):
        for group in combinations(rows, n):
            checked += 1
            if any(
                not z["online"] or z["capacity"] == 0 or z["latency"] > goal.limit
                for z in group
            ):
                continue
            losses = {
                lost["name"]: sum(z["capacity"] for z in group if z != lost)
                for lost in group
            }
            if any(c < goal.demand for c in losses.values()):
                continue
            feasible += 1
            option = (
                sum(z["cost"] for z in group),
                n,
                list(losses),
                min(losses.values()),
            )
            if best is None or option < best:
                best = option
                evidence = losses
    result = dict(
        checked=checked,
        feasible=feasible,
        selected=best[2] if best else [],
        cost=best[0] if best else None,
        remainingCapacity=best[3] if best else None,
        losses=evidence if best else {},
    )
    return best, result
