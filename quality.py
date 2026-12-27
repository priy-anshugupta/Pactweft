"""Synthetic record checks for the data quality workflow."""

from typing import Literal
from pydantic import BaseModel, ConfigDict, Field


class Sample(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    code: str = Field(pattern=r"^[0-9]{1,4}$")
    value: str = Field(max_length=24, pattern=r"^[a-zA-Z ]*$")


class QualityGoal(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    topic: Literal["inventory", "signups"]
    entries: list[Sample] | None = Field(None, min_length=6, max_length=6)
    duplicates: bool = True
    gaps: bool = True
    offline: Literal["", "Moss", "Pax", "Vela", "Kite"] = ""


ROLES = ("uniqueness", "completeness")


def catalog(g):
    if g.entries:
        return {
            "records": [
                dict(row=i + 1, code=str(int(x.code)), value=x.value.strip())
                for i, x in enumerate(g.entries)
            ]
        }
    labels = (
        ["Notebook", "Blue pen", "Eraser", "Ruler", "Glue stick", "Pencil"]
        if g.topic == "inventory"
        else ["Asha", "Ravi", "Meera", "Kabir", "Diya", "Arun"]
    )
    rows = [dict(row=i + 1, code=str(11 + i), value=v) for i, v in enumerate(labels)]
    if g.duplicates:
        rows[4]["code"] = rows[1]["code"]
    if g.gaps:
        rows[2]["value"] = ""
    return {"records": rows}


def check(role, rows):
    if role == "completeness":
        return [x["row"] for x in rows if not x["value"].strip()]
    if role != "uniqueness":
        raise ValueError("Unknown check")
    seen = set()
    duplicates = []
    for row in rows:
        if row["code"] in seen:
            duplicates.append(row["row"])
        seen.add(row["code"])
    return duplicates


def verify(role, rows):
    """Reference scan uses a pairwise comparison independent of the set-based worker."""
    if role == "uniqueness":
        return [
            x["row"]
            for i, x in enumerate(rows)
            if any(y["code"] == x["code"] for y in rows[:i])
        ]
    if role == "completeness":
        return [x["row"] for x in rows if len(x["value"].split()) == 0]
    raise ValueError("Unknown check")


def report(rows, duplicates, gaps):
    flagged = set(duplicates + gaps)
    return dict(
        rows=len(rows), duplicates=duplicates, gaps=gaps, clean=len(rows) - len(flagged)
    )
