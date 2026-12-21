# Phase 78.4 — real operational stop verification plan

Phase 77.7 already rehearsed local latching, watchdog, process shutdown and orphan cleanup. Do not duplicate these as purported cloud evidence. Real cloud verification remains blocked by absent billing approval, independent IAM review and approved isolated runtime.

Acceptance sequence (future authorized staging only):
1. Identify actual worker platform, staging-only resource identifiers, synthetic workload and independently authenticated operator. Verify no production access and review least privilege.
2. Demonstrate telemetry freshness and delivery to an operator independent of the worker and GitHub Actions. Record timestamped evidence and agreed thresholds.
3. Start a bounded synthetic workload, trigger manual stop, verify dispatch ceases and in-flight workers terminate using platform observations independent of the worker. Confirm no subsequent writes or retries; record elapsed time against an agreed bound.
4. Repeat for stale telemetry, lost monitoring, worker failure and controller restart. Confirm durable stop latch and explicit authorized reset. Verify alerts reach operator.
5. Verify resource inventory after stop and check delayed billing metrics. Budget alerts are not a hard cap; do not promise immediate billing cessation.
6. Independent reviewer verifies evidence and residual risks. Do not close realMonitoringAndStop or cloudWorkerCancellation based on local tests.

No cloud platform or numeric limits selected without review. No deployment, billing activation, real customer records or production access. Existing Phase 77 local tests remain the rehearsal baseline.

## Review the confirmation deadline offline

Use `reviewStopDeadline(record, maxConfirmationMs)` in [the offline evidence checker](../security/phase78-evidence.cjs) when an agreed maximum is available. Pass a positive whole number of milliseconds from the approved plan separately. No default applies. The synthetic tests set example values only.

1. Keep the run reference, stop request, worker observations and zero-activity observation together. Use timestamps with explicit offsets from synchronized clocks.
2. Check that every worker at stop has exactly one stopped exit from this run and that the observer saw zero active workers and zero in-flight requests.
3. Compare the request with the observation confirming zero activity. Equality with the maximum is allowed. A late observation leaves timely confirmation unproven even if all the exits were earlier. It cannot tell us exactly when the last request finished.
4. Retain the original observations and plan for separate review. This check cannot establish telemetry freshness, later retries, alert delivery or cloud shutdown. No cloud action is authorized.

## Compare the worker inventory on Samsung

1. In **Boustio integration readiness**, select **offline** and find “a stop report cannot omit a worker”. Open the [synthetic example](../tests/phase78-7-performance.test.cjs) at the same revision.
2. At the 500-user stage, the separate snapshot shows two workers. The stop report omits the second worker from both the active list and the exit list. Check that the evaluator retains only the 100-user result and never examines 1,000 users. These are simulated observations.
3. Record the revision and job link privately. A report without a separate snapshot cannot establish that the worker list was complete.

For an authorised review, pass the report and a separately retained snapshot to `reviewStopAgainstInventory(record, snapshot)`. Include a distinct `reference` and the same `environment`, `projectId`, `syntheticOnly`, `runId` and `stopRequestedAt` instant. Supply the worker IDs in `workersAtStop`. Order may differ. Each worker must appear exactly once. Matching records cannot establish independent origin, telemetry freshness or actual shutdown.


## S1 deadline review · 21 December 2026

**Current rule stays in force.** The owner retired Google Cloud Workflows for startup. No API activation, external service, additional infrastructure or change to approval or verification logic follows from this review.

### Source and purpose

| Record | What it establishes |
|---|---|
| [29 November, Phase 77.7](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/b7a5b8cd9db9cd023a2c5cfbb5bf85c968d32ee8) and [local task watchdog](phase77-7-3-watchdog.md) | Stop after loss of trustworthy information or safety, cost or integrity breaches. Prevent dispatch, persist the stop and deal with work that ignores cooperative cancellation. A local per-task timeout does not establish a provider exit deadline. |
| [30 November, Phase 78.4](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/42a60f114d4cea8f389eb31014350ce86a3607bb) | Require independent proof of actual shutdown within an agreed bound, without selecting a number. |
| [19 December, confirmation comparison](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/231eae9a6cfcf87ccbf37983b88cc2531703806f) and [worker inventory](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/ec8f7b8ec48963e5b122d4db451e1ef79126aef5) | Supply the limit separately, measure through the observation of zero activity and reconcile all workers. |
| [21 December, 09:09 UTC, original S1 request](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/07a830a3afca2bf5a1d0dccaebb4a0b3c8fdf9d8) | First S1 proposal found for a five-second heartbeat, ten seconds without telemetry and confirmation of every exit within thirty seconds of the trigger. The record contains no measured derivation for thirty. The owner's subsequent instructions explicitly retain it. |

