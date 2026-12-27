import asyncio, logging, uuid, time
from copy import deepcopy
from . import storage as store
from . import quality
from . import cloud
from .storage import event, save, FINAL
from .identity import Agent, Gateway, check_signature, digest
from .domain import (
    BOLT,
    TEAM,
    EXTRAS,
    Goal,
    CAT,
    discover,
    join,
    oracle,
    inspect_offer,
    search,
)

agents = {p["name"]: Agent(p["name"]) for p in TEAM + [BOLT] + list(EXTRAS.values())}


def profiles(case=""):
    return store.roster(case, agents)


def audit(r):
    """Recheck archived packets with the public keys from the run, even after restart."""
    keys = {p["name"]: p["public"] for p in r["team"]}
    keys.update(r.get("review_keys", {}))
    packets = [
        (e["actor"], e["evidence"])
        for e in r["events"]
        if isinstance(e["evidence"], dict) and "signature" in e["evidence"]
    ]
    packets.extend((a["name"], a["packet"]) for a in r.get("reviews", []))
    issues = []
    mismatches = []
    for sender, p in packets:
        try:
            body = p["body"]
            check_signature(keys[sender], body, p["signature"])
            if body["issuer"] != sender:
                mismatches.append(sender)
            if (
                body["hash"] != digest(p["payload"])
                or body["task"] != digest(r["goal"])
                or body["catalog"] != digest(r["catalog"])
                or body["run"] != r["id"]
            ):
                issues.append(sender)
        except Exception:
            issues.append(sender)
    return dict(checked=len(packets), invalid=issues, issuer_mismatches=mismatches)


def credit(r, name, delta, reason):
    old = next(p["score"] for p in r["team"] if p["name"] == name)
    new = max(0, min(100, old + delta))
    receipt = dict(
        name=name,
        before=old,
        after=new,
        delta=new - old,
        reason=reason,
        family=r["goal"]["topic"],
    )
    r["receipts"].append(receipt)
    event(r, name, f"Reputation {old} → {new}", reason, receipt)


def review(reviewer, subject, participants, owners, notes):
    if not {reviewer, subject} <= participants:
        return "Missing collaboration"
    if owners[reviewer] == owners[subject]:
        return "Shared owner"
    if (reviewer, subject) in notes:
        return "Duplicate"
    notes.add((reviewer, subject))
    return "Note only"


def projection(r, changes):
    if len(changes) != 1:
        raise ValueError("Change one field")
    team = deepcopy(r["team"])
    if "offline" in changes:
        candidate = next(
            (
                p
                for p in team
                if p["name"] == changes["offline"] and p["role"] != "lead"
            ),
            None,
        )
        if not candidate:
            raise ValueError("Invalid candidate")
        candidate["available"] = False
        changes = {}
    g = Goal(**{**r["goal"], **changes})
    pairs, reasons = discover(team, g.topic, r["rejected"])
    return dict(
        goal=g.model_dump(),
        pair=pairs[0] if pairs else [],
        reasons=reasons,
        result=oracle(g, r["catalog"]) if pairs else None,
    )


def fresh(g, case="", hold=False):
    team = profiles("outage" if isinstance(g, cloud.CloudGoal) and g.fault else case)
    if isinstance(g, quality.QualityGoal):
        for p in team:
            if p["name"] == g.offline:
                p["available"] = False
    return dict(
        id=uuid.uuid4().hex[:12],
        case=case,
        goal=g.model_dump(),
        hold=hold,
        created=time.time(),
        team=team,
        catalog=cloud.catalog(g)
        if isinstance(g, cloud.CloudGoal)
        else quality.catalog(g)
        if isinstance(g, quality.QualityGoal)
        else deepcopy(CAT),
        policy="1",
        events=[],
        rejected=[],
        receipts=[],
        reviews=[],
        edges=[],
        status="Discovery",
        pair=[],
        result=None,
        report=None,
    )


