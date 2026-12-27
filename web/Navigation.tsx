import React, { useState } from "react";
import {
  Database,
  Layers,
  ScanLine,
  Binary,
  Boxes,
  LayoutDashboard,
  Network,
  FlaskConical,
  Route,
  History,
  BookOpen,
  ShieldCheck,
  Menu,
  X,
  House,
  Orbit as OrbitIcon,
  Triangle,
  Hexagon,
  Waves,
  Flower2,
} from "lucide-react";

export type Go = (page: string) => void;
export const names: Record<string, string> = {
  overview: "Dashboard",
  tasks: "Task studio",
  run: "School trip demo",
  agents: "Agent directory",
  profile: "Agent profile",
  lab: "Experiments",
  trust: "Trust scores",
  history: "History",
  guide: "How it works",
  workspace: "Run details",
  fork: "Compare outcomes",
};
export const icons = {
  overview: LayoutDashboard,
  tasks: Database,
  agents: Network,
  trust: ShieldCheck,
  history: History,
  run: Route,
  lab: FlaskConical,
  guide: BookOpen,
};
export function Brand({ go }: { go: Go }) {
  return (
    <button className="brand" onClick={() => go("home")}>
      <svg
        viewBox="0 0 42 32"
        width="35"
        aria-hidden="true"
        fill="none"
        strokeWidth="4"
      >
        <path stroke="currentColor" d="M0 4 C22 4 20 28 42 28" />
        <path stroke="#df894d" d="M0 16 H42" />
        <path stroke="currentColor" d="M0 28 C22 28 20 4 42 4" />
      </svg>
      Pactweft
    </button>
  );
}
export const skills: Record<string, [string, string]> = {
  lead: [
    "Coordinator",
    "Chooses two agents, divides the work and brings their answers together.",
  ],
  uniqueness: [
    "Capacity & duplicate checks",
    "Checks server capacity for cloud tasks and repeated numbers for lists.",
  ],
  completeness: [
    "Timing & completeness",
    "Checks response times for cloud tasks and missing names for lists.",
  ],
  venue: [
    "Venue search",
    "Checks activities against capacity, timing and access requirements.",
  ],
  transport: [
    "Transport search",
    "Checks vehicle capacity, accessibility and return times.",
  ],
};
export function Sidebar({ go, view }: { go: Go; view: string }) {
  const [menu, toggle] = useState(false);
  return (
    <aside className={"side " + (menu ? "expanded" : "")}>
      <div className="sideHead">
        <Brand go={go} />
        <button
          className="mobileMenu"
          aria-expanded={menu}
          onClick={() => toggle(!menu)}
        >
          {menu ? <X /> : <Menu />} Menu
        </button>
      </div>
      <nav aria-label="Dashboard navigation">
        {Object.entries(icons).map(([key, Icon]) => (
          <React.Fragment key={key}>
            {key === "overview" && <small>Workspace</small>}
            {key === "run" && <small>Demonstrations</small>}

            <button
              aria-current={key === view ? "page" : undefined}
              className={view === key ? "on" : ""}
              onClick={() => {
                toggle(false);
                go(key);
              }}
            >
              <Icon />
              {names[key]}
            </button>
          </React.Fragment>
        ))}
        <button onClick={() => go("home")}>
          <House />
          Home
        </button>
      </nav>
      <div className="sandbox">
        <div>
          <i /> Synthetic network
        </div>
        <p>Fictional accounts and data. No external actions.</p>
      </div>
    </aside>
  );
}
export function Face({ name }: { name: string }) {
  const Icon =
    (
      {
        Lark: OrbitIcon,
        Iris: Flower2,
        Nila: Hexagon,
        Rook: Triangle,
        Wren: Waves,
        Moss: Binary,
        Vela: Boxes,
        Pax: Layers,
        Kite: ScanLine,
      } as Record<string, typeof Waves>
    )[name] || ShieldCheck;
  return (
    <span className={"face " + name}>
      <Icon size={21} />
    </span>
  );
}
export function Rows({ values }: { values: [string, React.ReactNode][] }) {
  return (
    <dl>
      {values.map(([k, v], i) => (
        <div key={i}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}
