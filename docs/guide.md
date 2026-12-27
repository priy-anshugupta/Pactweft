# Reviewer guide

[Return to the README](../README.md) · [Evaluation methods and results](evaluation.md)

## Local setup on Windows

These PowerShell commands work from the repository root without changing your script execution policy.

```powershell
python -m venv .venv
.venv/Scripts/python -m pip install -r requirements.txt
npm.cmd --prefix web ci
npm.cmd --prefix web run build
.venv/Scripts/python -m uvicorn backend.app:app --host 127.0.0.1 --port 8000 --workers 1
```

Open [the homepage](http://127.0.0.1:8000). Leave the terminal running. Rebuild the web client after frontend changes. The status endpoint is [healthz](http://127.0.0.1:8000/healthz).

## A review path beyond the walkthrough

1. **Dashboard → Example team.** Inspect the preview, then select **Run recovery only**. The demand is 1,200 requests per second and the response-time limit is 80 ms. Bolt reports capacity at Harbor, an offline location. Open **See the independent check** to inspect how each surviving group handles a second failure.
2. **Task studio → Cloud recovery.** Try a demand of 25,000 requests per second. The verifier should report that no group qualifies. Restore the original limits and disable the dishonest agent to record an ordinary collaboration.
3. **Dashboard → Worked together.** Each line links Lark to a specialist in a completed regular assignment. The demonstration scores and isolated controls add no edges. Inspect an agent profile and compare completed cases with points earned.
4. **Task studio → Event tickets.** Repeat a ticket number and leave a name blank. Review the findings from the two specialists, then select **Check a corrected copy**. History preserves the original result. Shop products uses the same verification pattern.
5. **School trip demo.** Start with 30 travelers, a ₹16,000 budget and a 15-minute buffer. Light lab and Cedar cost ₹15,000. Try one change at a time. A 10-minute buffer gives ₹14,400. A ₹14,999 ceiling with the original buffer gives no plan. Making Rook unavailable lets Wren take over.
6. **Pause for inspection.** Start a regular trip with this option enabled. Inspect the evidence, reload and choose **Continue** or **Stop run**. A stopped run cannot commit late results. A completed result is final.
7. **Experiments.** Run all three cases or select one. Review the expected behavior, observed response and receipts. The combined JSON includes the underlying runs. After a refresh in the same tab, return to Experiments to reopen the last complete report. Individual runs remain in History.

The walkthrough advances in the browser. Keep the tab open until the combined report appears. A refresh interrupts the queue. **History → Sandbox settings** resets the current workspace after confirmation. Use a separate database for automated browser tests.

## Follow one decision through the code

| Question | Where to look |
| --- | --- |
| Why did this pair win? | [domain.discover](../backend/domain.py) returns the ranked pairs and each exclusion reason. Inspect the **Partners ranked** event. |
| What was the specialist allowed to do? | [Gateway.grant and Gateway.receive](../backend/identity.py) bind the sender to the run, task, catalog, slot and attempt. |
| How is good work retained? | [Run.collect](../backend/engine.py) keeps the accepted specialist during one replacement search. If a valid team cannot be assembled, the run is blocked. |
| How does the dashboard follow a run? | [The API](../backend/app.py) streams server-sent events. [The client](../web/src/main.tsx) feeds the [handoff view](../web/src/runs/Collaboration.tsx). The English summaries are templates built from recorded events. |
| How can an archived answer be checked? | [engine.audit](../backend/engine.py) rechecks signatures and payload, task, catalog and run bindings with the public keys saved in the report. Check issuer mismatches separately from invalid signatures. |
| What changes future selection? | [storage.roster](../backend/storage.py) reconstructs reputation from workspace history. Credit is capped at 100 and floored at zero. The next-team preview keeps availability constant. |

The baseline score is 50. Sample history adds credit from seeded cases. The first two controls turn off ordinary job credit to isolate the attempted abuse. The bad-work case allows normal credit for the replacement team. Signed reviews require a shared collaboration and distinct owners. Even a valid review is a note worth zero points.

## Reproduce the checks

Use an activated virtual environment and a built frontend. To run the browser suite, start a disposable instance in one terminal.

```powershell
$env:PACT_DB = Join-Path $env:TEMP ("pactweft-" + [guid]::NewGuid() + ".sqlite")
$env:PACT_AI = "offline"
.venv/Scripts/python -m uvicorn backend.app:app --host 127.0.0.1 --port 8732 --workers 1
```

In another terminal, run the following from the repository root. Edge is the default. Set `BROWSER=chrome` for an installed Chrome browser.

```sh
node web/tests/check.mjs
node web/tests/walkthrough.mjs
```

The first script covers regular workflows at 1440, 390, 768 and 1280 pixels. The second exercises replacement, the combined report, refresh, replay, infeasible demand and record correction at desktop and mobile widths. It also checks that the longer walkthrough pacing stays isolated from regular tasks. Set `URL_LOCAL` to use another test port. Run `node web/scripts/capture.mjs` to refresh the homepage image from a local instance.

## Optional language providers

The app starts in offline mode locally. The local topic classifier can suggest a trip topic. A person checks the numeric constraints and confirms a draft. All specialist searches and trust updates run in Python.

| Setting | Purpose |
| --- | --- |
| `PACT_AI` | `offline`, `openai` for local use, or `groq` for the hosted adapter |
| `OPENAI_API_KEY` | Local GPT-5.4 mini testing only. Public mode rejects the OpenAI setting. |
| `GROQ_API_KEY` | Server-side Groq access for `openai/gpt-oss-20b` |
| `PACT_PUBLIC_ORIGIN` | Exact public HTTPS origin for hosted mode, without a path or port |
| `PACT_SESSION_SECRET` | Set a stable random value of at least 32 bytes in the hosting service’s secret manager. |
| `PACT_DB` | Writable SQLite path. Local default is `pact.sqlite`. |
| `PACT_AI_DAILY_LIMIT` | Process-level provider request limit, default 120 |

Use synthetic prompts only. Keep secrets in server-side configuration. Never put them in browser code or a Git commit. The optional paid check `python -m scripts.verify_live` accepts a hidden prompt, uses a temporary database and fails if local matching replaces a live response. It checks two briefs and three questions. The offline suite and GitHub Actions require no model credentials.

## Operational boundaries

Use one worker. Scheduling, active grants and signing keys live in memory. SQLite stores snapshots, ordered events, public evidence and trust receipts. On restart, unfinished runs become interrupted. The local service shares a single operator workspace. Public mode scopes workspaces to signed session cookies. Session initialization cleans up hosted workspaces last touched more than 24 hours ago.

The simulation assumes a trusted host, a reliable owner registry and an authoritative catalog. Identity checks establish which registered key signed a claim. Independent calculations compare it with the task inputs. The cloud model uses fixed response times, additive capacity and a single additional location failure. It never contacts a cloud provider.

## AI assistance

Codex assisted with implementation, test generation, design, documentation and the demo. The project uses synthetic scenarios. Early interface prototypes showed sample verdicts. The submitted dashboard renders server events and recorded decisions. Browser checks helped identify a missing homepage illustration after refresh and duplicate answer panels between experiments. The final design separates previews, live execution and recorded handoffs.