class Run:
    def __init__(self, r, guided=False, *, walkthrough=False):
        self.walkthrough = walkthrough
        self.guided = guided or walkthrough
        self.r = r
        self.cloud = "zones" in r["catalog"]
        self.quality = "records" in r["catalog"]
        self.goal = (
            cloud.CloudGoal
            if self.cloud
            else quality.QualityGoal
            if self.quality
            else Goal
        )(**r["goal"])
        self.gate = Gateway(r, agents)
        self.resume = asyncio.Event()
        self.task = None

    def checkpoint_delay(self):
        if self.walkthrough:
            # Give the audience time to see a disconnected agent before rerouting.
            rejecting = any(n in self.r["rejected"] for n in self.r["pair"])
            return (2.8 if self.cloud else 2.2) + (1.2 if rejecting else 0)
        if self.guided:
            return 1.4 if self.cloud else 0.95
        return 0

    async def checkpoint(self):
        if self.guided:
            save(self.r)
        await asyncio.sleep(self.checkpoint_delay())

    def stop(self):
        r = self.r
        if r["status"] not in FINAL:
            self.gate.revoke()
            r["status"] = "Cancelled"
            event(r, "Operator", "Stopped", "Grants revoked. No new plan or credit.")
            save(r)
            if self.task:
                self.task.cancel()

    def issue(self, name, slot, attempt=1):
        actor = agents[name]
        return self.gate.grant(actor, slot, attempt)

    def send(self, name, grant, action, payload):
        packet = agents[name].send(grant, action, payload)
        if not self.gate.receive(name, packet):
            raise ValueError("Duplicate")
        return packet

    def lab(self):
        r = self.r
        if r["case"] == "impersonation":
            grant = self.issue("Echo", "transport")
            packet = agents["Echo"].send(grant, "propose", {"offer": "T4"}, "Rook")
            denied = False
            try:
                self.gate.receive("Echo", packet)
            except PermissionError as e:
                denied = str(e) == "Issuer mismatch"
            if denied:
                credit(r, "Echo", -12, "Authenticated Echo claimed Rook’s identity")
            event(
                r,
                "Echo",
                "Issuer mismatch" if denied else "Claim accepted",
                "Authenticated as Echo · claimed Rook",
                packet,
            )
            before = next(p["score"] for p in r["team"] if p["name"] == "Rook")
            credit(r, "Rook", 0, "Claimed identity protected")
            r["report"] = dict(
                attempt="Use Rook’s reputation",
                expected="Reject Echo, protect Rook",
                blocked=denied,
                victim="Rook",
                victimScore=[before, r["receipts"][-1]["after"]],
            )
        if r["case"] == "fake-reviews":
            aliases = {f"Alias{i:02}": Agent(f"Alias{i:02}") for i in range(20)}
            gate = Gateway(r, aliases)
            r["review_keys"] = gate.keys
            notes = set()
            trials = []
            for name, a in aliases.items():
                packet = a.send(
                    gate.grant(a, "review"), "review", dict(subject="Brio", stars=5)
                )
                gate.receive(name, packet)
                participants = {agent for edge in r["edges"] for agent in edge}
                outcome = review(
                    name, packet["payload"]["subject"], participants, {}, notes
                )
                r["reviews"].append(dict(name=name, packet=packet, outcome=outcome))
                trials.append([name, outcome])
            event(
                r,
                "Brio",
                "20 signed reviews checked",
                f"{len(notes)} accepted · receipt required",
                trials,
            )
            credit(r, "Brio", 0, "Reviews cannot buy reputation")
            r["report"] = dict(
                attempt="Self-promotion through 20 extra accounts",
                expected="No accepted notes or credit",
                blocked=not notes,
                submitted=len(trials),
                accepted=len(notes),
            )

    async def specialist(self, name, slot, attempt):
        r = self.r
        grant = self.issue(name, slot, attempt)
        accepted = self.send(name, grant, "accept", {"slot": slot})
        event(r, name, "Assignment accepted", slot, accepted)
        await self.checkpoint()
        if self.cloud:
            rows = r["catalog"]["zones"]
            proposal = cloud.measure(slot, rows)
            if name == "Bolt":
                proposal["Harbor"] += 1500
            packet = self.send(name, grant, "propose", proposal)
            why = cloud.validate(slot, proposal, rows)
            summary = (
                f"{sum(v > 0 for v in proposal.values())} zones have capacity"
                if slot == "capacity"
                else f"{sum(v <= self.goal.limit for v in proposal.values())} zones meet the response time limit"
            )
        elif self.quality:
            rows = r["catalog"]["records"]
            proposal = quality.check(slot, deepcopy(rows))
            packet = self.send(name, grant, "propose", proposal)
            why = (
                "Incorrect row flags"
                if proposal != quality.verify(slot, rows)
                else None
            )
            summary = f"{slot} · {len(proposal)} flagged"
        else:
            rows = deepcopy(r["catalog"][slot])
            if name == "Flint":
                rows[-1]["capacity"] = 30
            proposal = search(slot, self.goal, rows)
            packet = self.send(name, grant, "propose", proposal)
            why = inspect_offer(slot, self.goal, proposal, r["catalog"][slot])
            summary = f"{len(proposal['offers'])} eligible · {len(proposal['excluded'])} excluded"
        event(
            r,
            name,
            "Signed offer rejected" if why else "Proposal verified",
            why or summary,
            packet,
        )
        if why:
            credit(r, name, -16, why)
            r["rejected"].append(name)
            self.gate.active.pop(name)
        return None if why else proposal

    async def attempt(self, name, slot, i):
        try:
            async with asyncio.timeout(5):
                return await self.specialist(name, slot, i)
        except TimeoutError:
            event(self.r, name, "Timeout", "Grant revoked. No penalty.")
            self.r["rejected"].append(name)
            self.gate.active.pop(name, None)

    async def collect(self):
        r = self.r
        await self.checkpoint()
        self.lab()
        if r["case"] and r["report"]:
            await self.checkpoint()
        slots = (
            cloud.ROLES
            if self.cloud
            else quality.ROLES
            if self.quality
            else ["venue", "transport"]
        )
        good = {}
        for i in (1, 2):
            pairs, reasons = discover(
                r["team"], self.goal.topic, r["rejected"], next(iter(good), None)
            )
            event(
                r,
                "Lark",
                "Partners ranked" if i == 1 else "Replacement search",
                " + ".join(pairs[0]) if pairs else "No eligible pair",
                dict(ranking=pairs, candidates=reasons),
            )
            if not pairs:
                break
            r["pair"] = pairs[0]
            r["status"] = "Working"
            save(r)
            await self.checkpoint()
            async with asyncio.TaskGroup() as tg:
                pending = {
                    n: tg.create_task(self.attempt(n, s, i))
                    for n, s in zip(r["pair"], slots)
                    if n not in good
                }
            await self.checkpoint()
            good.update(
                {n: t.result() for n, t in pending.items() if t.result() is not None}
            )
            if len(good) == 2:
                return [good[n] for n in r["pair"]]
        r["status"] = "Blocked"
        event(
            r,
            "Lark",
            "No eligible partner",
            "Retry budget exhausted or capability unavailable",
        )

    async def execute(self):
        r = self.r
        try:
            event(
                r,
                "Lark",
                "Brief locked",
                f"{self.goal.demand} requests/s · {self.goal.limit} ms limit"
                if self.cloud
                else f"6 records · {self.goal.topic}"
                if self.quality
                else f"{self.goal.people} travelers · {self.goal.topic}",
                r["goal"],
            )
            # Seven sequential checkpoints can exceed 20s in the walkthrough.
            # Preserve the normal run deadline and the per-specialist timeout.
            async with asyncio.timeout(45 if self.walkthrough else 20):
                results = await self.collect()
            if results:
                if r["hold"]:
                    r["status"] = "Inspection"
                    event(
                        r,
                        "Operator",
                        "Inspection pause",
                        "Continue to verify or stop this run",
                    )
                    save(r)
                    try:
                        await asyncio.wait_for(self.resume.wait(), timeout=180)
                    except TimeoutError:
                        r["status"] = "Cancelled"
                        event(
                            r,
                            "Controller",
                            "Inspection expired",
                            "No final plan or new credit.",
                        )
                        return
                r["status"] = "Checking"
                if self.guided:
                    event(
                        r,
                        "Checker",
                        "Testing each zone failure"
                        if self.cloud
                        else "Checking records"
                        if self.quality
                        else "Checking combinations",
                        "Comparing every possible group and removing one zone at a time"
                        if self.cloud
                        else "Rechecking every record"
                        if self.quality
                        else "Recomputing cost, capacity and timing from the catalog",
                    )
                await self.checkpoint()
                if r["status"] != "Checking":
                    return
                if self.cloud:
                    rows = r["catalog"]["zones"]
                    plan = cloud.optimize(self.goal, rows, *results)
                    signed = self.send(
                        "Lark",
                        self.issue("Lark", "lead"),
                        "plan",
                        list(plan) if plan else [],
                    )
                    expected, truth = cloud.verify(self.goal, rows)
                    if plan != expected:
                        raise ValueError("Independent failover check failed")
                    event(
                        r,
                        "Lark",
                        "Recovery checked",
                        f"{truth['feasible']} valid groups out of {truth['checked']}",
                        signed,
                    )
                elif self.quality:
                    rows = r["catalog"]["records"]
                    plan = quality.report(rows, *results)
                    signed = self.send("Lark", self.issue("Lark", "lead"), "plan", plan)
                    truth = quality.report(
                        rows, *(quality.verify(slot, rows) for slot in quality.ROLES)
                    )
                    if plan != truth:
                        raise ValueError("Independent record check failed")
                    event(
                        r,
                        "Lark",
                        "Records checked",
                        f"{truth['clean']} of {len(rows)} records passed both checks",
                        signed,
                    )
                else:
                    plan = [list(t) for t in join(self.goal, *results)]
                    signed = self.send("Lark", self.issue("Lark", "lead"), "plan", plan)
                    truth = oracle(self.goal, r["catalog"])
                    if plan != truth.get("options", []):
                        raise ValueError("Independent verification failed")
                    event(
                        r,
                        "Lark",
                        "Plan checked",
                        f"{len(plan)} feasible pairs · independent catalog scan",
                        signed,
                    )
                r["result"] = truth
                r["status"] = "Completed" if plan else "No plan"
                if plan and r["case"] not in ("impersonation", "fake-reviews"):
                    for n in ["Lark", *r["pair"]]:
                        p = next(x for x in r["team"] if x["name"] == n)
                        seen = any(
                            h.get("family") == self.goal.topic and h["delta"] > 0
                            for h in p["history"]
                        )
                        credit(
                            r,
                            n,
                            0 if seen else 4,
                            "Family already credited"
                            if seen
                            else "Verified contribution",
                        )
                    r["edges"] = [["Lark", n] for n in r["pair"]]
                    participants = {"Lark", *r["pair"]}
                    owners = {p["name"]: p["owner"] for p in r["team"]}
                    notes = set()
                    for name in r["pair"]:
                        note = self.send(
                            "Lark",
                            self.issue("Lark", "review"),
                            "review",
                            dict(
                                subject=name,
                                receipt=r["id"],
                                note="Verified contribution",
                            ),
                        )
                        outcome = review("Lark", name, participants, owners, notes)
                        event(
                            r,
                            "Lark",
                            outcome,
                            f"{name} · verified collaboration, no extra points",
                            note,
                        )
                event(r, "Checker", r["status"], "Independent check complete", truth)
            if r["receipts"]:
                # Replay selection with only the receipt and job counts changed.
                updated = deepcopy(r["team"])
                for p in updated:
                    for h in r["receipts"]:
                        if p["name"] == h["name"]:
                            p["score"] = h["after"]
                    if any(p["name"] in edge for edge in r["edges"]):
                        p["jobs"] += 1
                ranking, _ = discover(updated, self.goal.topic)
                r["nextPair"] = ranking[0] if ranking else []
            r["audit"] = audit(r)
            if r["case"] == "bad-work":
                r["report"] = dict(
                    attempt="Flint claims Reed has 30 seats",
                    expected="Reject, replace with Rook, finish at ₹15,000",
                    blocked="Flint" in r["rejected"],
                    recovered="Rook" in r["pair"] and r["status"] == "Completed",
                )
            if r["case"]:
                changes = {x["name"]: x["after"] for x in r["receipts"]}
                target = {
                    "impersonation": {"Echo": 38, "Rook": 74},
                    "fake-reviews": {"Brio": 50},
                    "bad-work": {"Flint": 62, "Rook": 78},
                }[r["case"]]
                passed = (
                    r["report"]["blocked"]
                    and not r["audit"]["invalid"]
                    and r["status"] == "Completed"
                    and r["result"]["total"] == 1500000
                    and all(changes.get(k) == v for k, v in target.items())
                )
                r["report"]["passed"] = passed
                if not passed:
                    r["status"] = "Control failed"
        except asyncio.CancelledError:
            raise
        except Exception as e:
            logging.exception("Run failed")
            r["status"] = "Failed"
            event(r, "Controller", "Execution failed", type(e).__name__)
        finally:
            self.gate.revoke()
            save(r)
