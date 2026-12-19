# Phase 78.7 performance evidence
Prior 500-user emulator p95 3755ms exceeded proposed 1000ms target (docs/phase76-14-load-1000.md). Profile transaction contention, queueing, emulator overhead and request timing before attributing cause. Distinguish expected occupied-slot rejections from unexpected errors. New evaluator checks evidence only, never authorizes load. Test thresholds are synthetic examples, not owner-approved cloud limits.
Existing load-readiness.cjs rejects exact boustio-staging project ID; do not relax execution allowlist without independent review. Actual cloud load remains blocked by billing, stop, IAM and independent approval. Future approved tests should record p50/p95/p99, unexpected errors, integrity, recovery, duration and cost at staged concurrency. No production load or deployment.

## Review the complete load sequence offline

Use `evaluate(record)` for one stage. Use `evaluateRamp(records)` from `security/phase78-performance-evidence.cjs` to check the three stage records in execution order. Supply 100, 500 and 1,000 concurrent users with the same latency and error limits throughout. Preserve the original order. A missing stage calls for an incomplete report, even if a higher stage passed.

For three records, `verifiedUsers` lists the consecutive stages that met the supplied checks before the first failure. An unexpected record count returns an empty list. Review the underlying run IDs, environment, measured results and independent sign-off separately. Synthetic inputs only exercise the evaluator. Both functions always return `cloudAuthorized: false` and leave all seven gates open.

## Check reported latency percentiles

Use milliseconds for the same request population and time window. When supplied, `p50Ms` and `p99Ms` must be finite recorded numbers with 0 ≤ p50 ≤ p95 ≤ p99. The p95 limit applies to p95 alone. Retain the same percentile fields at each stage. A missing measurement in a later stage stops verification at the preceding stage.

Older p95-only summaries remain readable. They cannot establish the missing distribution or authorise a capacity claim. Retain the complete measurements and original run evidence for release review.

## Historical emulator timings and instrumentation

The three jobs on 29 November 2026 used separate historical revisions. Each row represents one burst. Timings are milliseconds from immediately before fetch through response headers, rounded to two decimals. Peak client requests include receipt reading. These counts do not establish simultaneous server work.

| Job and revision | Peak client requests | Accepted | Rejected | p50 | p95 | p99 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [20dde6d](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/46254545596/job/141320083105) | 100 | 50 | 50 | 613.19 | 916.71 | 926.59 |
| [f47ce86](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/46257472884/job/141329310613) | 100 | 50 | 50 | 765.54 | 1128.55 | 1131.60 |
| [f47ce86](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/46257472884/job/141329310613) | 500 | 250 | 250 | 2410.25 | 3754.94 | 3842.08 |
| [bb82c5c](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/46258181452/job/141331533642) | 100 | 50 | 50 | 694.99 | 1008.06 | 1013.87 |
| [bb82c5c](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/46258181452/job/141331533642) | 500 | 250 | 250 | 2228.24 | 3360.14 | 3440.92 |
| [bb82c5c](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/46258181452/job/141331533642) | 1000 | 500 | 500 | 3787.98 | 5908.90 | 6045.95 |

Five of six p95 readings exceeded the proposed 1,000 ms limit. The 1,000-user job subsequently recorded one replay at 9.29 ms and one new booking at 16.73 ms after integrity checks. Two successful requests do not establish sustained recovery. The old 100-user test counted any HTTP 400 as expected. Only the 500 and 1,000 tests required explicit slot conflicts. Keep historical outcomes separate from new results.

The revised tests require explicit slot conflicts at all sizes. The original header measurements remain available. The additional `bookingBurst` summary measures peak active requests at the local HTTP bridge, request event to response finish, headers to parsed receipt, and full receipt latency grouped by accepted and conflict outcomes. It detaches before recovery traffic. It records no identities or receipt contents. Response finish measures handoff to the operating system. It does not measure delivery to the client.

Compare these distributions on the same revision. Do not subtract independently ranked percentiles or infer the cause of queueing from these logs. The bridge includes authentication and transaction work. Profiling transaction attempts separately would help distinguish retry delays. The old workflow files pin earlier branches. Do not dispatch them to verify the integration branch. The two offline regression tests exercise the metrics with loopback and simulated events only. No fresh Firebase burst or cloud test is claimed.
