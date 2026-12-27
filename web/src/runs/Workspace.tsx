import React from "react";
import {
  API,
  Agent,
  cases,
  Run,
  done,
  label,
  isCheck,
  cloudRun,
  Start,
} from "../model";
import { Go, Rows } from "../Navigation";
import { RecordTable, corrected, QualityStory } from "../tasks/Records";
import { Story, Plan, Assistant } from "./TripResult";
import { Timeline, Live } from "./Replay";
import { CloudOutcome } from "../tasks/Cloud";
import { TrustChange, TeamView } from "./Collaboration";

export function Workspace({
  run,
  active,
  busy,
  go,
  team,
  model,
  action,
  start,
  batch,
  waiting,
}: {
  run: Run;
  active: string;
  busy: boolean;
  go: Go;
  team: Agent[];
  model: string;
  action: (cmd: string) => void;
  start: Start;
  batch: React.ReactNode;
  waiting: boolean;
}) {
  return (
    <>
      <div className="title split">
        <div>
          <div className="eyebrow">
            {cloudRun(run)
              ? run.goal.fault
                ? "Isolated exercise · Synthetic zones"
                : "Cloud planning · Synthetic zones"
              : isCheck(run)
                ? "Sample task · Six entries"
                : run.case
                  ? "Isolated experiment"
                  : "School trip demo"}
          </div>
          <h2>{label(run)}</h2>
          {cloudRun(run) ? (
            <p className="missionGoal">
              Keep {run.goal.demand.toLocaleString("en-US")} requests per second
              online if one more location fails. Minimize cost and stay within{" "}
              {run.goal.limit} ms.
            </p>
          ) : run.case ? (
            <p className="missionGoal">
              {cases.find(([id]) => id === run.case)?.[2]}
            </p>
          ) : null}
        </div>
        <div className="row controls">
          {run.status === "Inspection" && (
            <button className="primary" onClick={() => action("continue")}>
              Continue
            </button>
          )}
          {done(run) && (
            <>
              <a
                className="export"
                download={run.id + ".json"}
                href={API + "/runs/" + run.id + "/report"}
              >
                Export report ↓
              </a>
              {run.result && !isCheck(run) && !cloudRun(run) && (
                <button className="primary" onClick={() => go("fork")}>
                  Compare a change ↗
                </button>
              )}
              <button
                className="outline"
                disabled={!!active || busy || waiting}
                onClick={() => start(run.goal, run.case)}
              >
                Run again
              </button>
            </>
          )}
        </div>
      </div>
      {batch}
      <div id="result-start" tabIndex={-1} />
      {done(run) ? (
        cloudRun(run) ? (
          <CloudOutcome run={run} go={go} />
        ) : isCheck(run) ? (
          <QualityStory
            r={run}
            disabled={!!active || busy || waiting}
            fix={() => start(corrected(run))}
          />
        ) : (
          <Story run={run} go={go} />
        )
      ) : (
        <Live r={run} />
      )}
      <TeamView key={"graph-" + run.id} run={run} team={team} go={go} />
      {done(run) && run.result && !cloudRun(run) && (
        <section className="story">
          <h3>{isCheck(run) ? "What the team found" : "Trip details"}</h3>
          {isCheck(run) ? (
            <RecordTable
              rows={run.catalog?.records || []}
              stock={run.goal.topic === "inventory"}
              result={run.result}
            />
          ) : (
            <Plan p={run} />
          )}
        </section>
      )}
      <details className="why">
        <summary>Where does AI help?</summary>
        <p>
          The optional language model drafts trip briefs and routes questions.
          Agents use explicit rules to select partners and solve tasks. A
          signature identifies who sent a claim. Independent calculations check
          whether it is true. No model awards trust or approves a result.
        </p>
      </details>
      {done(run) && !isCheck(run) && !cloudRun(run) && (
        <Assistant key={"answer-" + run.id} run={run} model={model} />
      )}
      {run.receipts.length > 0 && <TrustChange run={run} />}
      {run.audit && (
        <details open={!isCheck(run) && !cloudRun(run)} className="why">
          <summary>How did Pactweft verify the work?</summary>
          <div className="verification">
            <strong>{run.audit.checked} signatures checked</strong> ·{" "}
            {run.audit.invalid.length} invalid packets ·{" "}
            {run.audit.issuer_mismatches.length} issuer mismatches. Verified
            signatures establish who signed a claim. An independent check
            compares the work with the source data.
          </div>
        </details>
      )}
      <details className="why">
        <summary>See every candidate and ranking</summary>
        <p>
          Eligible pairs must cover both roles with independent owners. Lark
          ranks by combined score, then verified cases, then names.
        </p>
        {run.events
          .filter(
            (e) =>
              e.title === "Partners ranked" || e.title === "Replacement search",
          )
          .map((e) => {
            const data = e.evidence as {
              ranking: string[][];
              candidates: Record<string, string>;
            };
            return (
              <div key={e.seq}>
                <h3>
                  {e.title} · {e.detail}
                </h3>
                <Rows values={Object.entries(data.candidates)} />
                {data.ranking.map(([a, b], i) => (
                  <p key={a + b}>
                    {i + 1}. {a} + {b} ·{" "}
                    {run.team
                      .filter((x) => x.name === a || x.name === b)
                      .reduce((n, x) => n + x.score, 0)}{" "}
                    points
                  </p>
                ))}
              </div>
            );
          })}
      </details>
      {isCheck(run) ? (
        <details className="why">
          <summary>Replay the steps and inspect signed messages</summary>
          <Timeline key={"timeline-" + run.id} run={run} />
        </details>
      ) : (
        <Timeline key={"timeline-" + run.id} run={run} />
      )}
    </>
  );
}
