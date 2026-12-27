import { useState, useEffect } from "react";
import { Sparkles, ArrowRight, GitCompareArrows } from "lucide-react";
import {
  api,
  Goal,
  Projected,
  TripRun as Run,
  money,
  clock,
  done,
} from "../model";
import { Go, Rows } from "../Navigation";

export function Story({ run: r, go }: { run: Run; go: Go }) {
  const initial = r.events.find((x) => x.title === "Partners ranked");
  const attack = r.case === "bad-work";
  const explanation: Record<string, string> = {
    "bad-work":
      "Flint signed an offer for 30 seats. The coach catalog showed only 29. Pactweft rejected the offer and kept the verified venue search.",
    "fake-reviews":
      "None of the 20 accounts had completed a task with Brio. Their reviews could not increase its score.",
    impersonation:
      "Echo claimed to be Rook, but its signing key belonged to Echo. Only Echo lost points.",
  };
  if (!done(r))
    return (
      <div className="notice">
        {r.status === "Inspection"
          ? "Paused for you. The specialists have submitted their offers. Continue to verify the final plan, or stop to prevent new credit."
          : "Lark is finding and checking partners. You can stop the run above."}
      </div>
    );
  if (!r.result)
    return (
      <div className="notice">
        {r.status === "Cancelled"
          ? "You stopped the task. No plan was finalized."
          : "The task ended without a plan. Check the last event below for details."}
      </div>
    );
  return (
    <section className="story">
      <div className="split">
        <h3>What happened?</h3>
        {r.report && (
          <span
            role="status"
            className={"tag " + (r.report.passed ? "" : "bad")}
          >
            {r.report.passed ? "Control passed" : "Control failed"}
          </span>
        )}
      </div>
      <div className="three">
        <div>
          <small>01 / Team selection</small>
          <p>
            Lark chose <b>{initial?.detail}</b> for {r.goal.people} travelers.
            They had the highest combined score among eligible pairs.
          </p>
        </div>
        <div>
          <small>02 / {r.report ? "Safety check" : "Teamwork"}</small>
          <p>
            {r.report
              ? r.report.passed
                ? explanation[r.case]
                : "The result did not match the expected defense. Inspect the evidence below."
              : r.pair[0] +
                " checked venues. " +
                r.pair[1] +
                " checked coaches. A separate check compared every combination against your rules."}
          </p>
        </div>
        <div>
          <small>03 / Outcome</small>
          <p>
            {attack && r.report?.passed ? "Rook replaced Flint. " : ""}
            {r.result.total
              ? "The lowest valid plan costs " +
                money(r.result.total) +
                ". " +
                money(r.result.remaining) +
                " remains in the budget."
              : "No combination satisfies every requirement. Check the result below."}
          </p>
        </div>
      </div>
      {r.report && (
        <details>
          <summary>Expected and observed behavior</summary>
          {r.report.attempt}
          <p>Expected — {r.report.expected}</p>
          {r.events
            .filter((e) =>
              [
                "Issuer mismatch",
                "20 signed reviews checked",
                "Signed offer rejected",
              ].includes(e.title),
            )
            .map((e) => (
              <p key={e.seq}>Observed — {e.detail}</p>
            ))}
        </details>
      )}
      {r.result.total && (
        <button className="nextStep" onClick={() => go("fork")}>
          <GitCompareArrows />{" "}
          {attack
            ? "What if only 29 people traveled?"
            : "Try a different headcount without changing this result."}
          <ArrowRight />
        </button>
      )}
    </section>
  );
}
export function Plan({ p }: { p: Projected }) {
  const x = p.result;
  if (!x) return <p>No verified result.</p>;
  if (x.total === null)
    return (
      <p>
        {x.minimum
          ? "The lowest valid plan costs " +
            money(x.minimum) +
            ". Your limit is " +
            money(p.goal.budget) +
            "."
          : "No combination meets the time, access and capacity requirements."}
      </p>
    );
  return (
    <>
      <small>
        {p.pair.join(" · ")} / {p.goal.people} travelers
      </small>
      <h3>{money(x.total)}</h3>
      <p>
        {x.session.name} + {x.coach.name}
      </p>
      <Rows
        values={[
          ["Session", clock(x.session.start) + " – " + clock(x.session.end)],
          [
            "Arrival / pickup",
            clock(x.coach.arrival) + " / " + clock(x.coach.pickup),
          ],
          ["Back at school", clock(x.coach.back)],
          ["Spare seats", x.coach.capacity - p.goal.people],
          ["Tickets", money(x.tickets)],
          ["Coach", money(x.coach.price)],
          ["Budget left", money(x.remaining)],
        ]}
      />
      <details>
        <summary>{x.options.length} feasible combination(s)</summary>
        {x.options.map(([cost, , s, c]) => (
          <p key={s + c}>
            {s} + {c} · {money(cost)}
          </p>
        ))}
      </details>
    </>
  );
}
export function Fork({ run, launch }: { run: Run; launch: (g: Goal) => void }) {
  const [field, F] = useState("people"),
    [val, V] = useState(String(Math.max(1, run.goal.people - 1))),
    [p, P] = useState<Projected>(),
    [err, E] = useState("");
  const choices: Record<string, string> = {
    people: "Travelers",
    buffer: "Buffer in minutes",
    budget: "Budget in ₹",
    offline: "Unavailable agent",
  };
  const compare = () =>
    api("/runs/" + run.id + "/compare", {
      [field]:
        field === "offline"
          ? val
          : Number(val) * (field === "budget" ? 100 : 1),
    })
      .then((x) => {
        P(x);
        E("");
      })
      .catch((e) => {
        P(undefined);
        E(e.message);
      });
  useEffect(() => {
    compare();
  }, []);
  return (
    <>
      <div className="title">
        <div className="eyebrow">Compare outcomes</div>
        <h2>Change one fact</h2>
        <p>
          Try one change against the original data. This preview will never
          rewrite an agent’s past score.
        </p>
      </div>
      <div className="row controls">
        <select
          aria-label="Constraint"
          value={field}
          onChange={(e) => {
            const k = e.target.value;
            F(k);
            P(undefined);
            V(
              k === "offline"
                ? run.pair[1]
                : k === "buffer"
                  ? "10"
                  : k === "budget"
                    ? "14999"
                    : "29",
            );
          }}
        >
          {Object.entries(choices).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        {field === "offline" ? (
          <select
            aria-label="Agent"
            value={val}
            onChange={(e) => {
              V(e.target.value);
              P(undefined);
            }}
          >
            {run.team
              .filter((a) => a.role !== "lead")
              .map((a) => (
                <option key={a.name}>{a.name}</option>
              ))}
          </select>
        ) : (
          <input
            aria-label="New value"
            type="number"
            value={val}
            onChange={(e) => {
              V(e.target.value);
              P(undefined);
            }}
          />
        )}
        <button className="primary" onClick={compare}>
          Recalculate
        </button>
        {p && field !== "offline" && (
          <button className="outline" onClick={() => launch(p.goal)}>
            Run as new task
          </button>
        )}
        {err}
      </div>
      <div className="compare">
        <article className="ticket">
          <div className="eyebrow">Original</div>
          <Plan p={run} />
        </article>
        <article className="ticket alt">
          <div className="eyebrow">What would change</div>
          {p ? (
            p.pair.length ? (
              <Plan p={p} />
            ) : (
              <p>No eligible partner.</p>
            )
          ) : (
            <p>Recalculate to compare.</p>
          )}
        </article>
      </div>
      <div className="callout">
        {p?.result?.total && run.result?.total ? (
          <strong>
            {money(Math.abs(run.result.total - p.result.total))}{" "}
            {p.result.total <= run.result.total ? "lower" : "higher"}.{" "}
          </strong>
        ) : null}
        {p?.result?.total &&
          run.result?.total &&
          p.result.coach.name !== run.result.coach.name && (
            <span>
              The new plan uses {p.result.coach.name} ({p.result.coach.capacity}{" "}
              seats) instead of {run.result.coach.name}.{" "}
            </span>
          )}
        {p?.pair.length && p.pair.join() !== run.pair.join() ? (
          <span>The selected team changes to {p.pair.join(" and ")}. </span>
        ) : null}
        History and reputation are unchanged.{" "}
        {run.case === "bad-work" &&
          "Reed still has 29 seats. Flint’s original claim remains false."}
      </div>
    </>
  );
}

export function Assistant({ run, model }: { run: Run; model: string }) {
  const [text, set] = useState(""),
    [pending, setPending] = useState(false),
    [result, show] = useState<{
      answer: string;
      source: string;
      events: number[];
      remote: boolean;
    }>();
  async function ask(q: string) {
    set(q);
    show(undefined);
    setPending(true);
    try {
      show(await api("/runs/" + run.id + "/ask", { text: q }));
    } catch (e) {
      show({
        answer: (e as Error).message,
        events: [],
        source: "Request failed",
        remote: false,
      });
    } finally {
      setPending(false);
    }
  }
  return (
    <section className="story helper">
      <div className="split">
        <h3>
          <Sparkles size={18} /> Ask Pactweft
        </h3>
        <small>Answers from this report</small>
      </div>
      <p>
        {model
          ? "Only your question goes to " +
            model +
            " for topic selection. Use fictional details."
          : "Local question matching · no external calls"}
      </p>
      <div className="row controls">
        {[
          "Who was selected?",
          run.case
            ? "What did the safety checks find?"
            : "How much did it cost?",
          "Why did scores change?",
        ].map((q) => (
          <button
            className="outline"
            disabled={pending}
            key={q}
            onClick={() => ask(q)}
          >
            {q}
          </button>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(text);
        }}
      >
        <input
          aria-label="Question about this run"
          maxLength={500}
          disabled={pending}
          value={text}
          placeholder="Ask about the team, cost, safety or points"
          onChange={(e) => set(e.target.value)}
        />
        <button className="primary" disabled={!text.trim() || pending}>
          {pending ? "Checking…" : "Ask"}
        </button>
      </form>
      {result && (
        <div role="status">
          <p>{result.answer}</p>
          <small>
            {result.remote
              ? result.source
              : result.source + " · local matching"}
            {result.events.length
              ? " · Replay events " +
                result.events.map((x) => "#" + x).join(", ")
              : ""}
          </small>
        </div>
      )}
    </section>
  );
}
