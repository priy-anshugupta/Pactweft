import "@fontsource-variable/manrope";
import "@fontsource/instrument-serif";
import "@fontsource/instrument-serif/400-italic.css";
import "./styles/style.css";
import "./styles/design.css";
import "./styles/network.css";
import "./styles/missions.css";
import { createRoot } from "react-dom/client";
import React, { useState, useEffect } from "react";
import { BookOpen, ShieldCheck, ArrowUpRight, ArrowRight } from "lucide-react";
import {
  API,
  setToken,
  api,
  defaults,
  Agent,
  Run,
  money,
  done,
  cases,
  label,
  isCheck,
  summary,
  drill,
  cloudRun,
  isIsolated,
  isTrip,
  TaskGoal,
} from "./model";
import { names, icons, Brand, skills, Sidebar, Face, Rows } from "./Navigation";
import { Home, Guide } from "./home/Landing";
import { Dashboard } from "./network/Dashboard";
import { TaskStudio } from "./tasks/Records";
import { Connections, Trust, Profile } from "./network/Network";
import { Fork } from "./runs/TripResult";
import { Suite, saveSuite, readSuite } from "./runs/Controls";
import { TripBrief } from "./tasks/Brief";
import { Workspace } from "./runs/Workspace";
import { TourBar } from "./runs/TourBar";

