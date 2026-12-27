import { useEffect, useState, useEffectEvent } from "react";
import { cases } from "../model";

const readingTime = 10;

export function TourBar({
  completed,
  waiting,
  busy,
  active,
  advance,
  end,
}: {
  completed: number;
  waiting: boolean;
  busy: boolean;
  active: boolean;
  advance: () => void;
  end: () => void;
}) {
  const [paused, pause] = useState(false);
  const [seconds, setSeconds] = useState(readingTime);
  const next = useEffectEvent(advance);
  useEffect(() => {
    if (!waiting) {
      setSeconds(readingTime);
      return;
    }
    if (paused) return;
    if (seconds === 0) {
      next();
      return;
    }
    const timeout = window.setTimeout(() => setSeconds((s) => s - 1), 1000);
    return () => window.clearTimeout(timeout);
  }, [waiting, paused, seconds]);

  const step = Math.min(cases.length + 1, completed + (waiting ? 0 : 1));
  const nextLabel = cases[completed - 1]?.[1];
  return (
    <div className="guidebar">
      <b>
        Judge walkthrough · {step}/{cases.length + 1}
      </b>
      <span>
        {waiting
          ? paused
            ? "Ready when you are · " + nextLabel
            : nextLabel + " starts in " + seconds + "s"
          : paused
            ? "Auto-advance paused after this run"
            : step === 1
              ? "Watch the team replace a dishonest agent"
              : "Watch the safety check"}
      </span>
      <button onClick={() => pause(!paused)}>
        {paused ? "Resume auto-advance" : "Pause auto-advance"}
      </button>
      {waiting && <button onClick={advance}>Next now →</button>}
      <button disabled={busy} onClick={end}>
        {active ? "Skip remaining tests" : "End walkthrough"}
      </button>
    </div>
  );
}
