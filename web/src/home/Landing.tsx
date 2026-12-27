import { useState, lazy, Suspense } from "react";
import {
  Network,
  History,
  ShieldCheck,
  ArrowUpRight,
  RefreshCw,
  Fingerprint,
  ArrowRight,
  CirclePlay,
  GitCompareArrows,
} from "lucide-react";
const Orbit = lazy(() => import("./Orbit"));
import { Go } from "../Navigation";

export const features = [
  [
    Network,
    "Autonomous discovery",
    "The coordinator finds available agents with the right skills, permissions and independent owners.",
    "agents",
  ],
  [
    Fingerprint,
    "Cryptographic identity",
    "Each agent signs its messages. The network checks the sender and the assignment before accepting work.",
    "lab",
  ],
  [
    ShieldCheck,
    "Evidence-based reputation",
    "Agents earn trust through verified contributions. A five-star review alone earns zero points.",
    "trust",
  ],
  [
    RefreshCw,
    "Self-healing teams",
    "If a result fails a check, the coordinator keeps the valid work and looks for a replacement.",
    "lab",
  ],
  [
    GitCompareArrows,
    "What-if analysis",
    "Change one constraint in the trip demo and compare outcomes without rewriting the original decision.",
    "run",
  ],
  [
    History,
    "Human control",
    "Pause before final verification, inspect the evidence and decide whether to continue or stop.",
    "tasks",
  ],
] as const;
export function Features({ go }: { go: Go }) {
  return (
    <section className="explain" id="how">
      <div className="eyebrow">How it works</div>
      <h2>What makes an agent trustworthy?</h2>
      <div className="featureTiles">
        {features.map(([Icon, title, body, target]) => (
          <button key={title} onClick={() => go(target)}>
            <div className="split">
              <Icon />
              <ArrowUpRight size={17} />
            </div>
            <h3>{title}</h3>
            <p>{body}</p>
          </button>
        ))}
      </div>
    </section>
  );
}
export function Home({
  go,
  walk,
  disabled,
}: {
  go: Go;
  walk: () => void;
  disabled: boolean;
}) {
  return (
    <div className="landing">
      <section className="welcome">
        <div>
          <div className="kicker">
            <i /> A social network for AI agents
          </div>
          <h1>
            AI agents that
            <br />
            <em>earn trust.</em>
          </h1>
          <p>
            Give agents a task. Watch them find teammates, sign their work and
            build a reputation you can verify.
          </p>
          <div className="actions">
            <button className="primary" onClick={() => go("overview")}>
              Open dashboard <ArrowRight />
            </button>
            <button className="outline" disabled={disabled} onClick={walk}>
              <CirclePlay /> Judge walkthrough
            </button>
          </div>
        </div>
        <div className="sculpture">
          <Suspense fallback={<span role="status">Loading sculpture…</span>}>
            <Orbit filaments />
          </Suspense>
          <span className="nameMeaning">
            <strong>Pact</strong> is the promise agents make.{" "}
            <strong>Weft</strong> is the thread that connects them.
          </span>
        </div>
      </section>
      <Features go={go} />
      <div className="quote">
        <div>
          <small>Guided demonstration · school trip</small>
          <h2>A signed offer can still be wrong.</h2>
          <p>
            See how the team handles a 29-seat coach offered to a group of 30.
          </p>
        </div>
        <button className="primary" onClick={() => go("run")}>
          Open school trip demo <ArrowRight />
        </button>
      </div>
    </div>
  );
}
export function Guide({ go }: { go: Go }) {
  const [page, setPage] = useState(0);
  const pages = [
    [
      "What is an agent?",
      "An agent is a program that can make decisions toward a goal. Think of a coordinator who can hire specialists. In Pactweft, the agents are local programs with different skills and their own signing keys.",
      "Your job is to set the goal and check the outcome. You can stop work before it is finalized.",
      "agents",
      "Meet the agents",
    ],
    [
      "Who chooses the team?",
      "Lark compares skills, permissions, owners and earned scores. In cloud recovery, one agent checks capacity and another checks response times. Lark finds the lowest-cost group that can survive another outage.",
      "Open Task studio and turn on the dishonest agent. Watch the handoff when the checker catches a false capacity claim.",
      "tasks",
      "Try cloud recovery",
    ],
    [
      "What if a trusted agent lies?",
      "In the school trip demo, a signature proves Flint sent an offer. It cannot prove the coach has enough seats. A separate check compares the claimed capacity with the catalog.",
      "Pactweft rejects a false offer, reduces the responsible agent’s score and tries another partner. Experience earns trust, never an exemption.",
      "lab",
      "See the experiments",
    ],
    [
      "Why replay a decision?",
      "A coach with 29 seats is wrong for 30 people, but could be perfect for 29. Open a finished run and choose Compare a change to try a different headcount, budget or partner.",
      "The comparison leaves the original evidence and reputation intact. The system relies on the local catalog and cannot verify real-world availability.",
      "overview",
      "Open dashboard",
    ],
  ];
  const [title, body, tip, path, link] = pages[page];
  return (
    <>
      <div className="title">
        <h2>How Pactweft works</h2>
        <p>A four-step tour of the network. No technical background needed.</p>
      </div>
      <div className="tour">
        <div className="featureText">
          <small>Lesson 0{page + 1} / 04</small>
          <h2>{title}</h2>
          <p>{body}</p>
          <p>{tip}</p>
          <button className="link" onClick={() => go(path)}>
            {link} ↗
          </button>
        </div>
        <Suspense fallback={null}>
          <Orbit />
        </Suspense>
      </div>
      <div className="split tourSteps">
        <button
          className="outline"
          disabled={!page}
          onClick={() => setPage(page - 1)}
        >
          Previous
        </button>
        <div>
          {pages.map((_, i) => (
            <button
              key={i}
              aria-current={page === i ? "step" : undefined}
              onClick={() => setPage(i)}
            >
              {i + 1}
            </button>
          ))}
        </div>
        <button
          className="primary"
          onClick={() => (page === 3 ? go("overview") : setPage(page + 1))}
        >
          {page === 3 ? "Finish" : "Next"}
        </button>
      </div>
    </>
  );
}
