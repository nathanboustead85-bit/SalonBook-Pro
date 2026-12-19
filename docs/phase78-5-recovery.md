# Phase 78.5 recovery rehearsal
Existing migration-backup validator checks trusted digest, schema and business scope; existing restore guard is preview-only and cannot authorize writes. New local synthetic serialization tests exercise those boundaries, not a real cloud restore.
Real recovery gate: independently approve isolated staging, select backup storage and retention, preserve trusted digest separately, export fictional records only, restore into a separate empty approved target, compare full record identities and relationships, verify isolation and failure atomicity, measure recovery time and data loss against approved targets. Rehearse rollback of an identified release with compatible schema and verify service health independently. Never restore over original DEV or production records. No actual cloud restore or deployment rollback performed; both gates remain open.

## Compare normalized synthetic exports offline

Use `compareRecoveredExport` in `sync/migration-recovery.cjs` with the existing rehearsal inputs followed by the normalized export string and its independently retained SHA-256 digest. Keep both source and target digests separate from the files. The check first runs the source rehearsal, then compares all customer and appointment fields by ID within each collection. Record order may differ. Missing, duplicated or changed records fail the comparison, including a visit reassigned to another existing customer.

In the readiness job, find “matching recovery exports cannot confirm a visit with a contradictory booked duration”. The synthetic source and target both describe the same shortened visit. The rehearsal must reject it because the confirmed appointment's recorded duration disagrees with its interval. A valid 17-minute appointment still reserves the final partial slot. Older records without a duration retain their interval checks. Their original duration cannot be established from the interval alone.

The result covers only the two normalized collections. It cannot verify how an export was created, database isolation, restoration time, rollback or service health. It returns no records and authorizes no writes.

## Reopen a disposable local recovery target

The [SQLite rehearsal](../tests/phase78-5-recovery-sqlite.test.cjs) creates a fresh temporary database for each test and discards it afterwards. Only the test writes to it. The recovery comparator remains read-only. The test does not accept input files or database connections.

1. In the readiness job, find “interrupted synthetic recovery”. A second connection sees no data while two fictional customers and one visit are uncommitted. Closing the writer before commit leaves the database empty. A retry restores both customers and both visits. A fresh reader reconciles the reordered export and an occupied target refuses a repeat.
2. Find “reassigned visit”. Changing the link to another valid customer leaves the counts intact. The comparator rejects the change before commit. Reopening confirms neither collection was retained.
3. Record the revision and both outcomes separately from any staging result. This exercises SQLite transaction boundaries on orderly connection close. It cannot establish process crash recovery, cloud restore behaviour, backup retention, recovery time or data loss targets.

## Check writer exit before and after commit on Samsung

1. Open the **Boustio integration readiness** run for the revision being reviewed. Select **offline** and expand the offline safeguards step.
2. Find “writer exit before commit”. The child inserts all four fictional rows inside one transaction and exits before COMMIT without closing the database. The test checks that a rollback journal exists. Reopening shows zero saved records. One retry succeeds and a second attempt refuses to overwrite it.
3. Find “writer exit immediately after commit”. The child commits and exits without returning a receipt. The journal is gone. On reopening, the normalized export must match both customers, both visits and their relationships. Another attempt must refuse replacement and leave the saved export identical.
4. Record the revision, job link and each outcome separately. Both tests use disposable SQLite files. Neither test simulates power loss, proves cloud recovery or grants restoration authority.

## Compare recovery time and recovery point on Samsung

