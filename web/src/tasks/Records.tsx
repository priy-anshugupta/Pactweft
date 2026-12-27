import { useState } from "react";
import { ArrowRight } from "lucide-react";
import {
  Agent,
  CheckRun,
  RecordRow,
  shop,
  QualityGoal,
  QualityResult,
  CloudGoal,
} from "../model";
import { Go, skills } from "../Navigation";
import { usePreview, Assignment } from "./Preview";
import { CloudStudio } from "./Cloud";

export function TaskStudio({
  go,
  disabled,
  launch,
  team,
}: {
  go: Go;
  disabled: boolean;
  launch: (g: QualityGoal | CloudGoal, h: boolean) => void;
  team: Agent[];
}) {
  const [mode, switchMode] = useState("cloud");
  const [entries, edit] = useState<RecordRow[]>();
  const [goal, set] = useState<QualityGoal>(shop),
    [hold, pause] = useState(false);
  const { preview, loading } = usePreview(goal, team, mode !== "cloud");
  const stock = goal.topic === "inventory";
  return (
    <>
      <div className="title friendly">
        <h2>Task studio</h2>
        <p>
          Change the inputs, run the team and check the evidence. All examples
          use fictional data.
        </p>
      </div>
      <div className="pickList" aria-label="Choose an example">
        {(["cloud", "inventory", "signups"] as const).map((m, i) => (
          <button
            key={m}
            aria-pressed={mode === m}
            onClick={() => {
              switchMode(m);
              edit(undefined);
              if (m !== "cloud") set({ ...shop, topic: m });
            }}
          >
            {["Cloud recovery", "Shop products", "Event tickets"][i]}
          </button>
        ))}
      </div>
      {mode === "cloud" ? (
        <CloudStudio team={team} launch={launch} disabled={disabled} />
      ) : (
        <>
          <section className="board taskLesson">
            <div className="sample">
              <small>Fictional example</small>
              <h3>
                {stock
                  ? "A stationery shop’s product list"
                  : "A concert’s guest list"}
              </h3>
              <p>
                {stock
                  ? "The cashier types a product number to find the right item. Each number should point to just one product."
                  : "At the door, staff use a ticket number to find a guest’s name. One ticket should belong to one guest."}
              </p>
              {preview ? (
                <>
                  <p className="minor">
                    Edit any number or name below. Use made-up names only. Leave
                    a name blank to test detection.
                  </p>
                  <table className="records customRows">
                    <thead>
                      <tr>
                        <th>Number</th>
                        <th>{stock ? "Product" : "Guest"}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(entries || preview.records).map((row, i) => (
                        <tr key={i}>
                          {(["code", "value"] as const).map((field) => (
                            <td key={field}>
                              <input
                                aria-label={
                                  (field === "code" ? "Number " : "Name ") +
                                  (i + 1)
                                }
                                value={row[field]}
                                maxLength={field === "code" ? 4 : 24}
                                placeholder={
                                  field === "code" ? "Required" : "Blank"
                                }
                                onChange={(e) => {
                                  const value = e.target.value;
                                  if (
                                    !(
                                      field === "code"
                                        ? /^[0-9]*$/
                                        : /^[a-zA-Z ]*$/
                                    ).test(value)
                                  )
                                    return;
                                  edit(
                                    (entries || preview.records).map((x, j) =>
                                      i === j ? { ...x, [field]: value } : x,
                                    ),
                                  );
                                }}
                              />
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <button className="link" onClick={() => edit(undefined)}>
                    Reset rows
                  </button>
                  {entries?.some((e) => !e.code) && (
                    <p role="alert">Enter a number in each row.</p>
                  )}
                </>
              ) : (
                loading
              )}
            </div>
            <div className="lesson">
              <small>Your AI team</small>
              <h3>Who checks what?</h3>
              {preview && <Assignment pair={preview.pair} />}
              <p>
                Pactweft checks both answers against the original list. Only
                verified work can earn trust points.
              </p>
              <button
                className="primary"
                disabled={
                  disabled ||
                  preview?.pair.length !== 2 ||
                  entries?.some((x) => !x.code)
                }
                onClick={() =>
                  launch(
                    {
                      ...goal,
                      entries: entries?.map(({ code, value }) => ({
                        code,
                        value,
                      })),
                    },
                    hold,
                  )
                }
              >
                Check this list <ArrowRight />
              </button>
              <details className="tweaks">
                <summary>Change the example</summary>
                <p className="minor">
                  Changing the sample switches below restores the sample rows.
                </p>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={goal.duplicates}
                    onChange={(e) => {
                      edit(undefined);
                      set({ ...goal, duplicates: e.target.checked });
                    }}
                  />
                  Use number 12 twice
                </label>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={goal.gaps}
                    onChange={(e) => {
                      edit(undefined);
                      set({ ...goal, gaps: e.target.checked });
                    }}
                  />
                  Leave the name for 13 blank
                </label>
                <label>
                  Give one agent a day off
                  <select
                    aria-label="Unavailable specialist"
                    value={goal.offline}
                    onChange={(e) => set({ ...goal, offline: e.target.value })}
                  >
                    <option value="">Everyone is available</option>
                    {team
                      .filter(
                        (p) =>
                          p.topics.includes("inventory") && p.role !== "lead",
                      )
                      .map((p) => (
                        <option key={p.name} value={p.name}>
                          {p.name} · {skills[p.role][0]}
                        </option>
                      ))}
                  </select>
                </label>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={hold}
                    onChange={(e) => pause(e.target.checked)}
                  />
                  Pause before the final check
                </label>
              </details>
            </div>
          </section>
        </>
      )}
      <button className="link" onClick={() => go("run")}>
        Try a different task · School trip demo <ArrowRight size={16} />
      </button>
    </>
  );
}
export function RecordTable({
  rows,
  stock,
  result,
}: {
  rows: RecordRow[];
  stock: boolean;
  result?: QualityResult;
}) {
  const legacy = rows[0]?.code.includes("-");
  return (
    <table className="records plainList">
      <thead>
        <tr>
          <th>{stock ? "Product number" : "Ticket number"}</th>
          <th>{stock ? "Product name" : legacy ? "Room" : "Guest name"}</th>
          <th>{result ? "Result" : "Clue"}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const same = rows.filter((x) => x.code === row.code);
          const repeated = result
            ? result.duplicates.includes(row.row)
            : same.length > 1;
          const missing = result ? result.gaps.includes(row.row) : !row.value;
          const text = missing
            ? legacy
              ? "Blank"
              : "No name"
            : repeated
              ? result
                ? "Repeated"
                : "Used twice"
              : result
                ? same.length > 1
                  ? "First use"
                  : "OK"
                : "";
          return (
            <tr key={row.row} className={repeated || missing ? "flag" : ""}>
              <td>{row.code}</td>
              <td>{row.value || <i>Blank</i>}</td>
              <td>{text}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
export function corrected(run: CheckRun): QualityGoal {
  const topic = run.goal.topic;
  const seen = new Set<string>(),
    rows = run.catalog?.records || [],
    used = new Set(rows.map((x) => x.code));
  let n = 1;
  const entries = rows.map(({ row, code, value }) => {
    if (seen.has(code)) {
      while (used.has(String(n))) n++;
      code = String(n++);
      used.add(code);
    }
    seen.add(code);
    return {
      code,
      value:
        value ||
        "Sample " +
          (topic === "inventory" ? "product " : "guest ") +
          String.fromCharCode(64 + row),
    };
  });
  return { ...shop, topic, duplicates: false, gaps: false, entries };
}
export function QualityStory({
  r,
  fix,
  disabled,
}: {
  r: CheckRun;
  fix: () => void;
  disabled: boolean;
}) {
  const result = r.result;
  if (!result)
    return (
      <div className="notice">{r.status} · No final report was issued.</div>
    );
  const rows = r.catalog?.records || [];
  const stock = r.goal.topic === "inventory",
    legacy = rows[0]?.code.includes("-");
  const total = result.rows - result.clean;
  return (
    <section className="story findings">
      <div className="split">
        <h3>
          {total
            ? total +
              (total === 1 ? " entry needs" : " entries need") +
              " attention"
            : "All " + result.rows + " entries passed"}
        </h3>
        <span className="tag">
          {result.clean} of {result.rows} passed
        </span>
      </div>
      {result.duplicates.map((i) => {
        const row = rows[i - 1],
          other = rows.find((x) => x.code === row.code && x.row !== i);
        return (
          <p key={i}>
            <b>{r.pair[0]} found a repeated number.</b> {other?.value} and{" "}
            {row.value} both use {row.code}.{" "}
            {stock
              ? "Give each product a different number so the cashier can tell them apart."
              : "Give each guest a separate ticket."}
          </p>
        );
      })}
      {result.gaps.map((i) => (
        <p key={i}>
          <b>{r.pair[1]} found a blank.</b> {stock ? "Product" : "Ticket"}{" "}
          {rows[i - 1].code} needs a{" "}
          {legacy ? "value" : stock ? "product name" : "guest name"}.
        </p>
      ))}
      <p>
        {total
          ? "Pactweft checked the list again and confirmed the findings."
          : r.pair.join(" and ") +
            " found no repeated numbers or blank names. Pactweft checked the list again and agreed."}
      </p>
      {!!total && !legacy && (
        <button className="outline" disabled={disabled} onClick={fix}>
          Check a corrected copy <ArrowRight />
        </button>
      )}
    </section>
  );
}
