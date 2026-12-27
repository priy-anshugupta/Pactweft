import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { Agent, CloudRun, CloudGoal, drill } from "../model";
import { Go, Rows } from "../Navigation";
import { usePreview } from "./Preview";

export function CloudStudio({
  team,
  disabled,
  launch,
}: {
  team: Agent[];
  disabled: boolean;
  launch: (g: CloudGoal, h: boolean) => void;
}) {
  const { preview, loading } = usePreview(drill, team);
  const [fault, setFault] = useState(true),
    [hold, setHold] = useState(false);
  const zones = preview?.zones || [];
  if (!zones.length) return loading;
  return (
    <form
      className="cloudEditor"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const num = (k: string) => Number(data.get(k));
        launch(
          {
            topic: "cloud",
            fault,
            demand: num("demand"),
            limit: num("limit"),
            zones: zones.map((z, i) => ({
              capacity: num("cap" + i),
              latency: num("lat" + i),
              cost: num("cost" + i),
              online: data.has("on" + i),
            })),
          },
          hold,
        );
      }}
    >
      <div className="cloudBrief">
        <small>Cloud recovery · simulation</small>
        <h3>Keep a service online after an outage</h3>
        <p>
          Harbor starts offline. Pick the cheapest group of server locations
          that can carry the traffic even if another location fails.
        </p>
        <div className="fields">
          <label>
            Requests per second
            <input
              type="number"
              name="demand"
              min={1}
              max={25000}
              defaultValue={drill.demand}
              required
            />
          </label>
          <label>
            Time limit in ms
            <input
              type="number"
              name="limit"
              min={1}
              max={500}
              defaultValue={drill.limit}
              required
            />
          </label>
        </div>
        <label className="check">
          <input
            type="checkbox"
            checked={fault}
            onChange={(e) => setFault(e.target.checked)}
          />
          Include a dishonest capacity agent
        </label>
        <p className="minor">
          {fault
            ? "Isolated exercise. Bolt overstates Harbor’s capacity by 1,500 requests per second. Watch who takes over."
            : "Uses your network. A successful plan counts toward each agent’s verified work."}
        </p>
        <label className="check">
          <input
            type="checkbox"
            checked={hold}
            onChange={(e) => setHold(e.target.checked)}
          />
          Pause before final verification
        </label>
        <button className="primary" disabled={disabled}>
          Find a recovery plan <ArrowRight />
        </button>
      </div>
      <div className="zoneEdit">
        <h3>Edit server locations</h3>
        <p>
          Capacity is the number of requests a location can handle each second.
          Lower response times are faster. Costs use fictional credits per hour.
        </p>
        <div className="zoneRow">
          <small>Online</small>
          <small>Capacity</small>
          <small>Time · ms</small>
          <small>Cost</small>
        </div>
        {zones.map((z, i) => (
          <div className="zoneRow" key={z.name}>
            <label>
              <input
                type="checkbox"
                name={"on" + i}
                defaultChecked={z.online}
              />
              {z.name}
            </label>
            {(
              [
                ["cap", "capacity", 0, 5000],
                ["lat", "latency", 1, 500],
                ["cost", "cost", 1, 500],
              ] as const
            ).map(([k, field, min, max]) => (
              <input
                key={k}
                name={k + i}
                type="number"
                min={min}
                max={max}
                required
                defaultValue={z[field]}
                aria-label={z.name + " " + field}
              />
            ))}
          </div>
        ))}
        <button
          type="reset"
          onClick={() => {
            setFault(true);
            setHold(false);
          }}
        >
          Restore original values
        </button>
      </div>
    </form>
  );
}
export function CloudOutcome({ run: r, go }: { run: CloudRun; go: Go }) {
  const x = r.result;
  if (!x) return <p className="notice">{r.status} · No plan was approved.</p>;
  return (
    <section className="story outcome">
      <div className="split">
        <h3>
          {x.cost ? x.selected.join(" + ") : "No group can meet both limits"}
        </h3>
        <span className="tag">
          {x.cost ? x.cost + " credits / hour" : "No feasible plan"}
        </span>
      </div>
      <p>
        {x.cost
          ? "Even after losing its highest-capacity location, this group can handle " +
            x.remainingCapacity +
            " requests per second. You need " +
            r.goal.demand +
            "."
          : "Try lowering demand, enabling another location or allowing more response time."}{" "}
        The checker tested {x.checked} groups. {x.feasible} passed.
      </p>
      {r.rejected.length > 0 && (
        <p>
          <b>{r.rejected.join(", ")} disconnected.</b> {r.pair[0]} took over the
          capacity check. {r.pair[1]}’s verified timing report was reused.
        </p>
      )}
      <details>
        <summary>See the independent check</summary>
        <p>
          Lark considered low-cost groups and ruled out expensive branches. A
          separate checker tried every nonempty group and removed each member in
          turn. Both methods agreed.
        </p>
        <Rows
          values={Object.entries(x.losses).map(([name, capacity]) => [
            "Without " + name,
            capacity + " requests/s",
          ])}
        />
        {r.catalog?.zones?.map((z) => (
          <p key={z.name}>
            <b>{z.name}</b> ·{" "}
            {z.online
              ? z.capacity +
                " requests/s · " +
                z.latency +
                " ms · " +
                z.cost +
                " credits/h"
              : "Offline"}{" "}
            ·{" "}
            {x.selected.includes(z.name)
              ? "Chosen"
              : !z.online
                ? "Unavailable"
                : z.latency > r.goal.limit
                  ? "Too slow"
                  : !z.capacity
                    ? "No capacity"
                    : "Eligible location, not selected"}
          </p>
        ))}
      </details>
      <button className="nextStep" onClick={() => go("tasks")}>
        Try a different load or outage <ArrowRight />
      </button>
    </section>
  );
}
