export const API = "/api/v1";
let csrf = "";
export function setToken(t: string) {
  csrf = t;
}
export async function api(path: string, data?: unknown) {
  const resp = await fetch(
    API + path,
    data === undefined
      ? {}
      : {
          method: "POST",
          headers: { "content-type": "application/json", "x-pact": csrf },
          body: JSON.stringify(data),
        },
  );
  const result = await resp.json();
  if (!resp.ok)
    throw Error(
      typeof result.detail === "string"
        ? result.detail
        : "Check the form values and try again.",
    );
  return result;
}
export const defaults = {
  people: 30,
  budget: 1600000,
  deadline: 960,
  buffer: 15,
  topic: "science",
  accessible: true,
};
export type Goal = typeof defaults;
export type Agent = {
  name: string;
  role: string;
  owner: string;
  public: string;
  score: number;
  tools: string[];
  jobs: number;
  topics: string[];
  history: { id: string; delta: number; reason: string }[];
};
export type Entry = {
  seq: number;
  time: number;
  actor: string;
  title: string;
  detail: string;
  evidence: unknown;
};
export type Result = {
  total: number | null;
  minimum: number | null;
  coach: {
    name: string;
    capacity: number;
    arrival: number;
    pickup: number;
    back: number;
    price: number;
  };
  session: { name: string; start: number; end: number };
  remaining: number;
  tickets: number;
  options: [number, number, string, string][];
};
export type Projected = { result: Result | null; pair: string[]; goal: Goal };
export type TripRun = RunDetails & Projected;
export type CheckRun = RunDetails & {
  goal: QualityGoal;
  result: QualityResult | null;
};
export type CloudRun = RunDetails & {
  goal: CloudGoal;
  result: CloudReport | null;
};
export type Run = TripRun | CheckRun | CloudRun;
type RunDetails = {
  pair: string[];
  nextPair?: string[];
  reviews?: unknown[];
  catalog?: {
    zones?: (Zone & { name: string })[];
    records?: { row: number; code: string; value: string }[];
  };
  audit?: { checked: number; invalid: string[]; issuer_mismatches: string[] };
  id: string;
  created: number;
  case: string;
  events: Entry[];
  edges: string[][];
  receipts: { name: string; before: number; after: number; reason: string }[];
  status: string;
  team: Agent[];
  report: null | {
    expected: string;
    passed: boolean;
    attempt: string;
    blocked: boolean;
    accepted?: number;
    submitted?: number;
  };
  rejected: string[];
};
export const money = (x: number) => "₹" + (x / 100).toLocaleString("en-IN");
export const clock = (m: number) =>
  String(Math.floor(m / 60)).padStart(2, "0") +
  ":" +
  String(m % 60).padStart(2, "0");
export const done = (r: Run) =>
  [
    "Completed",
    "No plan",
    "Cancelled",
    "Failed",
    "Blocked",
    "Control failed",
    "Interrupted",
  ].includes(r.status);
export const cases = [
  [
    "impersonation",
    "Impersonation",
    "Echo signs an offer using Rook’s identity.",
    "Reject the issuer and protect Rook.",
  ],
  [
    "fake-reviews",
    "Fake reviews",
    "Brio tries to boost its score with 20 accounts.",
    "Reject notes without shared work.",
  ],
  [
    "bad-work",
    "Bad work",
    "Flint claims a 29-seat coach can carry 30.",
    "Check capacity and replace Flint.",
  ],
];
export const label = (r: Run) =>
  cloudRun(r)
    ? "Cloud recovery"
    : (r.goal.topic === "inventory"
        ? "Shop product check"
        : r.goal.topic === "signups"
          ? "Event ticket check"
          : cases.find((c) => c[0] === r.case)?.[1]) ||
      (r.goal.topic === "robotics" ? "Robotics day" : "Science day");
export type RecordRow = { row: number; code: string; value: string };
export type Preview = {
  records: RecordRow[];
  pair: string[];
  zones?: (Zone & { name: string })[];
  team?: Pick<Agent, "name" | "score" | "role">[];
};
export const shop: QualityGoal = {
  topic: "inventory",
  offline: "",
  duplicates: true,
  gaps: true,
};
export type QualityGoal = {
  entries?: { code: string; value: string }[];
  topic: "inventory" | "signups";
  offline: string;
  gaps: boolean;
  duplicates: boolean;
};
export type QualityResult = {
  rows: number;
  duplicates: number[];
  gaps: number[];
  clean: number;
};
export function isCheck(r: Run): r is CheckRun {
  return ["inventory", "signups"].includes(r.goal.topic);
}
export const summary = (r: Run) =>
  cloudRun(r)
    ? r.goal.demand + " requests/s" + (r.goal.fault ? " · isolated" : "")
    : isCheck(r)
      ? r.result
        ? r.result.clean + " of 6 passed"
        : "6 entries"
      : r.goal.people + " travelers";
export type Zone = {
  capacity: number;
  latency: number;
  cost: number;
  online: boolean;
};
export type CloudGoal = {
  topic: "cloud";
  fault: boolean;
  limit: number;
  demand: number;
  zones?: Zone[];
};
export type CloudReport = {
  selected: string[];
  checked: number;
  feasible: number;
  cost: number | null;
  remainingCapacity: number | null;
  losses: Record<string, number>;
};
export const drill: CloudGoal = {
  topic: "cloud",
  demand: 1200,
  limit: 80,
  fault: true,
};
export const cloudRun = (r: Run): r is CloudRun => r.goal.topic === "cloud";
export const isIsolated = (r: Run) =>
  Boolean(r.case || (cloudRun(r) && r.goal.fault));
export const isTrip = (r: Run): r is TripRun => !cloudRun(r) && !isCheck(r);
export type TaskGoal = Goal | QualityGoal | CloudGoal;
export type Start = (
  goal: TaskGoal,
  scenario?: string,
  pause?: boolean,
  group?: "walkthrough" | "suite",
) => void;
