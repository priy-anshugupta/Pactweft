import { useState, useEffect } from "react";
import { Run, isCheck, cloudRun } from "../model";

export function Timeline({ run }: { run: Run }) {
  const [index, I] = useState(0),
    [playing, B] = useState(false),
    [speed, S] = useState(1);
  const e = run.events[index];
  useEffect(() => {
    if (!playing) return;
    if (index >= run.events.length - 1) {
      B(false);
      return;
    }
    const id = setTimeout(() => I(index + 1), 1400 / speed);
    return () => clearTimeout(id);
  }, [playing, index, speed, run.events.length]);
  if (!e) return null;
  return (
    <section className="trace">
      <div className="split">
        <h3>Decision replay</h3>
        <div className="row">
          <select
            aria-label="Replay speed"
            value={speed}
            onChange={(e) => S(+e.target.value)}
          >
            {[0.5, 1, 2].map((x) => (
              <option key={x} value={x}>
                {x}×
              </option>
            ))}
          </select>
          <button
            onClick={() => {
              if (index === run.events.length - 1) I(0);
              B(!playing);
            }}
          >
            {playing ? "Pause" : "Play"}
          </button>
          <button disabled={!index} onClick={() => I(index - 1)}>
            Prev
          </button>
          <button
            disabled={index === run.events.length - 1}
            onClick={() => I(index + 1)}
          >
            Next
          </button>
        </div>
      </div>
      <div className="board">
        <div className="scroll">
          {run.events.map((a, i) => (
            <button
              className={i === index ? "selected" : ""}
              key={i}
              ref={(el) => {
                if (el && playing && i === index)
                  el.parentElement!.scrollTop =
                    el.offsetTop - el.parentElement!.offsetTop - 90;
              }}
              onClick={() => {
                I(i);
                B(false);
              }}
            >
              <small>
                {i + 1} / {a.actor}
              </small>
              {a.title}
            </button>
          ))}
        </div>
        <div className="inspect">
          <small>
            {new Date(e.time * 1000).toLocaleTimeString()} · {e.actor}
          </small>
          <h3>{e.title}</h3>
          <p>{e.detail}</p>
          <p className="muted">
            {
              (
                {
                  "Brief locked":
                    "The task rules are saved so every agent works toward the same goal.",
                  "Partners ranked":
                    "Lark compared skills and reputation before choosing these partners.",
                  "Assignment accepted":
                    "The agent signed its acceptance using its own identity.",
                  "Proposal verified":
                    "The signed answer matches the source records.",
                  "Note only": "Comments cannot increase a score.",
                  "Replacement search":
                    "Lark kept the valid work and searched for a new partner.",
                  "Plan checked":
                    "The independent checker reviewed all combinations, including cost and timing.",
                } as Record<string, string>
              )[e.title]
            }
          </p>
          {e.evidence != null && (
            <details key={index}>
              <summary>View technical evidence</summary>
              <pre>{JSON.stringify(e.evidence, null, 2)}</pre>
            </details>
          )}
        </div>
      </div>
    </section>
  );
}
export function Live({ r }: { r: Run }) {
  const last = r.events.at(-1);
  if (cloudRun(r))
    return (
      <section className="pulsePanel" aria-live="polite">
        <div className="split">
          <small>
            <i />
            {r.status === "Inspection" ? "Paused for review" : "Live recovery"}
          </small>
          <small>{r.events.length} events</small>
        </div>
        <h3>
          {r.status === "Inspection"
            ? "Check both reports, then continue within three minutes"
            : r.status === "Checking"
              ? "Testing every possible group of locations"
              : r.rejected.length
                ? r.pair.includes(r.rejected[0])
                  ? "False capacity report detected · " +
                    r.rejected[0] +
                    " disconnected"
                  : "Replacement assigned · verified work retained"
                : r.pair.length
                  ? "Capacity and response time checks are running"
                  : "Lark is finding two specialists"}
        </h3>
        <p>
          {r.rejected.length
            ? r.receipts[0].reason
            : "The service needs " +
              r.goal.demand +
              " requests per second, even after another outage."}
        </p>
      </section>
    );
  const paused = r.status === "Inspection";
  const stage =
    r.status === "Checking"
      ? 3
      : paused || r.events.some((e) => e.title === "Proposal verified")
        ? 2
        : r.pair.length
          ? 1
          : 0;
  if (isCheck(r)) {
    const [numbers, names] = r.pair;
    return (
      <section className="pulsePanel" aria-live="polite">
        <div className="split">
          <small>
            <i />
            {paused ? "Paused for you" : "Team at work"}
          </small>
          <small>Step {stage + 1} of 4</small>
        </div>
        <h3 style={{ marginTop: 16 }}>
          {paused
            ? "Review both answers before continuing"
            : [
                "Lark is choosing two helpers",
                numbers +
                  " checks the numbers. " +
                  names +
                  " checks the names.",
                "Both agents have sent their answers.",
                "Pactweft is checking the list again.",
              ][stage]}
        </h3>
        <p>
          {paused
            ? "Continue within three minutes to finish, or stop without awarding points."
            : [
                "Lark checks who is available, what they can do and their past work.",
                "The two agents work at the same time, each looking for a different mistake.",
                "Each agent signs its answer so you can tell who did the work.",
                "The team earns credit only if the answers match the original list.",
              ][stage]}
        </p>
      </section>
    );
  }
  return (
    <section className="pulsePanel" aria-live="polite">
      <div className="split">
        <small>
          <i /> {paused ? "Inspection paused" : "Live execution"}
        </small>
        <small>{r.events.length} events · live updates</small>
      </div>
      <div className="phase">
        {[
          "Find partners",
          "Work in parallel",
          "Verify work",
          "Check result",
        ].map((x, i) => (
          <span className={stage >= i ? "lit" : ""} key={x}>
            {x}
          </span>
        ))}
      </div>
      <h3>
        {paused
          ? "Inspect the work before continuing"
          : last
            ? last.actor + " · " + last.title
            : "Starting discovery"}
      </h3>
      <p>
        {paused
          ? "Continue within three minutes or the run will stop without final credit."
          : last?.detail || "Lark is reviewing the brief."}
      </p>
    </section>
  );
}
