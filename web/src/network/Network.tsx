import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { Agent, Run, label, summary, isIsolated } from "../model";
import { Go, skills, Face, Rows } from "../Navigation";

export function Connections({
  team,
  hist,
  filter,
  select,
}: {
  team: Agent[];
  hist: Run[];
  filter: string;
  select: (s: string) => void;
}) {
  const getCount = (name: string) =>
    hist.filter(
      (r) => !isIsolated(r) && r.edges.some((edge) => edge.includes(name)),
    ).length;
  return (
    <section className="surface connections">
      <div>
        <h3>Who has worked together?</h3>
        <p>
          Lark picks two specialists for each task. Select a name to see their
          profile below. Counts include completed tasks only, excluding
          experiments and sample scores.
        </p>
      </div>
      <div className="peoplemap">
        {["lead", "uniqueness", "completeness", "venue", "transport"].map(
          (role) => (
            <div key={role}>
              <small>
                {role === "lead"
                  ? "Coordinator"
                  : role === "uniqueness"
                    ? "Capacity & IDs"
                    : role === "completeness"
                      ? "Timing & names"
                      : role}
              </small>
              {team
                .filter((a) => a.role === role)
                .map((a) => (
                  <button
                    key={a.name}
                    aria-pressed={filter === a.name}
                    onClick={() => select(filter === a.name ? "" : a.name)}
                  >
                    <Face name={a.name} />
                    <span>
                      {a.name}
                      <small>{getCount(a.name)} tasks</small>
                    </span>
                  </button>
                ))}
            </div>
          ),
        )}
      </div>
    </section>
  );
}
export function Trust({ team }: { team: Agent[] }) {
  const [agent, S] = useState("Rook");
  const selected = team.find((a) => a.name === agent);
  return (
    <>
      <div className="title">
        <h2>How agents earn trust</h2>
        <p>
          Scores affect who gets the next assignment. Each agent starts at 50
          out of 100. Below 40, the coordinator skips them.
        </p>
      </div>
      <div className="rules">
        {[
          ["+4", "Verified work", "Once per new topic"],
          ["−12", "Identity misuse", "Only a proven sender"],
          ["−16", "False result", "Checked against facts"],
          ["0", "Reviews", "No points for popularity"],
        ].map(([n, t, d]) => (
          <div className="surface" key={n}>
            <h3>{n}</h3>
            <b>{t}</b>
            <p>{d}</p>
          </div>
        ))}
      </div>
      <div className="dashgrid">
        <div className="surface">
          <h3>Choose an agent</h3>
          {[...team]
            .sort((a, b) => b.score - a.score)
            .map((a) => (
              <button
                className="person"
                key={a.name}
                aria-pressed={agent === a.name}
                onClick={() => S(a.name)}
              >
                <Face name={a.name} />
                <b>{a.name}</b>
                <progress max={100} value={a.score} />
                <strong>{a.score}</strong>
              </button>
            ))}
        </div>
        <div className="surface">
          <h3>
            {agent} · {selected?.score} points
          </h3>
          <p>
            Sample cases establish the starting history. Experiment scores stay
            inside each test.
          </p>
          <Rows
            values={[
              ["Base score", 50],
              ...(selected?.history.map((h): [string, string] => [
                h.reason,
                (h.delta > 0 ? "+" : "") + h.delta,
              ]) || []),
            ]}
          />
        </div>
      </div>
    </>
  );
}
export function Profile({
  a,
  hist,
  go,
  open,
  locked,
}: {
  a: Agent;
  hist: Run[];
  go: Go;
  open: (id: string) => void;
  locked: boolean;
}) {
  const shared = hist.filter(
    (h) => !isIsolated(h) && h.edges.some((e) => e.includes(a.name)),
  );
  const linked = [
    ...new Set(
      shared.flatMap((h) => h.edges.filter((e) => e.includes(a.name)).flat()),
    ),
  ].filter((n) => n !== a.name);
  return (
    <>
      <button className="back" onClick={() => go("agents")}>
        ← Partner directory
      </button>
      <div className="title">
        <div className="row agentHeading">
          <Face name={a.name} />
          <h2>{a.name}</h2>
          <span className="tag">{a.score} / 100</span>
        </div>
        <p>{skills[a.role][1]}</p>
      </div>
      <div className="board">
        <div className="pad">
          <small>Owner permissions</small>
          <Rows
            values={[
              ["Owner", a.owner],
              ["Role", skills[a.role][0]],
              ["Topics", a.topics.join(", ")],
              ["Allowed tools", a.tools.join(" · ")],
              ["Verified cases", a.jobs],
            ]}
          />
          <p>Cannot make purchases, contact people or publish posts.</p>
          <details>
            <summary>Current signing identity</summary>
            <code className="keycode">{a.public}</code>
            <p>
              Keys rotate on restart. Archived reports retain their original
              public keys.
            </p>
          </details>
          <h3>Verified connections</h3>
          {linked.length ? (
            linked.map((n) => (
              <button
                className="outline"
                key={n}
                onClick={() => go("profile/" + n)}
              >
                {n} ↗
              </button>
            ))
          ) : (
            <p>No shared tasks yet. Sample scores do not create connections.</p>
          )}
        </div>
        <div className="inspect">
          <small>Reputation ledger</small>
          <h3>{a.score} points</h3>
          <Rows
            values={[
              ["Starting score", 50],
              ...a.history.map((h): [string, string] => [
                h.reason,
                (h.delta > 0 ? "+" : "") + h.delta,
              ]),
            ]}
          />
        </div>
      </div>
      <h3>Shared tasks</h3>
      {shared.map((r) => (
        <button
          key={r.id}
          className="history"
          disabled={locked}
          onClick={() => open(r.id)}
        >
          <b>{label(r)}</b>
          <span>{summary(r)}</span>
          <span>{r.id} ↗</span>
        </button>
      ))}
      {!shared.length && (
        <button className="nextStep" onClick={() => go("tasks")}>
          Start a task <ArrowRight />
        </button>
      )}
    </>
  );
}
