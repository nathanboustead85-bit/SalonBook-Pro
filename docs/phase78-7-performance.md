# Phase 78.7 performance evidence
Prior 500-user emulator p95 3755ms exceeded proposed 1000ms target (docs/phase76-14-load-1000.md). Profile transaction contention, queueing, emulator overhead and request timing before attributing cause. Distinguish expected occupied-slot rejections from unexpected errors. New evaluator checks evidence only, never authorizes load. Test thresholds are synthetic examples, not owner-approved cloud limits.
Existing load-readiness.cjs rejects exact boustio-staging project ID; do not relax execution allowlist without independent review. Actual cloud load remains blocked by billing, stop, IAM and independent approval. Future approved tests should record p50/p95/p99, unexpected errors, integrity, recovery, duration and cost at staged concurrency. No production load or deployment.

## Review the complete load sequence offline

Use `evaluate(record)` for one stage. Use `evaluateRamp(records)` from `security/phase78-performance-evidence.cjs` to check the three stage records in execution order. Supply 100, 500 and 1,000 concurrent users with the same latency and error limits throughout. Preserve the original order. A missing stage calls for an incomplete report, even if a higher stage passed.

For three records, `verifiedUsers` lists the consecutive stages that met the supplied checks before the first failure. An unexpected record count returns an empty list. Review the underlying run IDs, environment, measured results and independent sign-off separately. Synthetic inputs only exercise the evaluator. Both functions always return `cloudAuthorized: false` and leave all seven gates open.

## Check reported latency percentiles

Use milliseconds for the same request population and time window. When supplied, `p50Ms` and `p99Ms` must be finite recorded numbers with 0 ≤ p50 ≤ p95 ≤ p99. The p95 limit applies to p95 alone. Retain the same percentile fields at each stage. A missing measurement in a later stage stops verification at the preceding stage.

Older p95-only summaries remain readable. They cannot establish the missing distribution or authorise a capacity claim. Retain the complete measurements and original run evidence for release review.
