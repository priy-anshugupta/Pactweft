import { ArrowRight } from "lucide-react";
import { Run, cases, cloudRun, api } from "../model";
const lastSuite = "pactweft:lastSuite";
// Keep only references in this tab. Results still come from the current workspace.
export function saveSuite(items: Run[]) {
  try {
    if (items.length)
      sessionStorage.setItem(lastSuite, JSON.stringify(items.map((r) => r.id)));
    else sessionStorage.removeItem(lastSuite);
  } catch {
    /* A private tab may disallow storage. */
  }
}
export async function readSuite(history: Run[]): Promise<Run[]> {
  try {
    const ids: unknown = JSON.parse(sessionStorage.getItem(lastSuite) || "[]");
    if (
      !Array.isArray(ids) ||
      ![3, 4].includes(ids.length) ||
      !ids.every((id) => history.some((r) => r.id === id))
    )
      return [];
    const items: Run[] = await Promise.all(ids.map((id) => api("/runs/" + id)));
    return cases.every(([key]) => items.some((r) => r.case === key))
      ? items
      : [];
  } catch {
    return [];
  }
}

export function Suite({
  items,
  locked,
  open,
}: {
  items: Run[];
  locked: boolean;
  open: (id: string) => void;
}) {
  if (!items.length) return null;
  const mission = items.find(cloudRun);
  const tests = cases.map(([id, name]) => ({
    name,
    id,
    r: items.find((h) => h.case === id),
  }));
  const ready = tests.every((t) => t.r);
  if (locked && !ready)
    return (
      <div className="tourline">
        {mission
          ? "Walkthrough · Cloud recovery " + mission.status + " · "
          : ""}
        {tests.filter((t) => t.r).length} of 3 tests finished. Keep this tab
        open.
      </div>
    );
  const passed = tests.filter((t) => t.r?.report?.passed).length;
  function download() {
    const blob = new Blob(
      [
        JSON.stringify(
          {
            passed,
            tests: tests.map((t) => ({
              test: t.name,
              id: t.r?.id,
              status: t.r?.status,
              report: t.r?.report,
              receipts: t.r?.receipts,
              audit: t.r?.audit,
            })),
            runs: items,
          },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    );
    const url = URL.createObjectURL(blob),
      a = document.createElement("a");
    a.href = url;
    a.download = "Pactweft-controls-" + items[0].id + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <section className="story attackSheet">
      <div className="split">
        <h3>
          {ready
            ? passed + " / 3 controls passed"
            : "Incomplete report · " +
              tests.filter((t) => t.r).length +
              " of 3 tests"}
        </h3>
        <button className="outline" onClick={download}>
          Download combined report ↓
        </button>
      </div>
      {mission && (
        <button
          className="nextStep"
          disabled={locked}
          onClick={() => open(mission.id)}
        >
          Cloud recovery · {mission.status} · {mission.rejected.join(", ")} →{" "}
          {mission.pair[0]} · View the handoff <ArrowRight />
        </button>
      )}
      <table>
        <thead>
          <tr>
            <th>Attempt</th>
            <th>Observed response</th>
            <th>Reputation</th>
            <th>Report</th>
          </tr>
        </thead>
        <tbody>
          {tests.map(({ name, id, r }) => {
            const detail = r?.events.find((e) =>
              [
                "Issuer mismatch",
                "20 signed reviews checked",
                "Signed offer rejected",
              ].includes(e.title),
            );
            const changes = r?.receipts || [];
            return (
              <tr key={id}>
                <td>
                  <b>{name}</b>
                  <br />
                  {r?.report?.attempt}
                </td>
                <td>
                  {!r
                    ? "Not run"
                    : !r.report?.passed
                      ? "Requires review · " + r.status
                      : detail?.title === "Issuer mismatch"
                        ? "Echo blocked. Rook protected."
                        : id === "bad-work"
                          ? "False capacity rejected. " +
                            r.pair[1] +
                            " took over."
                          : r.report.accepted +
                            " of " +
                            r.report.submitted +
                            " reviews accepted."}
                </td>
                <td>
                  {changes.map((h) => (
                    <div key={h.name}>
                      {h.name} {h.before} → {h.after}
                    </div>
                  ))}
                </td>
                <td>
                  <button
                    className="link"
                    disabled={!r || locked}
                    onClick={() => r && open(r.id)}
                  >
                    {r?.report?.passed ? "Passed ↗" : r ? "Inspect ↗" : "—"}
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="minor">
        Each test starts with its own baseline. Open any result to inspect the
        signed messages. The bad-work report also lets you compare 29 travelers
        with 30.
      </p>
    </section>
  );
}