function App() {
  const [model, setModel] = useState(""),
    [profile, selectProfile] = useState(""),
    [suite, setSuite] = useState<Run[]>([]);
  const queue = React.useRef<string[]>([]);
  const [tour, setTour] = useState(false),
    [waiting, wait] = useState(false);
  const grouped = React.useRef<"walkthrough" | "suite" | undefined>(undefined);
  function walk() {
    setTour(true);
    setSuite([]);
    queue.current = cases.map((c) => c[0]);
    start(drill, "", false, "walkthrough");
  }
  function endGroup() {
    wait(false);
    setTour(false);
    queue.current = [];
    grouped.current = undefined;
  }
  function nextRun() {
    wait(false);
    const next = queue.current.shift();
    if (next && grouped.current) start(defaults, next, false, grouped.current);
  }

  const [view, D] = useState("home"),
    [run, R] = useState<Run>(),
    [hist, H] = useState<Run[]>([]),
    [team, T] = useState<Agent[]>([]),
    [error, E] = useState(""),
    [active, A] = useState(""),
    [busy, B] = useState(false),
    [filter, F] = useState("");
  const refresh = async () => {
    const [h, t] = await Promise.all([api("/runs"), api("/agents")]);
    H(h);
    T(t);
    return h as Run[];
  };
  function go(p: string, id = run?.id) {
    const dest = p + (id && ["workspace", "fork"].includes(p) ? "/" + id : "");
    if (location.hash !== "#" + dest)
      window.history.pushState(null, "", "#" + dest);
    if (p === "agents") F("");
    if (p.startsWith("profile/")) {
      selectProfile(p.split("/")[1]);
      D("profile");
    } else D(p);
    E("");
    refresh().catch(fail);
    window.scrollTo(0, 0);
  }
  async function restore(firstLoad = false) {
    const [page, id] = location.hash.slice(1).split("/");
    const h = await refresh();
    const live = h.find((x) => !done(x));
    if (firstLoad && !live) {
      const saved = await readSuite(h);
      if (saved.length && !grouped.current) setSuite(saved);
    }
    if (live && !active) {
      await open(live.id);
      return;
    }
    if (
      id &&
      ["workspace", "fork"].includes(page) &&
      (!active || active === id) &&
      h.some((x) => x.id === id)
    ) {
      const stored = await api("/runs/" + id);
      R(stored);
      D(
        page === "fork" &&
          (!stored.result || isCheck(stored) || cloudRun(stored))
          ? "workspace"
          : page,
      );
    } else if (page === "profile" && id) {
      selectProfile(id);
      D("profile");
    } else D(Object.hasOwn(icons, page) ? page : "home");
    if (page !== "how") window.scrollTo(0, 0);
  }
  useEffect(() => {
    const back = () => restore().catch(fail);
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, [active]);
  const fail = (e: Error) => E(e.message);
  async function open(id: string, focusReport = false) {
    try {
      const r = await api("/runs/" + id);
      R(r);
      go("workspace", r.id);
      if (!done(r)) A(id);
      else if (focusReport)
        requestAnimationFrame(() => {
          const target = document.getElementById("result-start");
          target?.focus({ preventScroll: true });
          target?.scrollIntoView({ block: "start" });
        });
    } catch (e) {
      fail(e as Error);
    }
  }
  useEffect(() => {
    api("/session")
      .then((x) => {
        setToken(x.csrf);
        setModel(x.model || "");
        return restore(true);
      })
      .catch(fail);
  }, []);
  useEffect(() => {
    if (!active) return;
    const stream = new EventSource(API + "/runs/" + active + "/events");
    stream.onmessage = (e) => {
      const r = JSON.parse(e.data);
      R(r);
      E("");
      if (done(r)) {
        stream.close();
        A("");
        if (grouped.current) {
          setSuite((old) => [...old, r]);
          if (r.status !== "Cancelled" && queue.current.length) {
            if (grouped.current === "walkthrough") wait(true);
            else nextRun();
            return;
          }
          endGroup();
        }
        refresh().catch(fail);
      }
    };
    stream.onerror = () => E("Updates interrupted. Reconnecting…");
    return () => stream.close();
  }, [active]);
  async function start(
    goal: TaskGoal,
    scenario = "",
    pause = false,
    group?: "walkthrough" | "suite",
  ) {
    grouped.current = group;
    if (!group) {
      endGroup();
    }
    B(true);
    try {
      const r = await api(scenario ? "/experiments/" + scenario : "/runs", {
        goal,
        hold: pause,
        guided: true,
        walkthrough: group === "walkthrough",
        request: crypto.randomUUID(),
      });
      R(r);
      go("workspace", r.id);
      A(r.id);
    } catch (e) {
      endGroup();
      fail(e as Error);
    } finally {
      B(false);
    }
  }
  async function action(cmd: string) {
    if (cmd === "stop") {
      endGroup();
    }
    try {
      const r = await api("/runs/" + active + "/" + cmd, {});
      R(r);
      if (done(r)) {
        A("");
        refresh().catch(fail);
      }
    } catch (e) {
      fail(e as Error);
    }
  }
  useEffect(() => {
    if (cases.every(([id]) => suite.some((r) => r.case === id)))
      saveSuite(suite);
  }, [suite]);
  const batch = (
    <Suite
      items={suite}
      locked={!!active || busy || waiting}
      open={(id) => open(id, true)}
    />
  );
  const historyList = (arr: Run[]) => (
    <div>
      {arr.map((h) => (
        <button
          className="history"
          key={h.id}
          disabled={!!active && active !== h.id}
          onClick={() => open(h.id)}
        >
          <span>
            {label(h)} · {summary(h)}
          </span>
          <span>{new Date(h.created * 1000).toLocaleString()}</span>
          <b>
            {h.case && h.status === "Completed" ? "Test passed" : h.status}{" "}
            {isTrip(h) && h.result?.total ? money(h.result.total) : ""} ↗
          </b>
        </button>
      ))}
    </div>
  );
  return (
    <>
      <a className="skip" href="#content">
        Skip to content
      </a>
      {view === "home" ? (
        <header className="landingHeader">
          <Brand go={go} />
          <nav>
            <a href="#how">How it works</a>
            <button onClick={() => go("agents")}>Meet the agents</button>
            <button onClick={() => go("run")}>School trip demo</button>
          </nav>
          <button className="primary" onClick={() => go("overview")}>
            Dashboard <ArrowUpRight />
          </button>
        </header>
      ) : (
        <Sidebar view={view === "profile" ? "agents" : view} go={go} />
      )}
      <div className={view === "home" ? "outside" : "inside"}>
        {view !== "home" && (
          <div className="crumb">
            <div>
              <button onClick={() => go("overview")}>Workspace</button> /{" "}
              <b>{names[view]}</b>
            </div>
            <button onClick={() => go("guide")}>
              <BookOpen size={17} />
              Quick tour
            </button>
          </div>
        )}
        {active && (
          <div className="sticky">
            <button onClick={() => go("workspace")}>Run in progress ↗</button>
            <button className="stop" onClick={() => action("stop")}>
              ■ Stop run{grouped.current ? " & suite" : ""}
            </button>
          </div>
        )}
        {tour && (
          <TourBar
            completed={suite.length}
            waiting={waiting}
            busy={busy}
            active={!!active}
            advance={nextRun}
            end={endGroup}
          />
        )}
        <main id="content">
          {error && (
            <div role="alert" className="callout">
              {error}
            </div>
          )}
          {view === "home" && (
            <Home go={go} walk={walk} disabled={busy || !!active || waiting} />
          )}
          {view === "guide" && <Guide go={go} />}
          {view === "trust" && <Trust team={team} />}
          {view === "overview" && (
            <Dashboard
              team={team}
              hist={hist}
              go={go}
              recent={historyList(hist.slice(0, 4))}
              launch={() => start(drill)}
              walk={walk}
              disabled={!!active || busy || waiting}
            />
          )}
          {view === "tasks" && (
            <TaskStudio
              go={go}
              team={team}
              disabled={!!active || busy || waiting}
              launch={(g, h) => start(g, "", h)}
            />
          )}
          {view === "run" && (
            <TripBrief
              start={start}
              active={active}
              busy={busy || waiting}
              E={E}
              model={model}
            />
          )}
          {view === "lab" && (
            <>
              <div className="title">
                <div className="eyebrow">Experiment library</div>
                <h2>Can the network catch a lie?</h2>
                <p>
                  Choose a test. Each uses the same 30-person trip and its own
                  copy of the scores, so your main network stays unchanged.
                </p>
              </div>
              <div className="row controls runAll">
                <button
                  className="primary"
                  disabled={!!active || busy || waiting}
                  onClick={() => {
                    setSuite([]);
                    queue.current = cases.slice(1).map((c) => c[0]);
                    start(defaults, cases[0][0], false, "suite");
                  }}
                >
                  <ShieldCheck /> Run all attacks
                </button>
                <span>3 isolated tests · keep this tab open</span>
              </div>
              {batch}
              <div className="labs">
                {cases.map(([id, name, desc, expect], i) => (
                  <article className="ticket" key={id}>
                    <div className="split">
                      <small>Test 0{i + 1}</small>
                      <ShieldCheck />
                    </div>
                    <h3>{name}</h3>
                    <p>{desc}</p>
                    <p className="muted">
                      <b>Expected response</b>
                      <br />
                      {expect}
                    </p>
                    <button
                      className="primary"
                      disabled={!!active || busy || waiting}
                      onClick={() => start(defaults, id)}
                    >
                      Run {name.toLowerCase()} ↗
                    </button>
                  </article>
                ))}
              </div>
              <h3>Recent experiments</h3>
              {!hist.some((h) => h.case) && (
                <p>Run a test to see its results here.</p>
              )}
              {historyList(hist.filter((h) => h.case).slice(0, 5))}
            </>
          )}
          {view === "profile" &&
            (team.some((a) => a.name === profile) ? (
              <Profile
                a={team.find((a) => a.name === profile)!}
                hist={hist}
                go={go}
                locked={!!active}
                open={open}
              />
            ) : (
              <button onClick={() => go("agents")}>Back to directory</button>
            ))}
          {view === "agents" && (
            <>
              <div className="title">
                <div className="eyebrow">Verified identities</div>
                <h2>Partner directory</h2>
                <p>
                  Lark coordinates the network. Specialists compete for two
                  roles on each task. Open an agent to see its permissions,
                  signed identity and previous work.
                </p>
              </div>
              <Connections team={team} hist={hist} filter={filter} select={F} />
              <input
                className="filter"
                type="search"
                aria-label="Search agents"
                placeholder="Filter by agent, skill or owner"
                value={filter}
                onChange={(e) => F(e.target.value)}
              />
              {filter && <button onClick={() => F("")}>Clear filter</button>}
              {team.length > 0 &&
                !team.some((a) =>
                  [a.name, a.role, a.owner, ...a.topics]
                    .join(" ")
                    .toLowerCase()
                    .includes(filter.toLowerCase()),
                ) && <p>No agents match. Try a name or skill.</p>}
              <div className="labs">
                {team
                  .filter((a) =>
                    [a.name, a.role, a.owner, ...a.topics]
                      .join(" ")
                      .toLowerCase()
                      .includes(filter.toLowerCase()),
                  )
                  .map((a) => (
                    <article className="ticket" key={a.name}>
                      <div className="split agentCardHeader">
                        <div className="row agentHeading">
                          <Face name={a.name} />
                          <small>
                            {a.role === "lead" ? "Coordinator" : a.role}
                          </small>
                        </div>
                        <span className="tag">{a.score} / 100</span>
                      </div>
                      <h3>{a.name}</h3>
                      <p>{skills[a.role][1]}</p>
                      <Rows
                        values={[
                          ["Owner", a.owner],
                          ["Skills", a.topics.join(", ")],
                          [
                            "Can do",
                            a.role === "lead"
                              ? "Choose team & plan"
                              : "Read records & propose",
                          ],
                          ["Public key", a.public.slice(0, 12) + "…"],
                          ["Verified cases", a.jobs],
                        ]}
                      />
                      <button
                        className="nextStep"
                        onClick={() => go("profile/" + a.name)}
                      >
                        View {a.name}’s profile <ArrowRight />
                      </button>
                      <details>
                        <summary>Reputation receipts</summary>
                        <p>Initial score · 50</p>
                        {a.history.map((h, i) => (
                          <p key={i}>
                            {h.id} · {h.reason} (+{h.delta})
                          </p>
                        ))}
                      </details>
                      <details>
                        <summary>Past collaborations</summary>
                        {!hist.some(
                          (r) =>
                            !isIsolated(r) &&
                            r.edges.some((e) => e.includes(a.name)),
                        ) && <p>No verified tasks together yet.</p>}
                        {historyList(
                          hist.filter(
                            (r) =>
                              !isIsolated(r) &&
                              r.edges.some((e) => e.includes(a.name)),
                          ),
                        )}
                      </details>
                    </article>
                  ))}
              </div>
            </>
          )}
          {view === "history" && (
            <>
              <div className="title">
                <div className="eyebrow">Recorded decisions</div>
                <h2>Run history</h2>
                <p>
                  Open a past task to revisit the decision, compare alternatives
                  or export the evidence.
                </p>
              </div>
              {!hist.length && (
                <p>No runs yet. Start a task to see who gets selected.</p>
              )}
              {historyList(hist)}
              <details className="reset">
                <summary>Sandbox settings</summary>
                {["seed", "blank"].map((m) => (
                  <button
                    key={m}
                    disabled={!!active || busy || waiting}
                    onClick={() => {
                      if (confirm("Clear your run history and reset scores?"))
                        api("/reset/" + m, {})
                          .then(() => {
                            R(undefined);
                            saveSuite([]);
                            setSuite([]);
                            return refresh();
                          })
                          .catch(fail);
                    }}
                  >
                    Reset with{" "}
                    {m === "seed" ? "sample scores" : "empty history"}
                  </button>
                ))}
              </details>
            </>
          )}
          {run && view === "workspace" && (
            <Workspace
              run={run}
              active={active}
              busy={busy}
              go={go}
              team={team}
              model={model}
              action={action}
              start={start}
              batch={
                grouped.current || suite.some((r) => r.id === run.id)
                  ? batch
                  : null
              }
              waiting={waiting}
            />
          )}
          {view === "fork" && run && isTrip(run) && (
            <>
              <button className="back" onClick={() => go("workspace")}>
                ← Back to run
              </button>
              <Fork run={run} launch={(g) => start(g)} />
            </>
          )}
        </main>
        <footer>
          <span>Pactweft · AI agent network</span>
          <span>Synthetic data · Sandbox only</span>
        </footer>
      </div>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
