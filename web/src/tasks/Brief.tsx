import { useState } from "react";
import { Sparkles, ArrowRight } from "lucide-react";
import { api, defaults, Goal, clock, Start } from "../model";

export type DraftResult = {
  goal: Goal;
  remote: boolean;
  source: string;
  defaults: string[];
  review: string[];
};
export function TripBrief({
  start,
  active,
  busy,
  E,
  model,
}: {
  start: Start;
  active: string;
  busy: boolean;
  E: (m: string) => void;
  model: string;
}) {
  const [hold, O] = useState(false),
    [intent, Q] = useState(""),
    [pending, setPending] = useState(false),
    [draft, setDraft] = useState<DraftResult>();
  const fail = (e: Error) => E(e.message);
  const values = draft?.goal || defaults;
  const examples = [
    "28 students and 2 adults for science. ₹16,000 budget, back by 4 pm, 15 min buffer, step-free access.",
    "Robotics for 24 students under ₹17,000. Back by 15:00 with a 10 minute transfer. Stairs are fine.",
  ];

  return (
    <>
      <div className="title">
        <div className="eyebrow">Guided demonstration · School trip</div>
        <h2>School trip demo</h2>
        <p>
          Describe a fictional trip or use the form directly. Lark will recruit
          two agents to find the cheapest trip that fits your rules.
        </p>
      </div>
      <section className="demoCall">
        <div>
          <b>Can 30 people fit in 29 seats?</b>
          <p>
            Watch a signed claim fail verification and another agent take over.
          </p>
        </div>
        <button
          className="outline"
          disabled={!!active || busy}
          onClick={() => start(defaults, "bad-work")}
        >
          Run guided example <ArrowRight />
        </button>
      </section>
      <div className="board trip">
        <section className="compose">
          <small>
            <Sparkles size={16} /> {model || "Local planner"}
          </small>
          <h3>Describe your trip</h3>
          <p>
            Use fictional details only.{" "}
            {model
              ? "Your description goes to " +
                model +
                " when you create a draft."
              : "The local planner reads numbers and keywords."}
          </p>
          <textarea
            aria-label="Trip idea"
            rows={5}
            maxLength={500}
            placeholder={examples[0]}
            disabled={pending}
            value={intent}
            onChange={(e) => Q(e.target.value)}
          />
          <div className="examples">
            {examples.map((x, i) => (
              <button disabled={pending} key={i} onClick={() => Q(x)}>
                {i ? "Robotics" : "Science"} example
              </button>
            ))}
          </div>
          <button
            className="primary"
            disabled={pending || !intent.trim()}
            onClick={async () => {
              setPending(true);
              E("");
              try {
                setDraft(await api("/plan", { text: intent }));
              } catch (e) {
                fail(e as Error);
              } finally {
                setPending(false);
              }
            }}
          >
            {pending ? "Reading your brief…" : "Create draft"} <ArrowRight />
          </button>
          <div aria-live="polite">
            {draft && !pending && (
              <p className="source">
                {draft.remote ? draft.source : draft.source + " · local draft"}{" "}
                · Check the fields before running.{" "}
                {draft.defaults.length > 0 &&
                  "Defaults used for " + draft.defaults.join(", ") + ". "}
                {draft.review.length > 0 && (
                  <b>
                    Check conflicting or out-of-range values for{" "}
                    {draft.review.join(", ")}. Defaults shown.
                  </b>
                )}
              </p>
            )}
          </div>
        </section>
        <form
          className="pad"
          onSubmit={(e) => {
            e.preventDefault();
            const d = new FormData(e.currentTarget);
            const [h, m] = String(d.get("deadline")).split(":").map(Number);
            start(
              {
                topic: String(d.get("topic")),
                budget: Number(d.get("budget")) * 100,
                people: Number(d.get("people")),
                buffer: Number(d.get("buffer")),
                accessible: d.has("accessible"),
                deadline: 60 * h + m,
              },
              "",
              hold,
            );
          }}
        >
          <h3>Review the trip details</h3>
          <div className="fields" key={JSON.stringify(draft)}>
            <label>
              Travelers
              <input
                type="number"
                min="1"
                max="100"
                required
                defaultValue={values.people}
                name="people"
              />
            </label>
            <label>
              Budget (₹)
              <input
                type="number"
                min="0"
                max="100000"
                required
                defaultValue={values.budget / 100}
                name="budget"
              />
            </label>
            <label>
              Transfer buffer (min)
              <input
                type="number"
                min="0"
                max="90"
                required
                defaultValue={values.buffer}
                name="buffer"
              />
            </label>
            <label>
              Return by
              <input
                type="time"
                min="08:00"
                max="20:00"
                defaultValue={clock(values.deadline)}
                name="deadline"
                required
              />
            </label>
            <label>
              Topic
              <select name="topic" id="topic" defaultValue={values.topic}>
                <option value="science">General science</option>
                <option value="robotics">Robotics</option>
              </select>
            </label>
            <label className="check">
              <input
                type="checkbox"
                name="accessible"
                defaultChecked={values.accessible}
              />
              Step-free access
            </label>
          </div>
          <label className="check">
            <input
              type="checkbox"
              checked={hold}
              onChange={(e) => O(e.target.checked)}
            />
            Pause for inspection before final verification
          </label>
          <button className="primary" disabled={!!active || busy || pending}>
            Run school trip ↗
          </button>
        </form>
      </div>
    </>
  );
}
