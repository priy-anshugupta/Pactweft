"""Synthetic campus and independent trip agents. Money is always integer paise."""

from itertools import product
from .quality import ROLES
from . import cloud
from pydantic import BaseModel, ConfigDict, Field
from typing import Literal
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline


class Goal(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    people: int = Field(30, ge=1, le=100)
    budget: int = Field(1600000, ge=0, le=10000000)
    buffer: int = Field(15, ge=0, le=90)
    deadline: int = Field(960, ge=480, le=1200)
    accessible: bool = True
    topic: Literal["science", "robotics"] = "science"


SESSIONS = [
    dict(
        id=i, name=n, start=s, end=e, capacity=c, price=p * 100, accessible=a, topics=t
    )
    for i, n, s, e, c, p, a, t in [
        ("S1", "Orbit lab", 600, 690, 36, 300, True, ["science", "robotics"]),
        ("S2", "Light lab", 630, 720, 32, 260, True, ["science"]),
        ("S3", "Sound lab", 660, 720, 29, 200, False, ["science"]),
    ]
]
COACHES = [
    dict(
        id=i,
        name=n,
        arrival=a,
        pickup=p,
        back=b,
        capacity=c,
        price=f * 100,
        accessible=True,
    )
    for i, n, a, p, b, c, f in [
        ("T1", "Cedar", 590, 740, 785, 32, 7200),
        ("T2", "Elm", 620, 750, 795, 36, 6600),
        ("T3", "Ash", 570, 750, 800, 40, 7800),
        ("T4", "Reed", 585, 740, 785, 29, 5900),
    ]
]
CAT = dict(venue=SESSIONS, transport=COACHES)
TRAIN = {
    "science": [
        "science day",
        "physics and light",
        "optics science",
        "science trip",
        "explore light",
        "school science visit",
        "sound experiment",
        "lab science",
        "sound and light",
        "science",
    ],
    "robotics": [
        "program a rover",
        "robotics trip",
        "coding robots",
        "robotics",
        "programming robots",
        "robot workshop",
        "robotics day",
        "robotics and automation",
        "build a robot",
        "robotics lab",
    ],
    "other": [
        "order lunch",
        "football",
        "music concert",
        "dancing",
        "play games",
        "paint a picture",
        "food",
        "sports",
        "lunch",
        "art class",
    ],
}
model = make_pipeline(TfidfVectorizer(), LogisticRegression(C=15, random_state=7))
model.fit(
    [x for xs in TRAIN.values() for x in xs], [k for k, xs in TRAIN.items() for _ in xs]
)


def classify(text):
    probs = model.predict_proba([text])[0]
    label = model.classes_[probs.argmax()]
    return dict(
        topic=label if max(probs) >= 0.70 and label != "other" else None,
        confidence=round(float(max(probs)), 3),
    )


def profile(name, owner, role, jobs=0):
    return dict(
        name=name,
        owner=owner,
        role=role,
        jobs=jobs,
        available=True,
        topics=["inventory", "signups"]
        if role in ROLES
        else ["science", "robotics", "inventory", "signups"]
        if role == "lead"
        else ["science"]
        if name == "Iris"
        else ["science", "robotics"],
        tools=["discover", "delegate", "plan"]
        if role == "lead"
        else [role + ".read", "propose"],
    )


TEAM = [
    profile(*a)
    for a in [
        ("Lark", "Grove", "lead", 0),
        ("Iris", "Prism", "venue", 5),
        ("Nila", "Beam", "venue", 3),
        ("Rook", "Pine", "transport", 6),
        ("Wren", "Lake", "transport", 4),
        ("Moss", "Vale", "uniqueness", 0),
        ("Pax", "Cove", "completeness", 0),
        ("Vela", "Fern", "uniqueness", 0),
        ("Kite", "Crest", "completeness", 0),
    ]
]
# Each specialist has explicit, scoped skills for its second workflow.
BOLT = profile("Bolt", "Quarry", "uniqueness")
for member in [*TEAM, BOLT]:
    if member["role"] in ROLES or member["role"] == "lead":
        member["topics"].append("cloud")
    if member["role"] in ROLES:
        member["tools"].append(cloud.ROLES[ROLES.index(member["role"])] + ".read")


def assigned_role(agent, topic):
    role = agent["role"]
    if topic == "cloud" and role in ROLES:
        return cloud.ROLES[ROLES.index(role)]
    return role


EXTRAS = {
    "bad-work": profile("Flint", "Brick", "transport", 7),
    "impersonation": profile("Echo", "Quartz", "transport"),
    "fake-reviews": profile("Brio", "Mica", "transport"),
}


def discover(team, topic, blocked=(), keep=None):
    lead = next(p for p in team if p["role"] == "lead")
    reasons = {}
    for p in team:
        if p == lead:
            continue
        r = next(
            (
                why
                for test, why in [
                    (p["name"] in blocked, "rejected"),
                    (not p["available"], "unavailable"),
                    (p["score"] < 40, "below 40"),
                    (topic not in p["topics"], "topic mismatch"),
                    (p["owner"] == lead["owner"], "shared owner"),
                    (
                        not {assigned_role(p, topic) + ".read", "propose"}.issubset(
                            p["tools"]
                        ),
                        "missing scope",
                    ),
                ]
                if test
            ),
            None,
        )
        reasons[p["name"]] = r or f"eligible · {p['score']} / {p['jobs']} cases"
    candidates = [p for p in team if reasons.get(p["name"], "").startswith("eligible")]
    slots = (
        cloud.ROLES
        if topic == "cloud"
        else ROLES
        if topic in ("inventory", "signups")
        else ("venue", "transport")
    )
    pairs = [
        (a, b)
        for a, b in product(candidates, repeat=2)
        if assigned_role(a, topic) == slots[0]
        and assigned_role(b, topic) == slots[1]
        and a["owner"] != b["owner"]
        and (not keep or keep in (a["name"], b["name"]))
    ]
    pairs.sort(
        key=lambda pair: (
            -sum(p["score"] for p in pair),
            -sum(p["jobs"] for p in pair),
            *[p["name"] for p in pair],
        )
    )
    return [[a["name"], b["name"]] for a, b in pairs], reasons


def search(role, g, rows):
    offers, excluded = [], {}
    for x in rows:
        why = []
        if x["capacity"] < g.people:
            why.append("capacity")
        if g.accessible and not x["accessible"]:
            why.append("access")
        if role == "venue" and g.topic not in x["topics"]:
            why.append("topic")
        if role == "transport" and x["back"] > g.deadline:
            why.append("return")
        if why:
            excluded[x["id"]] = why
        else:
            offers.append(
                dict(x, cost=x["price"] * (g.people if role == "venue" else 1))
            )
    return dict(offers=sorted(offers, key=lambda x: x["cost"]), excluded=excluded)


def join(g, v, t):
    valid = []
    for s, c in product(v["offers"], t["offers"]):
        if c["arrival"] + g.buffer <= s["start"] and s["end"] + g.buffer <= c["pickup"]:
            total = s["cost"] + c["cost"]
            if total <= g.budget:
                valid.append((total, c["back"], s["id"], c["id"]))
    return sorted(valid)


def oracle(g, catalog):
    """Recompute directly from source, including the minimum with budget relaxed."""
    eligible = {}
    costs = []
    for s in catalog["venue"]:
        for c in catalog["transport"]:
            if min(s["capacity"], c["capacity"]) < g.people:
                continue
            if g.topic not in s["topics"]:
                continue
            if g.accessible and not (s["accessible"] and c["accessible"]):
                continue
            if min(s["start"] - c["arrival"], c["pickup"] - s["end"]) < g.buffer:
                continue
            if c["back"] > g.deadline:
                continue
            cost = g.people * s["price"] + c["price"]
            costs.append(cost)
            if cost <= g.budget:
                eligible[cost, c["back"], s["id"], c["id"]] = (s, c)
    if not eligible:
        return dict(total=None, minimum=min(costs, default=None))
    best = min(eligible)
    s, c = eligible[best]
    return dict(
        total=best[0],
        remaining=g.budget - best[0],
        tickets=g.people * s["price"],
        session=s,
        coach=c,
        options=[list(k) for k in sorted(eligible)],
    )


def inspect_offer(role, g, data, rows):
    actual = {x["id"]: x for x in rows}
    seen = set()
    for x in data["offers"]:
        i = x["id"]
        if i not in actual or i in seen:
            return "Unknown or duplicate offer"
        seen.add(i)
        source = actual[i]
        if source["capacity"] != x["capacity"]:
            return f"{source['name']} · claimed {x['capacity']}, actual {source['capacity']} places"
        if x != {
            **source,
            "cost": source["price"] * (g.people if role == "venue" else 1),
        }:
            return "Price or details mismatch"
    expected = {}
    for i, x in actual.items():
        rules = {
            "capacity": g.people > x["capacity"],
            "access": g.accessible and not x["accessible"],
            "topic": g.topic not in x.get("topics", [g.topic]),
            "return": g.deadline < x.get("back", 0),
        }
        if any(rules.values()):
            expected[i] = [k for k in rules if rules[k]]
    if expected != data["excluded"] or set(actual) - set(expected) != seen:
        return "Incorrect exclusions"
