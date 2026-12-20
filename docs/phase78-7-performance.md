# Phase 78.7 performance evidence

**Hold · 20 December 2026** · Keep 500 and 1,000 clients on hold, including local emulator tests. Check the [latest observation](#20-december-2026-local-observation) before selecting any workflow. No cloud load is authorised.

Prior 500-user emulator p95 3755ms exceeded proposed 1000ms target (docs/phase76-14-load-1000.md). Profile transaction contention, queueing, emulator overhead and request timing before attributing cause. Distinguish expected occupied-slot rejections from unexpected errors. New evaluator checks evidence only, never authorizes load. Test thresholds are synthetic examples, not owner-approved cloud limits.
Existing load-readiness.cjs rejects exact boustio-staging project ID; do not relax execution allowlist without independent review. Actual cloud load remains blocked by billing, stop, IAM and independent approval. Future approved tests should record p50/p95/p99, unexpected errors, integrity, recovery, duration and cost at staged concurrency. No production load or deployment.

## Review the complete load sequence offline

Use `evaluate(record)` for one stage. Use `evaluateRamp(records)` from `security/phase78-performance-evidence.cjs` to check the three stage records in execution order. Supply 100, 500 and 1,000 concurrent users with the same latency and error limits throughout. Preserve the original order. A missing stage calls for an incomplete report, even if a higher stage passed.

For three records, `verifiedUsers` lists the consecutive stages that met the supplied checks before the first failure. An unexpected record count returns an empty list. Review the underlying run IDs, environment, measured results and independent sign-off separately. Synthetic inputs only exercise the evaluator. Both functions always return `cloudAuthorized: false` and leave all seven gates open.

## Check the stop deadline at each stage

Use `evaluateRampWithStopDeadline(records, maxConfirmationMs)` for a review against a separately agreed [stop confirmation deadline](phase78-4-cloud-stop-verification.md#review-the-confirmation-deadline-offline). Pass a positive whole number of milliseconds from the plan. There is no default. A value in the submitted evidence cannot set or override the deadline.

1. Supply the 100, 500 and 1,000 user records in order. Each needs its own matching run ID and stop report with worker exits and a zero-activity observation. Both evaluation functions reject a repeated stop run ID at the first reuse, even if the report was copied. Reusing the 100-user shutdown at 1,000 users leaves only 100 and 500 verified.
2. Check the interval from the stop request to the observation of zero active workers and zero in-flight requests. Equality with the deadline is allowed. Earlier worker exits alone cannot establish when the last request finished.
3. Read `verifiedUsers` as the consecutive stages that passed the supplied checks. For example, a late observation at 500 users leaves only 100 verified. The evaluator stops before examining 1,000 users. A missing report also stops the review.

When comparing [separate worker inventories](phase78-4-cloud-stop-verification.md#compare-the-worker-inventory-on-samsung), supply `workerInventory` alongside `stopEvidence` at every stage. Either ramp review stops at a mismatched roster or a change in inventory coverage. Historical sequences without inventories can still be read but cannot establish roster completeness.

The original `evaluateRamp` can read historical summaries without a deadline. Its result cannot establish timely shutdown. Neither review starts a load test, grants spending permission or authorizes a release.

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

## Local comparison of booking lock reads

On 19 December 2026, three pairs of isolated runs compared [678bd78](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/678bd78c5e986fec0793d114cf0747854b743c38) with the batched adapter and transaction code in this revision. Node 24.22.3, Firebase Admin 13.10.0, Firebase Tools 14.27.0 and the Firestore emulator 1.19.8 ran locally. Each run started fresh loopback Auth and Firestore emulators with project `demo-boustio`. Each used the same [100-client fixture](../tests/phase76-12-load-100.test.cjs) with two contenders per slot. Every run accepted 50, explicitly rejected 50 occupied slots, reported zero unexpected outcomes and passed the appointment and receipt checks.

Rows follow execution order. All timings are milliseconds. Client peak was 100 in every run. Bridge peak is simultaneous HTTP requests being handled. Full receipt includes JSON parsing.

| Pair | Lock reads | Bridge peak | Bridge p95 | Full p50 | Full p95 | Full p99 |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 1 | Individual | 57 | 661.67 | 971.14 | 1365.61 | 1373.29 |
| 1 | Batched | 86 | 825.03 | 995.78 | 1212.32 | 1229.67 |
| 2 | Batched | 72 | 858.21 | 989.73 | 1252.58 | 2764.55 |
| 2 | Individual | 100 | 919.57 | 1260.08 | 1370.89 | 1373.05 |
| 3 | Individual | 84 | 1024.43 | 1305.10 | 1482.70 | 1490.41 |
| 3 | Batched | 65 | 650.95 | 845.33 | 1209.06 | 1213.34 |

Median full-receipt p95 fell from 1370.89 to 1212.32 ms (11.6%). Every p95 still exceeded the proposed 1000 ms target. Pair 2 shows a high batched p99. Bridge peaks varied, and these observations cannot establish causality, sustained capacity or production latency. Larger bursts were held back. Next measure transaction attempt counts and durations for slow requests before changing retry behaviour.

The adapter reads distinct locks together inside the existing transaction and checks the returned paths and business ownership before writes. Separate local emulator tests passed for receipt replay, cancellation, cross-owner denial, occupied moves, successful moves and stale revisions. The two offline tests cover overlapping lock sets and rejected results. All seven gates remain open.

## Transaction attempt profile

Three further 100-client bursts on the same local setup instrumented the [batched transaction code](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/264dfb5f59cada600f20aa6ef8d2b5f9f45b9083). Each burst returned 50 accepted bookings and 50 expected slot conflicts with zero unexpected outcomes. Each had 100 SDK transaction callbacks across 100 transactions. No callback was retried. The earlier 2764.55 ms full-receipt p99 did not recur in these samples. Its cause remains unknown.

| Run | Full receipt p95 | Full receipt p99 | Transaction p95 | Inside callbacks p95 | Outside callbacks p95 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1 | 1165.49 | 1170.50 | 894.49 | 771.18 | 212.66 |
| 2 | 1231.06 | 1235.53 | 550.07 | 446.79 | 172.51 |
| 3 | 1227.64 | 1229.14 | 724.59 | 640.25 | 232.18 |

All values are milliseconds. The test wrapper measures the SDK call and sums callback time within each transaction. The remaining time for that transaction can include commit, rollback and SDK scheduling. It is calculated before ranking samples. Each column has its own ranking. No transaction parameters changed. Recovery calls after the burst are excluded.

The one-second p95 target was missed even without retries. Next correlate client dispatch and receipt timing with server arrival and completion per request. Preserve aggregate-only reporting and keep the larger bursts on hold until the initial stage meets the proposed limit.

## Matched HTTP timings

Three local 100-client bursts used the batched adapter and the same emulator setup. The fixture now sends a temporary numeric index to match the client and bridge using one monotonic clock. It rejects missing, duplicate or inconsistent matches. Only aggregates are reported. Each run produced 50 accepted bookings, 50 confirmed slot conflicts, zero unexpected outcomes and zero transaction retries.

The five slowest full receipts in each burst are selected once. The last four columns are means for those same five requests in milliseconds. Dispatch starts immediately before fetch. Arrival is the local HTTP request event. Finish is the server response finish event. Receipt ends after JSON decoding.

| Run | Peak bridge requests | Full p95 ms | Dispatch to arrival | Arrival to finish | Finish to receipt | Total |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 62 | 1253.15 | 1155.69 | 103.72 | 2.11 | 1261.52 |
| 2 | 93 | 1255.61 | 562.17 | 702.83 | 10.54 | 1275.54 |
| 3 | 97 | 1204.55 | 879.25 | 328.71 | 1.49 | 1209.44 |

A separate diagnostic sent 100 simultaneous synthetic POSTs to a standalone loopback echo server in a fresh Node process per run. Its three full-response p95 values were 124.53, 124.08 and 124.79 ms. The echo used a different payload and no Firebase operations. Its timings cannot be subtracted from booking results.

The pre-arrival interval includes client scheduling, connection setup and server event dispatch. The local HTTP server shares the client event loop. The evidence cannot isolate those components. Test process separation next while retaining the same authentication, concurrency and receipt checks. All three runs missed the proposed one-second target. Larger bursts and any capacity claim remain on hold.

## Contention on existing connections

Local diagnostics used the 100-client fixture, the same emulator versions and fresh synthetic projects for each burst. The initial separate-process experiment on [78f35d1](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/78f35d19fbacb42f2ba8281d1c38f83104208a86) rejected one inconsistent timestamp sequence. A separate process may decode a receipt before the server reports its finish event. Three diagnostic runs measuring the call to end the response instead yielded full-receipt p95 of 1482.33, 1383.98 and 1352.83 ms. One transaction retried in the third run. Keep these results separate from the single-process comparison below.

For the single-process comparison a temporary test wrapper observed client dispatch, socket acceptance, request arrival, transaction callback counts and receipt decoding. Fresh runs used the regular client. For reuse, each of the 100 clients first sent a non-booking GET to a missing path on the ephemeral loopback bridge, checked HTTP 404, consumed the body and waited 100 ms after all responses. All 100 booking requests in each reuse run used connections established before dispatch. The warm-up is outside the timed interval. Each burst preserved all 50 accepted bookings and 50 explicit conflicts with zero unexpected outcomes.

| Local handler | Connections | Full receipt p95 by run (ms) | Transactions retried by run |
| --- | --- | --- | --- |
| Original | Fresh | 1055.58, 1470.85, 1383.78 | 0, 0, 0 |
| Original | Reused | 4514.75, 4737.76, 4672.88 | 34, 40, 38 |
| Scheduled | Fresh | 1277.46, 1427.81, 1530.55 | 0, 0, 0 |
| Scheduled | Reused | 1242.31, 1320.79, 1390.04 | 0, 0, 0 |

Before scheduling, every one of the five slowest receipts in each reused-connection burst involved a retry. In the fresh runs the five slowest requests waited an average of 923–1129 ms from dispatch until the server connection event. This interval includes process scheduling. Neither finding isolates a production bottleneck.

Median reused-connection p95 dropped 71.7%. Median fresh-connection p95 rose 3.2%. These small samples remain above the proposed one-second target. Do not extrapolate to larger loads.

The [emulator queue](../backend/isolated-slot-queue.cjs) briefly sequences create attempts at the same business, staff member, date and start time within one handler. It stops waiting after one second and bypasses scheduling when 1000 calls are pending. Each waiting request verifies identity again. Firestore retains all transaction, overlap, ownership and replay checks. Separate handlers and different start times cannot rely on this queue. The emulator regression exercises both a shared handler and independent handlers, checks exact record counts and replays each winner.

### Fresh connection control

A local diagnostic repeated the same emulator setup, synthetic sign-ins and 100 simultaneous requests against an unhandled loopback path. All responses were expected 404s. The three p95 readings were 94.39, 85.95 and 135.43 ms. The control omits server-side authentication, transaction work and normal receipt generation. Fresh connections alone did not reproduce the booking delay. Treat the observed connection event time as including scheduling under load. Do not subtract these values from the booking measurements. No higher-load run or release approval followed.

### Read the request and catalogue together

On 19 December 2026, compare [b2763f3](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/b2763f3639dbebb1039413285bfb9e27526e419a) with the customer creation change using the same 100-client fixture on fresh local Auth and Firestore emulators for each run. The handler reads the request and current catalogue together within one transaction attempt. It still checks the customer against that catalogue before reading the appointment. No catalogue is shared across businesses or attempts. Owner commands retain their original path.

| Run order | Request and catalogue | Bridge peak | Full receipt p50 ms | p95 ms | p99 ms |
| --- | --- | ---: | ---: | ---: | ---: |
| 1 | Separate | 69 | 892.95 | 1291.46 | 1296.91 |
| 2 | Together | 98 | 973.15 | 1220.21 | 1225.99 |
| 3 | Together | 57 | 907.23 | 1258.64 | 1263.11 |
| 4 | Separate | 100 | 941.06 | 1335.81 | 1338.25 |
| 5 | Separate | 72 | 1205.96 | 1601.09 | 1639.60 |
| 6 | Together | 91 | 930.44 | 1176.49 | 1207.18 |

All six runs peaked at 100 client requests, accepted 50 bookings and returned 50 slot conflicts each. No unexpected responses or transaction retries occurred. Receipt and appointment assertions passed. Median p95 fell 8.7% in this sample. Bridge concurrency varied and the first pair's p50 increased. All p95 values exceeded the proposed 1000 ms limit. Keep larger loads on hold. This measures a local emulator only.

### Read the appointment and its slot locks together

Following the previous three paired-read measurements on [312c7f8](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/312c7f8c20d64e19c94a810601418457ebd8def0), repeat the same fresh 100-client emulator fixture three times. For customer creation the handler now determines the lock keys from the trusted catalogue after authorization, then reads the appointment and those locks in a second batch. The adapter checks every result path and limits snapshot reuse to one transaction attempt. Replays return before these reads.

| Run | Bridge peak | Full receipt p50 ms | p95 ms | p99 ms | Accepted p95 ms | Conflict p95 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 50 | 821.93 | 1048.17 | 1063.74 | 827.77 | 1061.26 |
| 2 | 37 | 974.53 | 1300.19 | 1318.22 | 931.96 | 1317.42 |
| 3 | 79 | 789.38 | 999.21 | 1026.76 | 793.94 | 1004.71 |

Each run returned 50 accepted and 50 occupied with zero unexpected responses or transaction retries. Client peak was 100. Receipt and appointment assertions passed. The preceding three runs had accepted p95 values of 972.32, 907.23 and 912.63 ms and conflict p95 values of 1225.39, 1263.11 and 1203.95 ms. The overall median p95 changed from 1220.21 to 1048.17 ms. These consecutive samples were not interleaved and bridge concurrency differed. Two overall runs and all conflict groups still exceeded the proposed one-second threshold. Keep higher loads on hold.

### Reconcile every winning booking after the burst

The [post-burst comparison](../tests/booking-burst-integrity.cjs) uses the original customer and slot assignments. It checks each appointment and both receipts against the expected customer, business, appointment and request. It also checks both quarter-hour locks against their expected owner and path. Reconciliation happens after the timing window. A timing line alone cannot establish that the assertions passed.

On 19 December 2026 a fresh 100-client local run returned 50 accepted, 50 occupied and zero unexpected responses. It reconciled 50 visits, 50 stored receipts and 100 locks. Full receipt p50/p95/p99 were 1122.72/1442.01/1454.51 ms. Peak bridge concurrency was 37. The five slowest responses averaged 1351.26 ms before the bridge, 96.04 ms inside it and 2.40 ms after it. Scheduling contributes to these values. No transaction retried.

An earlier one-pair diagnostic compared the current handler with a temporary 16-request processing limit. Full receipt p95 was 1202.14 ms with the current handler and 1247.35 ms with the limit. There was no observed improvement, so the limit was discarded. No larger load was run. The 500 and 1000 fixtures now use the same checks. Only their syntax and synthetic per-business indexing have been checked for this change.

### Confirm recovery after a burst

After reconciliation, each fixture retries the first winning request. It compares the receipt and the complete appointment, request and lock collections for that business before and after replay. A new 15:00 visit must add one appointment, one matching receipt and two correct locks, leaving all earlier values unchanged. The two requests run sequentially after all burst timings have closed.

The local 100-client rehearsal returned 50 successes and 50 slot conflicts. All 50 visits, 50 receipts and 100 locks matched. Replay took 13.41 ms and the new booking took 26.62 ms. These are single samples. Full burst p50/p95/p99 were 902.91/1258.79/1261.30 ms. The 500 and 1000 fixtures passed syntax checks only for this change. Do not increase the load on the strength of the recovery results.

Two earlier temporary diagnostics on [aa40c0d](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/aa40c0dfaef17c499b20730552be6ebfffe24a69) matched each local client to its server arrival. For the five slowest receipts, the mean interval from request creation to the Node client send-headers event was 36.25 and 34.39 ms. From that event to the HTTP request handler it was 1093.13 and 1226.59 ms. On the second run the mean interval from the server connection event to the request handler was 15.58 ms. Client and server shared one process. These events cannot distinguish transport delay from host scheduling and do not measure staging latency. No request headers or records are included in this report.

### Measure the shared booking event loop

The loopback client and HTTP bridge share one Node process. The burst report now includes active and idle milliseconds and the fraction of time the event loop was active between attaching the observer and completing the client receipts. Setup, integrity checks and recovery requests are outside the sample. Utilization measures time outside the event provider's wait state. It cannot attribute CPU cost to a specific component.

A local 100-client check recorded 1067.35 ms active and 39.32 ms idle (96.45% utilization). Full receipt p50/p95/p99 were 818.70/1065.45/1086.45 ms. The 50 accepted requests had p95 847.35 ms and the 50 expected conflicts had p95 1085.99 ms. Reconciliation passed. Replay and the fresh booking took 16.56 and 38.67 ms respectively.

A separate experiment reused a London date formatter while reading the clock for each validation. It passed midnight and UK clock change checks. Six alternating batches of 1,000 sequential date validations each had median batch times of about 115 ms before and 11 ms after. The end-to-end comparison did not establish a gain.

| Local 100-client pair | Original p95 ms | Experiment p95 ms |
| --- | ---: | ---: |
| Original first | 797.86 | 1286.95 |
| Experiment first | 1048.37 | 1057.38 |
| Original first | 1327.31 | 1160.11 |

All six bursts passed the booking and recovery checks. The formatter experiment was discarded. Keep larger loads on hold. Compare a separate client process against this shared process using the same authenticated fixture and full receipt timing before drawing capacity conclusions.

### Separate client process diagnostic

A temporary local diagnostic based on [8064902](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/806490201d9bae6a4afafc17df2f1bb821a84733) ran the 100 authenticated synthetic requests from a child Node process. Both processes shared the host. The parent retained the HTTP bridge, Auth and Firestore emulator connections, transaction profiling, reconciliation and recovery. The client timed each request through receipt parsing using its own clock.

The first fixture used an incorrect ready-message assertion. After fixing that, the shared-clock decomposition rejected inconsistent timing across processes. Server finish events and client receipt parsing cannot be assumed to have the same ordering across processes. The completed diagnostic reported separate client and server distributions without subtracting timestamps between processes. The committed shared-process checks remain unchanged.

| Local measurement | Result |
| --- | ---: |
| Peak client requests in flight | 100 |
| Client event loop active | 22.92% |
| Bridge process event loop active | 95.04% |
| Client full receipt p50 / p95 / p99 (ms) | 835.57 / 1113.79 / 1122.78 |
| Bridge request to finish p95 (ms) | 685.63 |
| Transaction p95 (ms) | 615.68 |

All 50 successful visits, 50 receipts and 100 locks reconciled. The other 50 requests were expected conflicts. Replay took 15.44 ms and a fresh booking took 25.87 ms. One diagnostic cannot isolate a cause or establish capacity. The next useful comparison is server timing from authentication through transaction completion, retaining verification on every request. Keep the larger stages on hold.

### Time initial verification and queued rechecks

The 100-client fixture uses one synthetic identity per request. An initial diagnostic expected exactly 100 verifications and observed 105. The handler verifies identity again when a booking waits behind another request for the same slot. The observer now counts the first successful verification per expected user and measures subsequent checks separately. It delegates each call, including the revocation flag, to the original emulator verifier. Recovery runs after measurement stops. Only aggregate durations and counts are reported.

| Local run | Initial checks and p95 | Rechecks and p95 | Transaction p95 | Full receipt p95 |
| --- | --- | --- | --- | --- |
| Initial observer | 100 at 149.12 ms | 50 at 96.87 ms | 568.00 ms | 1041.49 ms |
| Final observer with unexpected identity check | 100 at 50.62 ms | None observed | 393.35 ms | 1020.58 ms |

Both runs reconciled 50 visits, 50 receipts and 100 locks and passed recovery. Peak bridge concurrency varied from 81 to 39. When the second request arrives after the first leaves the queue there is no wait. A null recheck distribution means no sample. The first verification remains compulsory. The percentiles describe different observations and cannot be added. Neither run clears the proposed latency threshold. Keep larger loads on hold.

### Compare test runner overhead at 100 clients

On [5ad29ed](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/5ad29eda06600a3f960554be9a2fa593d8b3ea39), four fresh local Auth and Firestore emulator runs used Node 24.22.3 and the same synthetic scenario, in the order below. The direct control ran the fixture body as an async function with app cleanup in finally and a 180-second process timeout. It omitted the Node test wrapper only. Keep the standard suite for regression evidence.

| Execution | Peak bridge requests | Dispatch to bridge p95 (ms) | Bridge p95 (ms) | Transaction p95 (ms) | Parsed receipt p95 (ms) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Direct | 98 | 423.77 | 707.67 | 610.08 | 958.48 |
| Test runner | 92 | 526.50 | 888.35 | 757.18 | 1238.56 |
| Test runner | 67 | 1207.57 | 720.85 | 602.39 | 1343.28 |
| Direct | 100 | 386.77 | 721.15 | 625.56 | 1082.22 |

Both direct samples were faster, but one still exceeded the proposed 1,000 ms limit. Four samples cannot establish causation. Each column has its own percentile ranking. Do not add the columns.

The observer now checks that each request's header time plus its receipt parsing interval matches the total within one millionth of a millisecond. A contradictory breakdown previously passed. With this check enabled, the standard fixture recorded parsed receipt p50/p95/p99 of 850.23/1296.99/1331.05 ms. For the same five slowest requests, dispatch to bridge averaged 1259.59 ms and bridge handling averaged 51.16 ms. This includes scheduling on a shared event loop. Investigate scheduling before changing transaction semantics.

All five runs produced 50 accepted bookings and 50 expected conflicts each, with zero unexpected outcomes. Each reconciled 50 visits, 50 receipts and 100 locks and passed replay and fresh booking recovery. Larger stages remain on hold. No cloud capacity or approval follows from these local results.

### Check CPU throttling during the 100-client burst

Four fresh local Auth and Firestore emulator runs used [e0fc0df](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/e0fc0dfa13330aa2618f07be6861c16df446a568) with Node 24.22.3, Java 21 and synthetic data only. The worker's CPU quota was 200,000 microseconds per 100,000 microsecond period. The two middle runs requested `JAVA_TOOL_OPTIONS=-XX:ActiveProcessorCount=1` for JVM sizing. The worker quota stayed the same.

| JVM option in run order | Peak bridge requests | Throttled periods / periods | Wall ms | Group CPU ms | Receipt p50 ms | p95 ms | p99 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Default | 33 | 11/12 | 1201.55 | 2399.57 | 788.85 | 1168.92 | 1186.75 |
| One processor requested | 42 | 11/12 | 1189.63 | 2347.19 | 952.49 | 1169.36 | 1171.39 |
| One processor requested | 50 | 10/11 | 1142.60 | 2271.52 | 894.26 | 1115.97 | 1123.56 |
| Default | 99 | 11/12 | 1230.76 | 2447.87 | 1087.81 | 1187.68 | 1208.50 |

To reproduce the measurement, sample the local cgroup v2 `cpu.stat` before `observeBurst` and after the 100 client promises settle in the [fixture](../tests/phase76-12-load-100.test.cjs). Record elapsed monotonic time and the changes in `nr_throttled`, `nr_periods` and `usage_usec`. Divide the usage change by 1,000 for group CPU milliseconds. The local observer left the requests, transaction path, receipt checks and recovery assertions unchanged. Group usage includes other processes sharing the quota. The counters cannot attribute the delay to any one component.

Every run reached 100 client requests in flight, accepted 50 bookings, returned 50 expected conflicts and had zero unexpected results. Reconciliation, replay and fresh booking recovery passed each time. The bridge handled fewer than 100 requests simultaneously in all four runs. All four p95 values exceeded the proposed 1,000 ms limit. Keep the default JVM settings. Profile client and handler CPU separately before attempting another scheduling change. Keep 500 and 1,000 on hold.

The previous table used the historical header percentiles under receipt labels. The corrected values above come from the saved `bookingBurst.fullReceipt` objects. The 100-client fixture now identifies the historical fields with `timingEnd` and prints the parsed receipt distribution beside them. Verify both against `bookingBurst.responseHeaders` and `bookingBurst.fullReceipt` in the same run.

### Separate client and server CPU

On [4752ee2](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/4752ee2f91161ccd9dab775e4dad2c7e0b4bc5cb), a temporary child process issued the same 100 loopback requests. The parent ran the bridge and Admin SDK. Each measured user plus system CPU with `process.cpuUsage` over the burst. The parent interval includes dispatch and receipt of the child results. Group CPU includes the emulators and other work. These columns overlap.

| Run | Peak bridge | Throttled periods | Client CPU ms | Parent CPU ms | Wall ms | Group CPU ms | Receipt p50 ms | p95 ms | p99 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| split2 | 100 | 9/12 | 239.01 | 755.80 | 1180.65 | 2305.59 | 834.23 | 1125.06 | 1129.54 |
| split3 | 92 | 12/14 | 348.72 | 823.28 | 1401.66 | 2783.94 | 1021.66 | 1315.91 | 1319.39 |
| split4 | 78 | 9/13 | 341.93 | 831.00 | 1288.83 | 2545.99 | 956.61 | 1191.06 | 1196.96 |

An earlier trial failed the single-process timing assertion and was excluded. For these three local diagnostics, match unique request indices and check header plus parsing time against total time on the client. Do not infer cross-process event ordering from response finish callbacks. No cross-process latency breakdown is claimed. The committed single-process fixture retains all timing assertions.

All three comparisons passed 50 accepts, 50 slot conflicts, reconciliation, replay and fresh booking recovery. Parent CPU was more than twice client CPU each time. That does not identify which server operation dominates. Profile the parent before changing the booking path. In the standard single-process regression, p95 was 1194.86 ms at headers and 1195.60 ms after parsing. The proposed 1000 ms target remains unmet.

### Compare first and subsequent 100-client bursts

On [7b13ab7](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/7b13ab7c1a12d6e1c41d6a0aa16a80d079c78f3a) the first booking burst missed the proposed 1,000 ms full receipt p95 in all three local starts. Four of six subsequent bursts were under the proposal. Keep first bursts in the assessment. Later success alone cannot support a capacity claim.

Each group started fresh loopback Auth and Firestore emulators for `demo-boustio`. The environment used two CPU cores of quota, Node 24.22.3, Java 21, firebase-tools 14.27.0 and firebase-admin 13.10.0. The sequence was the same in each group.

1. A ran the [100-client fixture](../tests/phase76-12-load-100.test.cjs) unchanged. Account creation and catalogue setup precede the timed burst.
2. B started a new Node test process against the same emulators. A temporary copy ran the same test body twice in sequence, with B and C suffixes on fixture emails to create distinct accounts.
3. C reused B's Node process and Admin SDK. All three bursts used separate HTTP bridges, businesses and customers. Each completed its recovery checks before the next began.

All times below are milliseconds. The first three columns after the run measure the full parsed receipt. Dispatch and transaction p95 are separate distributions and cannot be added. Bridge peak counts simultaneous requests observed at the server. All bursts reached 100 client requests in flight.

| Run | p50 | p95 | p99 | Dispatch to bridge p95 | Transaction p95 | Bridge peak | Retried transactions |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 A | 755.06 | 1126.85 | 1142.69 | 1050.58 | 379.93 | 46 | 0 |
| 1 B | 510.63 | 774.79 | 775.86 | 609.35 | 168.27 | 35 | 0 |
| 1 C | 551.53 | 877.65 | 887.75 | 754.58 | 123.88 | 18 | 0 |
| 2 A | 847.25 | 1175.56 | 1181.50 | 863.11 | 669.75 | 86 | 0 |
| 2 B | 766.69 | 1138.11 | 1158.76 | 1053.63 | 262.88 | 27 | 0 |
| 2 C | 558.08 | 903.70 | 910.28 | 853.61 | 159.39 | 26 | 0 |
| 3 A | 934.10 | 1320.03 | 1325.75 | 1194.50 | 544.27 | 63 | 0 |
| 3 B | 835.05 | 940.75 | 953.78 | 712.44 | 404.23 | 65 | 0 |
| 3 C | 615.26 | 1006.15 | 1013.56 | 636.65 | 243.86 | 49 | 0 |

Each burst produced 50 confirmed visits, 50 expected conflicts, zero unexpected results, 50 matching receipts and 100 locks. Original receipt replay and the additional recovery booking passed for every burst. Transaction p95 fell from A to C in every group. The fixed order also changes accumulated emulator state and scheduling, so these measurements cannot attribute the improvement to one process.

A separate first-burst diagnostic used a temporary first-in, first-out queue before authentication, with 12 handlers executing at once. All 100 requests retained their identity and transaction checks. Of them, 88 waited. Full receipt p50, p95 and p99 were 1140.42, 1623.03 and 1629.59 ms. Integrity and recovery passed. This single observation gives no reason to adopt the limit. The queue was discarded.

Keep 500 and 1,000 clients on hold. For the next diagnostic, separate the wait for a socket to be accepted from the wait between acceptance and the HTTP request callback on the same request. Keep first and subsequent bursts separate and retain the full receipt endpoint. No cloud traffic, spending or capacity approval.

### Match connections to the slowest booking receipts

The [timing observer](../tests/booking-burst-metrics.cjs) matches each first request to its socket's server-side connection event. It records only aggregate timings. If any of the slowest five percent used a previously handled socket, had no observed connection or connected before dispatch, `matched.slowestConnections` is null. A connection timestamp after its request invalidates the measurement. The observer detaches before recovery traffic.

The two local groups below used the [same A, B and C sequence](#compare-first-and-subsequent-100-client-bursts). Times are milliseconds. Receipt p95 covers all 100 requests. The remaining columns are means for the same five slowest parsed receipts and sum to the tail mean before rounding. Dispatch starts at the client. Connection is the Node server event, request is the HTTP callback, and finish is the response finish event. These timestamps include scheduling on the shared event loop.

| Run | Receipt p95 | Dispatch to connection | Connection to request | Request to finish | Finish to receipt | Tail mean |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 A | 1314.42 | 358.78 | 11.61 | 934.25 | 49.66 | 1354.31 |
| 1 B | 1117.64 | 1000.42 | 16.76 | 100.05 | 4.53 | 1121.76 |
| 1 C | 956.91 | 890.66 | 23.18 | 89.53 | 2.48 | 1005.85 |
| 2 A | 1505.50 | 1368.72 | 4.37 | 154.75 | 7.15 | 1534.99 |
| 2 B | 1052.55 | 884.18 | 14.86 | 144.57 | 24.30 | 1067.90 |
| 2 C | 927.91 | 865.03 | 2.62 | 58.47 | 2.70 | 928.82 |

All six bursts reached 100 client requests in flight and reconciled 50 visits, 50 receipts and 100 locks with 50 expected slot conflicts, zero unexpected outcomes and successful recovery. All 30 tail receipts had matched connections.

The connection-to-request interval averaged at most 23.18 ms in any group. Five bursts spent most of the tail interval before the connection event. In 1 A, request processing dominated instead. These observations cannot distinguish kernel connection timing from Node scheduling. Both first bursts and both subsequent fresh Node processes exceeded the proposed one-second p95. The two reused processes were below it. Keep larger stages on hold. A client-side connection event on the same clock would distinguish delay before connection establishment from delayed server observation.

### Compare client and server connection events

The [same 100-client sequence](#compare-first-and-subsequent-100-client-bursts) ran locally on [217b41c](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/217b41c20c9493bcf99270405bf77741b1d460ad) with two Node versions. The second matches the Node 22.24.0 version in the [readiness job](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50508324015/job/155846751769). The job itself did not run these bursts. Each version started fresh emulators for A, restarted only the Node fixture for B, and reused B's process for C. Keep the versions separate. One group each cannot establish a difference in runtime speed.

A temporary Node diagnostics subscriber timestamped `undici:client:connected` and `undici:client:sendHeaders` on the fixture's loopback port. The observer matched client and server socket endpoints in memory, then joined the request index to its parsed receipt. It required one pair of client events for every request, excluded later recovery traffic and retained only aggregate measurements. The send event marks the client callback, not arrival at the server. The server connection event can precede or follow it. The difference is signed.

In all six bursts, the server connection event followed the send event on 99 of 100 requests. Receipt p95 covers all 100. Other columns are means for the same five slowest receipts in milliseconds. Their component sum matches the last column before rounding.

| Node and run | Receipt p95 | Dispatch to client connection | Client connection to send | Send to server connection | Server connection to request | Request to finish | Finish to receipt | Tail mean |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 24.22.3 A | 1460.26 | 47.06 | 0.02 | 1228.83 | 34.84 | 158.54 | 10.07 | 1479.37 |
| 24.22.3 B | 1068.38 | 38.36 | 0.02 | 923.14 | 16.22 | 97.04 | 1.60 | 1076.38 |
| 24.22.3 C | 886.66 | 21.88 | 0.02 | 660.22 | 55.68 | 149.22 | 4.49 | 891.50 |
| 22.24.0 A | 1605.01 | 41.06 | 0.02 | 1447.73 | 2.50 | 142.84 | 5.45 | 1639.60 |
| 22.24.0 B | 1196.30 | 43.19 | 0.02 | 1039.36 | 2.05 | 107.75 | 4.73 | 1197.10 |
| 22.24.0 C | 851.59 | 26.15 | 0.01 | 784.09 | 9.21 | 34.06 | 1.95 | 855.48 |

Each burst reached 100 client requests in flight, accepted 50 visits and returned 50 expected conflicts. No unexpected outcomes. Each reconciled 50 visits, 50 receipts and 100 locks, recovered the original receipt and created one further booking.

The largest mean tail interval in all six bursts was between the send event and the server connection event. This includes socket queueing and shared runtime scheduling. It cannot isolate network latency or establish a production cause. Both A and B missed the proposed 1,000 ms p95 in each group. Both C runs were below it. Keep the original fixture and larger-stage hold. Revisit only with a specific change or a separately authorised representative environment. No load approval follows from these measurements.

### Separate dispatch order from booking outcome at 100 clients

The original [local fixture](../tests/phase76-12-load-100.test.cjs) dispatches one request for each of 50 slots before their competitors. Its default order stays unchanged. In a disposable loopback emulator run only, setting `BOUSTIO_BURST_ORDER=paired` dispatches indices 0, 50, 1, 51 and so on. Each pair shares one business, staff member and start time. The fixture still launches all 100 without waiting for any receipt. It preserves the user, request and receipt indices. `firstHalfAccepted` counts successes among the first 50 dispatches, irrespective of completion order.

Two initial Node 22.24.0 CPU profiles sampled the shared client and server during the original burst. The nearest gRPC or Firestore SDK package in the stack accounted for 179 of 724 samples and 181 of 601 samples. No single booking function dominated. Profiled runs include observer overhead and are excluded below.

A temporary harness used distinct synthetic identities in one process. After one original warm-up (receipt p95 1672.68 ms), it ran original, paired, paired, original. The last two rows are separate fresh emulator checks of the final fixture. All p95 values include receipt parsing and are in milliseconds.

| Run | Successes in first 50 | Queued identity rechecks | Peak bridge requests | Accepted p95 | Conflict p95 | Overall p95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Original 1 | 50 | 0 | 41 | 656.73 | 978.23 | 965.47 |
| Paired 1 | 25 | 50 | 24 | 1023.10 | 1063.02 | 1056.77 |
| Paired 2 | 25 | 50 | 29 | 916.04 | 953.24 | 936.18 |
| Original 2 | 50 | 0 | 22 | 463.33 | 770.72 | 765.99 |
| Original fresh | 50 | 0 | 50 | 922.83 | 1415.85 | 1414.96 |
| Paired fresh | 25 | 50 | 45 | 1310.10 | 1489.79 | 1487.10 |

Each row reached 100 client requests in flight, with 50 accepted bookings, 50 expected conflicts, zero unexpected responses and no transaction retries. All passed reconciliation, replay and fresh booking checks. Adjacent dispatch increased observed queue coverage here. Scheduling can vary. The timing gap between accepted and rejected requests in the original order cannot be attributed solely to conflict handling. Both fresh p95 results exceeded the proposed 1,000 ms target. Keep 500 and 1,000 on hold. No cloud load or release authorisation.

### Check same-slot requests after a timeout

In the isolated handler a one-second wait can expire before an earlier request finishes. The queue now tracks every active create for that slot. A timed-out request finishing first no longer hides an earlier active request. The next waiter resumes when the slot becomes idle or its own wait expires. The transaction still decides availability.

The [queue tests](../tests/phase78-slot-queue.test.cjs) cover both completion orders. The [handler regression](../tests/phase73-5-rescheduling.test.cjs) uses a synthetic clock and injected verification failures. A separate paired 100-client emulator run reached 100 in flight with 50 queued rechecks, 50 confirmed visits, 50 expected conflicts, zero unexpected outcomes and zero transaction retries. Reconciliation, replay and new-booking recovery passed. Receipt p50/p95/p99 were 1186.77/1649.86/1668.70 ms. This run did not establish a speed improvement or meet the proposed 1000 ms p95. Larger stages remain on hold.

### Verify recovery for every accepted booking

The [integrity check](../tests/booking-burst-integrity.cjs) now recreates each accepted customer's original command using the expected shop, owner of the receipt, visit ID, date and slot. It compares the stored replay fingerprint for every winner and the extra recovery booking. A correct acknowledgement alone could previously mask a missing or swapped fingerprint. [Fault fixtures](../tests/phase78-booking-integrity.test.cjs) cover both conditions. This check runs after timing collection and does not issue further requests.

One fresh paired run on 19 December 2026 used Node 22.24.0 and local Auth and Firestore emulators with the [snapshot correction](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/6b11012ab6feea1115bf8dd18b3d51032baca9cc) and the new reconciliation checks. The client reached 100 in flight. There were 50 accepted bookings, 50 expected slot conflicts, zero unexpected outcomes and no transaction retries. Reconciliation matched 50 appointments, 50 receipts and 100 locks. The original replay left state unchanged (17.28 ms) and a new booking added exactly one visit (47.82 ms).

Full receipts, measured through body consumption, took 1,013.32 / 1,262.70 / 1,296.40 ms at p50 / p95 / p99. The proposed p95 ceiling of 1,000 ms was missed. The shared event loop was 98.95% active and bridge concurrency peaked at 86. These figures do not isolate a cause or demonstrate a speed improvement. Keep 500 and 1,000 on hold. Do not increase traffic or relax checks to pass.

### 20 December 2026 local observation

Revision [b644549](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/b644549aaabb141a56f2df5f495bfd0fab8a4e5a), Node 22.24.0, Java 21, Firebase CLI 14.27.0, Admin SDK 13.10.0. Each case used fresh loopback Auth and Firestore emulators for demo-boustio, with two CPU cores available and client and server sharing a process. No cloud traffic was generated by the booking workload.

The 100-client test passed its integrity assertions and missed the proposed 1,000 ms receipt p95. Codex incorrectly sequenced the larger local tests using the exit code alone and overlooked the documented hold. The two additional runs below are recorded for accountability and excluded from gate qualification. The hold remains in effect. The root instructions now flag it before test selection.

| Local clients | Accepted / expected conflicts | Full receipt p95 (ms) | Mean dispatch to connection for slowest 5% (ms) | Mean full receipt for same group (ms) |
| ---: | ---: | ---: | ---: | ---: |
| 100 | 50 / 50 | 1550.54 | 1381.11 | 1555.49 |
| 500 (on hold) | 250 / 250 | 5306.77 | 5162.39 | 5348.74 |
| 1000 (on hold) | 500 / 500 | 9312.85 | 9429.77 | 9551.86 |

All three fixtures reconciled visits, receipts and locks, verified replay and fresh booking recovery, and reported zero unexpected responses and zero transaction retries. These timings include local socket and shared runtime scheduling. The five slowest receipts at 100 clients averaged 19.74 ms from connection to request, 151.31 ms in the bridge and 3.33 ms from finish to receipt. Most time elapsed before the connection event. This does not establish a production bottleneck. Keep cold and warm results separate and preserve complete receipt timing.

### Review the timing endpoint

Historical p95-only summaries remain readable. When reporting header timing, set `timingEnd` to `responseHeaders` and include `fullReceipt` with count, p50Ms, p95Ms and p99Ms from the same burst. The count needs to cover at least the reported concurrent users. A receipt percentile cannot be earlier than the corresponding header percentile. Both p95 readings must meet the limit. For `timingEnd` set to `fullReceipt`, any supplied receipt breakdown must agree with the top-level percentiles. Keep the endpoint and breakdown coverage consistent between stages. These offline checks cannot authorise load.
