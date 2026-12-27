import { useState, useEffect } from "react";
import { ArrowRight } from "lucide-react";
import Constellation from "../network/Constellation";
import { Agent, Entry, Run, done, isIsolated } from "../model";
import { Go } from "../Navigation";

export function ranked(r: Run) {
  return r.events.filter(
    (e) => e.title === "Partners ranked" || e.title === "Replacement search",
  );
}
export const rankData = (e: Entry) =>
  e.evidence as { ranking: string[][]; candidates: Record<string, string> };
export function choice(r: Run, e: Entry) {
  const { ranking, candidates } = rankData(e);
  const [first, second] = ranking;
  if (!first) return "No eligible pair remained.";
  const totals = (pair: string[], k: "score" | "jobs") =>
    r.team.filter((a) => pair.includes(a.name)).reduce((n, a) => n + a[k], 0);
  const score = totals(first, "score"),
    names = first.join(" + ");
  const unavailable = Object.entries(candidates)
    .filter(([, why]) => why === "unavailable")
    .map(([n]) => n);
  const lead = unavailable.length
    ? unavailable.join(", ") + " unavailable. "
    : "";
  if (!second) return lead + names + " is the only eligible pair.";
  const other = totals(second, "score");
  return (
    lead +
    names +
    " vs " +
    second.join(" + ") +
    ". " +
    (score !== other
      ? "Combined trust decides it, " + score + " to " + other + "."
      : totals(first, "jobs") !== totals(second, "jobs")
        ? "Trust is tied at " +
          score +
          ". Completed cases break the tie, " +
          totals(first, "jobs") +
          " to " +
          totals(second, "jobs") +
          "."
        : "Both have " +
          score +
          " trust points and equal experience. Alphabetical order breaks the tie.")
  );
}
export function spoken(e: Entry) {
  const task: Record<string, string> = {
    capacity: "how much traffic each location can handle",
    latency: "which locations respond fast enough",
    uniqueness: "which numbers appear twice",
    completeness: "which names are missing",
    venue: "the available venues",
    transport: "the available coaches",
  };
  switch (e.title) {
    case "Brief locked":
      return "I’ll find two independent specialists for this task.";
    case "Partners ranked":
      return (
        "I chose " + e.detail + " after checking skills, owners and past work."
      );
    case "Assignment accepted":
      return "I’ll check " + (task[e.detail] || e.detail) + ".";
    case "Proposal verified":
      return (
        "My signed answer passed the source check. " +
        e.detail
          .replace("uniqueness · ", "Repeated numbers · ")
          .replace("completeness · ", "Missing names · ") +
        "."
      );
    case "Signed offer rejected":
      return "My signed answer failed the check. " + e.detail + ".";
    case "Replacement search":
      return (
        "I kept verified work and selected " +
        e.detail +
        ". Only the failed assignment needs to run again."
      );
    case "Issuer mismatch":
      return "I signed as Echo but claimed to be Rook. The gateway refused the claim.";
    case "20 signed reviews checked":
      return "The review check found " + e.detail + ".";
    case "Inspection pause":
      return "Waiting for your approval. You can still stop this task.";
    case "Records checked":
    case "Plan checked":
    case "Recovery checked":
      return "I combined the signed answers. " + e.detail + ".";
    case "Completed":
      return "I verified the final result independently.";
    case "No plan":
      return "No plan satisfies all the rules.";
    case "Stopped":
      return "Stopped. The team’s permissions were revoked.";
    default:
      return e.title + " · " + e.detail;
  }
}
export function Feed({ run: r, replay }: { run: Run; replay: boolean }) {
  const entries = r.events.filter(
    (e) => !e.title.startsWith("Reputation") && e.title !== "Note only",
  );
  const [all, more] = useState(false);
  return (
    <section className="comms">
      <div className="split">
        <h3>Team messages</h3>
        <small>{replay ? "Replay" : done(r) ? "Recorded" : "Live"}</small>
      </div>
      <p className="minor">Plain-English summaries of recorded events.</p>
      <ol aria-live="polite">
        {(all ? entries : entries.slice(-4)).map((e) => (
          <li
            key={e.seq}
            className={
              e.title.includes("rejected") || e.title === "Issuer mismatch"
                ? "denial"
                : ""
            }
          >
            <span>#{e.seq}</span>
            <div>
              <b>{e.actor}</b> {spoken(e)}
            </div>
          </li>
        ))}
      </ol>
      {entries.length > 4 && (
        <button className="link" onClick={() => more(!all)}>
          {all ? "Show latest" : "Show all " + entries.length + " messages"}
        </button>
      )}
    </section>
  );
}
export function TrustChange({ run: r }: { run: Run }) {
  const initial = ranked(r)[0];
  return (
    <section className="trustMove">
      <h3>How trust changed</h3>
      <p className="scoreHint">
        Gray shows the starting score. The lower bar shows the result. A new
        verified topic earns 4 points once. Repeat successes still count as
        completed work.
      </p>
      <div className="scores">
        {r.receipts.map((h) => (
          <article
            key={h.name}
            id={"actor-" + h.name}
            className={h.before > h.after ? "loss" : ""}
          >
            <small>{h.name}</small>
            <h3>
              {h.before} → {h.after}
            </h3>
            <div className="scoreline">
              <i style={{ width: h.before + "%" }} />
              <i style={{ width: h.after + "%" }} />
            </div>
            <p>
              {h.reason === "Family already credited"
                ? "Already credited for this topic"
                : h.reason}
            </p>
          </article>
        ))}
      </div>
      {initial && r.nextPair && (
        <div className="future">
          <b>Who would win the same job next?</b>
          <p>
            {rankData(initial).ranking[0]?.join(" + ") || "No pair"} →{" "}
            {r.nextPair.join(" + ") || "No eligible pair"}
          </p>
          <span>
            Same task and availability, with the new scores and case counts.{" "}
            {isIsolated(r)
              ? "This exercise leaves your main network unchanged."
              : "Future tasks use the updated history."}
          </span>
        </div>
      )}
    </section>
  );
}
export function TeamView({
  run,
  team,
  go,
}: {
  run: Run;
  team: Agent[];
  go: Go;
}) {
  const [inspect, set] = useState("");
  const [frame, seek] = useState(-1);
  const [playing, play] = useState(false);
  const stages = [
    "Partners ranked",
    "Signed offer rejected",
    "Replacement search",
  ].map((title) => run.events.findIndex((e) => e.title === title));
  const replayable = done(run) && stages.every((i) => i >= 0);
  const replay = frame >= 0;
  useEffect(() => {
    if (!playing) return;
    const t = window.setTimeout(() => {
      if (frame === 2) {
        play(false);
        seek(-1);
      } else seek(frame + 1);
    }, 2300);
    return () => window.clearTimeout(t);
  }, [frame, playing]);
  // A replay only projects the recorded assignment, rejection and replacement.
  const r = replay
    ? {
        ...run,
        events: run.events.slice(0, stages[frame] + 1),
        pair:
          rankData(run.events[stages[frame === 2 ? 2 : 0]]).ranking[0] || [],
        rejected: frame === 0 ? [] : [run.events[stages[1]].actor],
      }
    : run;
  const first = ranked(r)[0];
  const rejected = r.rejected;
  const original = first ? rankData(first).ranking[0] || [] : [];
  const incoming = r.pair.filter((n) => !original.includes(n));
  const keep = original.filter(
    (n) => r.pair.includes(n) && !rejected.includes(n),
  );
  const blocked = r.events.some((e) => e.title === "Issuer mismatch")
    ? ["Echo"]
    : r.reviews?.length && r.report?.blocked
      ? ["Brio"]
      : [];
  const removed = [...rejected, ...blocked];
  const selected = r.pair.filter((n) => !removed.includes(n));
  const current = r.team.find((a) => a.name === inspect);
  const actors = r.team.filter(
    (a) => a.role === "lead" || a.topics.includes(r.goal.topic),
  );
  return (
    <>
      {replayable && (
        <div className="playback">
          <button
            className="outline"
            onClick={() => {
              set("");
              if (!replay) seek(0);
              play(!playing);
            }}
          >
            {playing
              ? "Pause handoff"
              : replay
                ? "Resume handoff"
                : "Replay handoff"}
          </button>
          {["1 · Assigned", "2 · Rejected", "3 · Replaced"].map((step, i) => (
            <button
              key={step}
              aria-pressed={frame === i}
              onClick={() => {
                set("");
                play(false);
                seek(i);
              }}
            >
              {step}
            </button>
          ))}
          {replay && (
            <button
              onClick={() => {
                play(false);
                seek(-1);
              }}
            >
              Exit replay
            </button>
          )}
        </div>
      )}
      <div className="board handoff">
        <div className="sky taskGraph">
          <div className="skyBar">
            <small>
              {replay
                ? "Recorded handoff"
                : done(r)
                  ? "Final team"
                  : "Team in action"}
            </small>
            <small>{replay ? "Step " + (frame + 1) + " / 3" : r.status}</small>
          </div>
          <Constellation
            members={actors}
            mode="task"
            partners={selected}
            rejected={removed}
            chosen={inspect}
            select={set}
          />
          <div className="skyFoot">
            {current ? (
              <div>
                <b>{current.name}</b> · {current.owner} · {current.score}{" "}
                starting points ·{" "}
                {removed.includes(current.name)
                  ? "Rejected"
                  : selected.includes(current.name)
                    ? "Assigned"
                    : current.role === "lead"
                      ? "Coordinator"
                      : "Not assigned"}{" "}
                {team.some((a) => a.name === inspect) && (
                  <button
                    className="link"
                    onClick={() => go("profile/" + inspect)}
                  >
                    Profile ↗
                  </button>
                )}
              </div>
            ) : incoming.length ? (
              incoming.join(" + ") +
              " took over. " +
              keep.join(" + ") +
              " kept its verified work."
            ) : removed.length ? (
              removed.join(", ") +
              " disconnected. " +
              (rejected.length
                ? "Checking the other agent’s work."
                : "The identity or review check blocked the attempt.")
            ) : selected.length ? (
              "Lark → " +
              selected.join(" + ") +
              ". Bright lines show assignments."
            ) : (
              "Lark is checking permissions and trust scores."
            )}
          </div>
        </div>
        <Feed key={replay ? "replay" : "feed"} run={r} replay={replay} />
      </div>
      {rejected.length > 0 && (
        <div className="handoffStrip">
          <span className="danger">{rejected.join(", ")} · rejected</span>
          <ArrowRight size={18} />
          <span>
            {incoming.length
              ? incoming.join(", ") + " · replacement"
              : "Finding a replacement"}
          </span>
          {keep.length > 0 && (
            <span>
              {keep.join(", ")} ·{" "}
              {r.events.some(
                (e) =>
                  e.title === "Proposal verified" && keep.includes(e.actor),
              )
                ? "work retained"
                : "still assigned"}
            </span>
          )}
        </div>
      )}
      {first && (
        <div className="decision">
          <b>Why this team?</b>
          <p>
            Lark needs both skills and separate owners. The highest combined
            trust wins.
          </p>
          {ranked(r).map((e) => (
            <p key={e.seq}>
              {e.title === "Replacement search" ? "After rejection · " : ""}
              {choice(r, e)}
            </p>
          ))}
        </div>
      )}
    </>
  );
}
