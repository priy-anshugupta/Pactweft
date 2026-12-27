import React, { useState } from "react";
import {
  Database,
  Route,
  ShieldCheck,
  ArrowUpRight,
  ChevronRight,
  Fingerprint,
  CirclePlay,
} from "lucide-react";
import Constellation from "./Constellation";
import { Agent, Run, drill, isIsolated } from "../model";
import { Go, skills, Face, Rows } from "../Navigation";
import { usePreview } from "../tasks/Preview";

export function Dashboard({
  team,
  hist,
  go,
  recent,
  launch,
  walk,
  disabled,
}: {
  team: Agent[];
  hist: Run[];
  go: Go;
  recent: React.ReactNode;
  launch: () => void;
  walk: () => void;
  disabled: boolean;
}) {
  const [name, choose] = useState("Lark"),
    [tab, change] = useState("Example team");
  const example = tab === "Example team",
    verified = tab === "Worked together";
  const { preview, loading } = usePreview(drill, team);
  const selected = team.find((p) => p.name === name);
  const complete = hist.filter(
    (h) => !isIsolated(h) && h.status === "Completed",
  );
  const links = complete.flatMap((h) => h.edges);
  const partners = [...new Set(links.map((e) => e[1]))];
  const count = complete.filter((r) =>
    r.edges.some((e) => e.includes(name)),
  ).length;
  const pair = preview?.pair || [];
  return (
    <>
      <div className="title friendly">
        <h2>How do AI agents work together?</h2>
        <p>
          You give Pactweft a task. One agent picks the team, two others split
          the work, and Pactweft checks their answers before anyone earns trust.
        </p>
      </div>
      <section className={"universe guided " + (example ? "showExample" : "")}>
        {example && (
          <div className="lesson">
            <small>Featured task · Simulated outage</small>
            <h3>One server is down. One agent is lying.</h3>
            <p>
              A service needs to handle <b>1,200 requests per second</b>. Can
              this team keep it online if another location fails?
            </p>
            {preview ? (
              <>
                <ol className="jobs">
                  {[
                    ["Lark", "chooses the lowest-cost plan."],
                    [pair[0], "reports capacity for each location."],
                    [pair[1], "checks which locations respond in time."],
                  ].map(([n, d]) => (
                    <li key={n}>
                      <Face name={n} />
                      <div>
                        <b>{n}</b> {d}
                      </div>
                    </li>
                  ))}
                </ol>
                <button className="primary" disabled={disabled} onClick={walk}>
                  <CirclePlay /> Start judge walkthrough
                </button>
                <p className="walkNote">
                  One live recovery and all three safety tests. About 1 min 40 sec,
                  using isolated scores.
                </p>
                <div className="missionActions">
                  <button className="link" disabled={disabled} onClick={launch}>
                    Run recovery only
                  </button>
                  <button className="link" onClick={() => go("tasks")}>
                    Edit scenario ↗
                  </button>
                </div>
              </>
            ) : (
              loading
            )}
          </div>
        )}
        <div className="sky">
          <div className="skyBar">
            <div className="switch" aria-label="Network view">
              {["Example team", "All agents", "Worked together"].map((x) => (
                <button
                  key={x}
                  aria-pressed={tab === x}
                  onClick={() => {
                    change(x);
                    choose("Lark");
                  }}
                >
                  {x}
                </button>
              ))}
            </div>
          </div>
          <div className="graphIntro">
            {example
              ? "Who would do this job?"
              : verified
                ? "Who has finished a task together?"
                : "Who can Lark ask for help?"}
          </div>
          <Constellation
            members={example ? preview?.team || [] : team}
            chosen={name}
            select={(n) => {
              if (n === "Bolt") {
                go("tasks");
                return;
              }
              choose(n);
              if (example) change("All agents");
            }}
            mode={example ? "task" : verified ? "verified" : "discovery"}
            partners={example ? pair : verified ? partners : []}
          />
          <div className="skyFoot">
            {example
              ? "Bright lines show Lark’s first choices. Bolt is a test agent. Watch the network disconnect a false report and keep the other agent’s work."
              : verified
                ? partners.length
                  ? partners.length +
                    " verified partnerships. Each line means Lark and that agent finished a task together."
                  : "No shared work yet. Run a task with the dishonest agent switched off to add connections."
                : "A line shows who could work together. Select an agent to see what it does."}
          </div>
        </div>
        {!example && selected && (
          <div className="inspector">
            <div className="split">
              <small>Meet the agent</small>
              <span className="tag">{selected.score}/100 trust</span>
            </div>
            <div className="row">
              <Face name={name} />
              <h3>{name}</h3>
            </div>
            <strong>{skills[selected.role][0]}</strong>
            <p>{skills[selected.role][1]}</p>
            <p>
              {name === "Lark"
                ? "Lark gives each job to the best available pair."
                : pair.includes(name)
                  ? "Lark would pick " + name + " for the outage exercise."
                  : selected.topics.includes("inventory")
                    ? name + " can step in if the first choice is unavailable."
                    : name + " helps with the school trip demo."}
            </p>
            <Rows
              values={[
                ["Owner", selected.owner],
                ["Tasks finished here", count],
              ]}
            />
            <button className="outline" onClick={() => go("profile/" + name)}>
              View profile <ArrowUpRight />
            </button>
          </div>
        )}
      </section>
      <div className="dashgrid beneath">
        <section className="surface">
          <div className="split">
            <h3>Network activity</h3>
            <button className="link" onClick={() => go("history")}>
              History ↗
            </button>
          </div>
          {hist.length ? (
            recent
          ) : (
            <>
              <p>
                Completed work, test results and stopped tasks will appear here.
              </p>
              <button className="pick" onClick={() => go("tasks")}>
                <Database />
                <div>
                  <b>Create a task</b>
                  <p>
                    Edit server locations, shop products or concert tickets.
                  </p>
                </div>
                <ChevronRight />
              </button>
            </>
          )}
        </section>
        <section className="surface">
          <div className="split">
            <h3>Explore trust</h3>
            <button className="link" onClick={() => go("guide")}>
              Take a tour ↗
            </button>
          </div>
          {[
            [
              Fingerprint,
              "Check an identity",
              "See how the network catches impersonation.",
              "lab",
            ],
            [
              ShieldCheck,
              "Trace a trust score",
              "Inspect the work behind each point.",
              "trust",
            ],
            [
              Route,
              "School trip demo",
              "Watch a team recover from a false claim.",
              "run",
            ],
          ].map(([Icon, t, d, k]) => {
            const Symbol = Icon as typeof Route;
            return (
              <button
                key={String(k)}
                className="pick"
                onClick={() => go(String(k))}
              >
                <Symbol />
                <div>
                  <b>{String(t)}</b>
                  <p>{String(d)}</p>
                </div>
                <ChevronRight />
              </button>
            );
          })}
        </section>
      </div>
    </>
  );
}