The exact interval is an internal risk decision. [UK GDPR Article 32](https://www.legislation.gov.uk/eur/2016/679/article/32) and [ICO guidance](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/security/a-guide-to-data-security/security/) require appropriate risk-based security and evaluation where applicable. Neither specifies this timer. No applicable outside term prescribing thirty seconds was identified in the reviewed records. This review does not certify unprovided contracts or sector obligations.

### What must stop

Count from the original trigger, including the detection delay. A loss trigger occurs at its specified expiry, not a later polling instant. Keep the owner-presence timeout separate. Stop dispatch and latch immediately on detection. Under the current rule require independent evidence by T+30 s of every affected worker exit and zero active and in-flight work. A running process with a stale lease, an HTTP timeout or an accepted cancellation does not qualify. Later deletion of inactive job definitions, retained images, network teardown and delayed billing reconciliation are distinct cleanup obligations. They still block closure until accounted for.

[Cloud Run cancellation](https://cloud.google.com/run/docs/reference/rest/v2/projects.locations.jobs.executions/cancel) returns an operation. [Container shutdown](https://cloud.google.com/run/docs/container-contract) and [service availability](https://cloud.google.com/run/sla) provide no documented end-to-end 30-second completion guarantee. A measured pass remains possible. [Request timeout](https://cloud.google.com/run/docs/configuring/request-timeout) can leave code running after a 504. [Firestore](https://firebase.google.com/docs/firestore/manage-data/transactions) can re-execute transaction callbacks. Job retry settings do not govern those callbacks, previously accepted writes, image uploads or scans.

### New evidence and implementation gaps

At [8d5d589](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/8d5d589c9d10abbc2b03736ec6916c4a7e9a0569), run these from the checkout. Both use local fixtures only.

- `python3 -B tools/s1_stop_timing_review.py` injects a five-second delay before cancellation and 26 seconds to confirmation. The [worker](../verification/s1/watchdog.py) and [build](../verification/s1/supervisor.py) helpers start local waits at cancellation. Both returned at T+31 s. The [G7 checker](../security/phase78-evidence.cjs) rejected both as late. Preserve that decision. Before reliance carry the original trigger and its remaining time through all paths, as in [startup recovery](../verification/s1/startup.py). Expiry must never suppress a necessary emergency stop or incident reconciliation.
- `node tools/s1_inflight_review.cjs` models a database applying an accepted transaction after caller abort. One prior submission and zero new dispatches still produced eight visible synthetic changes in memory. This demonstrates a possible ordering, not observed cloud latency or a customer write. The [caller](../verification/s1/job/caller.cjs) checks a short lease before sending. The [writer](../staging-backend/synthetic-booking.cjs) checks session expiry. Neither can retract an accepted transaction. Require separate evidence of drain and post-stop reconciliation.

### Owner option · pending, no effect

**Step 2 inert targets only.** Permit delayed provider termination confirmation only where independent observations already prove within the original 30 seconds that all executable test activity has stopped, zero requests remain in flight, no outstanding effects can commit and no restart or fresh work is possible. This would relax the evidence timing for the provider process only. It would not count as a timely worker-exit pass under G7.

1. Restrict eligibility to isolated, side-effect-free inert test targets with a verified native lifetime and cost reservation until hard expiry and cleanup. Exclude builds, uploads, scans, application handlers, real monitoring duties, data access, writes and privileged targets still able to act. Do not let an inactive heartbeat prove inactivity.
2. Immediately latch stop, block dispatch and request cancellation. Enforce expiry at the target even on delayed start, loss of supervision or stale credentials. Preserve original timestamps across retries, handover and recovery. No automatic retries or restarts. Do not release any other phase while termination is pending.
3. If only the provider process exit remains unconfirmed at T+30 s, record a timing exception and freeze. Independently establish actual termination against the original inventory before proceeding. Require a prepriced finite outer deadline and reserve in the owner-approved release. If either is missing the exception is unavailable. Missing activity proof, any later action, lost visibility, budget drift or outer-deadline breach is an incident. No automatic reset, rerun or gate credit.
4. Keep the existing rule for every other target and all ten G1 findings. Keep £4 routine plus at least £1 cleanup within £5, £20 overall and £3 protected. Residual risks include temporary compute charges, delayed provider state, missed in-flight effects and a still-live process regaining authority. Where these cannot be bounded and independently excluded as appropriate, use the existing rule.

**Recommendation.** First use the unchanged rule with the corrected trigger clock and independent target-side expiry. Consider the option only if a real controlled exercise isolates provider reporting delay as the sole remaining issue. This option cannot authorise the first paid action. Independent alarm delivery, usage monitoring, authenticated stop coverage and bounded costs must already exist before spending. No evidence currently establishes that chain.
