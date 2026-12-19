# Phase 78.5 recovery rehearsal
Existing migration-backup validator checks trusted digest, schema and business scope; existing restore guard is preview-only and cannot authorize writes. New local synthetic serialization tests exercise those boundaries, not a real cloud restore.
Real recovery gate: independently approve isolated staging, select backup storage and retention, preserve trusted digest separately, export fictional records only, restore into a separate empty approved target, compare full record identities and relationships, verify isolation and failure atomicity, measure recovery time and data loss against approved targets. Rehearse rollback of an identified release with compatible schema and verify service health independently. Never restore over original DEV or production records. No actual cloud restore or deployment rollback performed; both gates remain open.

## Compare normalized synthetic exports offline

Use `compareRecoveredExport` in `sync/migration-recovery.cjs` with the existing rehearsal inputs followed by the normalized export string and its independently retained SHA-256 digest. Keep both source and target digests separate from the files. The check first runs the source rehearsal, then compares all customer and appointment fields by ID within each collection. Record order may differ. Missing, duplicated or changed records fail the comparison, including a visit reassigned to another existing customer.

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
