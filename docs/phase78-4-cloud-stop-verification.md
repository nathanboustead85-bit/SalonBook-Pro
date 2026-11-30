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