1. In the readiness job, find “recovery objectives accept equality”, “late health and stale recovery point” and “recovery evidence requires a visible run ID”. Record each result privately with the revision and job link. These are synthetic tests only.
2. For a separately approved exercise, keep the advance plan separate from the observations. Both documents need a distinct `reference`, the same visible `runId` without whitespace, control or formatting characters, `environment` set to `staging`, `projectId` set to `boustio-staging` and `syntheticOnly` set to true.
3. The plan supplies `recordedAt` before the interruption and the agreed limits `maxRecoveryMs` and `maxDataLossMs`. Both use nonnegative whole milliseconds. No target is assumed. The report supplies `reviewer`, `interruptedAt`, `recoveryPointAt` and `observedAt`. Include explicit time zones.
4. Use the latest source point demonstrably included in the recovered data for `recoveryPointAt`. The interval from that point to interruption measures potential data loss in time. The interval from interruption to `observedAt` measures time until both the restored export and healthy service are confirmed. Retain the underlying comparisons and health results before recording `exportMatched` and `serviceHealthy`.
5. [reviewRecoveryObjectives(report, plan)](../security/phase78-evidence.cjs) accepts equality and identifies each exceeded limit separately. It compares supplied records only. It cannot establish clock accuracy, provenance, actual lost records or approval. Retain the full export comparison, isolated target evidence and rollback observations separately. No restoration or deployment is authorized.

## Check appointment duration and storage identity on Samsung

1. Open the reviewed commit's **Boustio integration readiness** run and expand the **offline** test output. Find “matched historical exports reject a contradictory booked duration”. The same wrong value in both snapshots must fail. Completed and cancelled visits can still overlap active visits, start off the booking grid and omit duration. A recorded duration must equal the normalized interval.
2. Find “reopening catches a misplaced appointment key”. A fictional visit was stored under a different database key with its payload unchanged. The reader must detect the discrepancy.
3. Find “reopening cannot hide an unexpected collection”. This disposable target expects only customers and appointments. An extra collection must stop comparison. Both damaged targets remain occupied and refuse a repeat restore.
4. Find “reopened SQLite rows preserve conflicting fields and fractional minutes”. One stored visit has two different customer links. Another has a fractional start minute that rounds to the original time when parsed. Both comparisons must fail and neither target may be overwritten.
5. Record all four results, revision and job link privately. These SQLite checks apply only to the local two-collection fixture. They do not establish database integrity for other storage systems or authorize any restore.

## Check backup preview counts on Samsung

1. Open the reviewed revision's **Boustio integration readiness** job. Find “backup preview distinguishes missing local data from a verified empty list”.
2. In the synthetic example, two local bookings and zero cloud bookings must appear as separate counts. An explicit empty services list must show zero. A missing or malformed local collection must stop the entire preview.
3. Record the job link and result privately. The reference policy is offline and preview-only. Leave the installed app, backups and appointments untouched.

## Check separate SQLite backups on Samsung

1. Open **Boustio integration readiness** for the reviewed revision. In **offline** find “a separate SQLite restore detects a booking committed after the backup”.
2. Check that the test passed. The two-customer fixture takes one image before the third appointment and one after. Both images pass the database integrity check. Only the newer image matches all three committed visits. The earlier target refuses replacement. A truncated image fails before a destination exists.
3. Find “SQLite only, fresh image through export comparison” and record the microseconds with the job link. The monotonic timer covers checking the image digest, copying to a new path, checking the copy, opening it read-only, checking SQLite integrity, reading the records and comparing the full export. It excludes snapshot creation and the later checks that the source and images remain unchanged.

The fixture creates all files in a disposable directory. One omitted booking is a known synthetic difference. The timing cannot establish service recovery time or an acceptable data loss window. No approved cloud target, real outage or service health check is involved.

## Check a reschedule in the SQLite write-ahead log on Samsung

1. Open [integration readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/workflows/boustio-integration-readiness.yml?query=branch%3Aboustio-release-integration) at the revision under review. Select **offline** and find “SQLite WAL snapshot keeps a committed reschedule”.
2. Check the [fixture](../tests/phase78-5-recovery-sqlite.test.cjs). Both copies pass SQLite integrity checks and contain two appointments. The main file alone still has the 09:00 visit. It must fail comparison against the committed 10:00 reschedule.
3. Confirm the separate SQLite snapshot includes the 10:00 visit and excludes the cancellation still in progress. After rollback the source must match that snapshot. A replacement attempt must leave the snapshot unchanged.
4. Record the revision and job link privately. This checks a disposable local database only. Leave the installed app and its backups untouched.
