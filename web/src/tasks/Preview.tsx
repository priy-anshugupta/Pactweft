import { useState, useEffect } from "react";
import { api, Agent, Preview, QualityGoal, CloudGoal } from "../model";
import { Face } from "../Navigation";

export function usePreview(
  goal: QualityGoal | CloudGoal,
  team: Agent[],
  enabled = true,
) {
  const [preview, set] = useState<Preview>(),
    [error, fail] = useState(""),
    [retry, again] = useState(0);
  useEffect(() => {
    if (!enabled || !team.length) return;
    let current = true;
    set(undefined);
    fail("");
    api("/preview", goal)
      .then((x) => {
        if (current) set(x);
      })
      .catch(() => {
        if (current) fail("Couldn’t load this example.");
      });
    return () => {
      current = false;
    };
  }, [goal, team, retry, enabled]);
  return {
    preview,
    loading: error ? (
      <div role="alert">
        {error}{" "}
        <button className="outline" onClick={() => again((n) => n + 1)}>
          Try again
        </button>
      </div>
    ) : (
      <p role="status">Finding two available agents…</p>
    ),
  };
}
export function Assignment({ pair }: { pair: string[] }) {
  return (
    <ol className="jobs">
      {[
        ["Lark", "chooses two helpers based on skills and past work."],
        [pair[0], "checks if two entries use the same number."],
        [pair[1], "looks for a missing name."],
      ].map(([n, job]) => (
        <li key={n}>
          <Face name={n} />
          <div>
            <b>{n}</b> {job}
          </div>
        </li>
      ))}
    </ol>
  );
}
