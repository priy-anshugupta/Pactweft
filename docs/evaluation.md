# Pactweft / evaluation notes

Run locally on 27 December 2026 with Python 3.14. These numbers describe synthetic cases, not general agent performance.

| Mode | Correct plans | With primary transport offline | Invalid accepted | Median ms | p95 ms | Signed packets |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Direct local search | 30/30 | 10/10 | 0 | 0.05 | 0.09 | 0 |
| Fixed collaborators | 20/30 | 0/10 | 0 | 52.05 | 63.06 | 140 |
| Discovery with backups | 30/30 | 10/10 | 0 | 56.86 | 62.51 | 210 |

**What this shows.** Selecting another transport worker restored ten otherwise blocked plans. The direct search has unrestricted access to both tables and no partner dependency. It is faster and needs no recovery. It lacks the distributed roles, signed accountability and collaboration history required by the brief. The experiment does not show that more active agents generally improve planning.

**Method.** Run `python -m scripts.evaluate`. Compare the same 30 constructed feasible briefs against an independent catalog scan. Mark Rook unavailable on every third case. Timing covers planning and, for agent runs, local checks and persistence. It excludes startup, fixture preparation and browser rendering. Count archived signed messages including verified notes. The 95th percentile uses the nearest rank. Results vary by device.

**Topic suggestions.** On 30 additional synthetic phrases the classifier suggested science on 5 of 10 science requests and robotics on 6 of 10 robotics requests. It abstained on the other 9 relevant requests and all 10 unrelated requests. No incorrect suggestion appeared in this small set. The 0.70 cutoff is a heuristic. Novel wording can easily fail, so a person confirms the topic and enters all numeric constraints directly.

**Live language check.** Five GPT-5.4 mini requests succeeded with fallback treated as a failure. Two synthetic briefs produced verified trips at ₹15,000 for science and ₹13,100 for robotics. Three question classifications routed to report evidence for price, replacement and trust. This checks interpretation and routing only. The agent engine calculated both plans. Run `python -m scripts.verify_live` to repeat with a paid API key.

**Walkthrough timing.** The automated judge walkthrough took 102 seconds on desktop. Mobile took 104 seconds including a pause and manual advance. Browser tests check that ordinary tasks and the standalone attack suite stay on the original pace.

**Cloud recovery tests.** The default synthetic case has six locations and 63 possible nonempty groups. Five meet the timing, capacity and single-failure constraints. The cheapest costs 98 credits per hour. The test suite compares the optimizer with an independent exhaustive scan on generated inputs. It also checks that the unchanged specialist runs only once, the faulty agent loses 16 points, signed evidence detects an edited catalog, and a repeat success increases experience without additional trust credit.

**Control tests.** The pytest suite repeats each of three experiments ten times in fresh sandboxes. It also checks 100 generated catalog cases, response integrity, unrelated review attempts, stop and late completion, HTTP idempotence, interrupted work, score replay, alternative partner selection and price boundaries. Run `python -m pytest -q` to reproduce. This tests the included lab actors and policies only.
