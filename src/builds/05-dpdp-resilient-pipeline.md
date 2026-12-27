# Resilient DPDP Request Pipeline: a pipeline that survives pressure keeps reliability in stored state and database rules, not in hoping nothing crashes

Status: 100% local: Python standard library, `sqlite3`, and `pyyaml`, ₹0 API cost, no external calls. Public DPDP compliance workflows only (breach triage, erasure, consent audit); all customer references are EXAMPLE ids. Not legal advice. Official verified final run: `20261227-230322_resilience.json` (27 Dec 2026, 11:03 PM IST, seed 7), 10/10 PASS in 175.4 ms total across all 10 approved final scenarios.

The one idea: A pipeline that survives pressure is one where a crash, a duplicate, a retry storm, or a bad request can happen at the worst moment and the final outcome is still right: each request becomes exactly one ticket, each notification goes out once, urgent work goes first, and nothing waits forever. It continues [Build 02](/tools/dpdp-act-qa/) and [Build 03](/tools/dpdp-eval-harness/) (plus Build 04's guarded actions) by making the request processing behind those actions durable.

## In my own words

A system survives pressure when reliability lives in stored state and database rules, not in hoping nothing crashes. I built a local DPDP compliance pipeline and broke it on purpose across 10 approved failure scenarios, passing 10 of 10 in 175 ms at ₹0 API cost. After a crash, it resumed from the last checkpoint without redoing finished work, and idempotency keys plus a transactional outbox kept every request to one ticket and one delivery even when the crash hit between saving and marking the step done. Backoff with jitter spread 10 retries across 0.824 seconds instead of one synchronized wave, live breach triage jumped ahead of batch audits without starving them, a stale version check blocked a silent overwrite, and a poison pill moved to the dead-letter queue after 3 attempts while healthy jobs finished. Everything runs locally on SQLite with simulated crashes and a simulated clock, proving the state-machine rules on one machine before scaling out.

## The 4 pipeline steps

1. **validate:** required fields present, lane is `live` or `batch`. A malformed request is a permanent error.
2. **triage:** label the request (urgent for live, normal for batch).
3. **persist_ticket_and_outbox:** insert the ticket and its outbox events in one atomic database transaction (`INSERT OR IGNORE` on the idempotency key).
4. **dispatch_outbox:** deliver each undispatched event to the receiver. The receiver's `deliveries` table uses the event id as its primary key, so a repeated delivery is ignored.

## Plain-English glossary

- **Checkpointing:** after each step finishes, the pipeline writes "this job finished step X" to disk. After a crash, the restarted worker reads those notes and skips finished steps, continuing from the first unfinished one.
- **Idempotency key:** a unique label for one request (for example `EXAMPLE-BREACH-001`). The database refuses a second job or ticket with the same key, so a retry or duplicate submission returns the existing ticket instead of creating another. Outbox events use `request key + event name`.
- **Transactional outbox:** the ticket and the "please notify" message (the outbox row) are saved in one database transaction, so you never get a ticket without its notification, or a notification without its ticket. A separate dispatcher delivers outbox rows afterwards and marks each one `dispatched_at`.
- **Exponential backoff with jitter:** after a temporary failure, wait longer each time (1 s, 2 s, 4 s, capped at 30 s) and add a small random extra wait (jitter, 0-1 s): `delay = min(2^attempt * t0 + U(0, t0), t_max)`. Jitter stops many failed jobs from retrying at the same instant and overloading the system again.
- **Live-over-batch priority and starvation guard:** urgent live jobs (72-hour breach triage) are picked before batch jobs (erasure and consent audits). The guard stops batch from waiting forever: after K live jobs in a row (K = 3 here), or when a batch job waits past an aging threshold, the oldest batch job runs.
- **Optimistic concurrency (compare-and-set):** each ticket has a version number. An editor reads version 1 and saves with "update only WHERE version = 1". If someone else saved first (now version 2), zero rows change and the save is rejected with `VersionConflictError` instead of silently overwriting.
- **Dead-letter queue (DLQ):** a side table for jobs that cannot succeed (a malformed "poison pill"). After `max_retries` (3) failed attempts, the job is moved there with its reason, and healthy jobs keep flowing.
- **Seeded fault injection:** a test harness that deliberately breaks the pipeline at chosen points. "Seeded" means randomness is fixed by a number (seed 7), so every run breaks things in the same way and results can be compared.
- **Simulated crash:** the worker raises `SimulatedCrash` (a `BaseException`, so ordinary error handlers cannot swallow it), then closes and reopens the database connection like a process restart. Jobs left "running" return to "queued" and resume from checkpoints.

## Official verified final run (27 Dec 2026)

Official run `20261227-230322_resilience.json`, 27 Dec 2026, 11:03 PM IST, seed 7. 10/10 PASS, exit code 0, 175.4 ms total, ₹0 API cost. All 10 scenarios are `status: final` and approved by Sunith on 27 Dec 2026.

| ID | Scenario | Rule tested | Result | Latency |
|---|---|---|---|---|
| `f01` | Clean happy path | With no failure, the 4 steps run once each and end with 1 ticket and 1 dispatched event. | PASS | 11.4 ms |
| `f02` | Crash after triage | After a crash, the restart continues from the last checkpoint instead of starting over. | PASS | 10.7 ms |
| `f03` | Duplicate request, same key | Sending the same request twice returns the existing ticket and never creates a second one. | PASS | 7.7 ms |
| `f04` | Crash after ticket + outbox commit, before checkpoint | If the ticket was saved but the step was not marked done, the re-run does not create a second ticket or event. | PASS | 9.8 ms |
| `f05` | Crash mid outbox dispatch | Already-delivered events are not sent again, and remaining events still get delivered (injects two crashes: one after event 1 was marked, and one after event 2 was delivered but before it was marked). | PASS | 13.3 ms |
| `f06` | Transient failures, 10 jobs, backoff + jitter | Temporary failures are retried later, and jitter spreads 10 retries across 0.824 seconds instead of one synchronized wave. | PASS | 55.2 ms |
| `f07` | Poison pill | A request that can never succeed moves to the dead-letter queue after 3 attempts while healthy jobs finish. | PASS | 14.2 ms |
| `f08` | Live-over-batch priority | An urgent live request is handled before batch requests already waiting. | PASS | 18.6 ms |
| `f09` | Starvation guard | Even if live requests keep arriving, a waiting batch request runs within the guard window (after 3 live jobs in a row). | PASS | 27.9 ms |
| `f10` | Concurrent edits, same ticket | The first save wins; the second save with a stale version is rejected instead of silently overwriting. | PASS | 6.6 ms |

## Honest limitations

- **Single machine, single worker, SQLite.** This is a local simulation of durability rules, not a distributed queue. It does not test multiple workers racing on the same job, network partitions, or disk loss.
- **Simulated crashes, not killed processes.** A crash is an exception plus a close and reopen of the database. Committed transactions survive as they would after a real crash, but OS-level kills and power loss are not tested.
- **Simulated clock.** Retry delays run on a clock that jumps forward; nothing really sleeps. Real timing, clock skew, and slow downstream calls are not measured.
- **Simulated receiver.** Delivery is a row in a local `deliveries` table that deduplicates by event id. No email or message broker is involved, and nothing is sent anywhere.
- **Small test set.** Passing 10 approved scenarios proves these specific failure modes are handled, not that every failure mode is covered.
- **Priority is between jobs.** A running batch job is not interrupted mid-step by a newly arrived live job; priority applies when the next job is picked.
