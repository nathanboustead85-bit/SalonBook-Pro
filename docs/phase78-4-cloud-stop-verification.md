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
