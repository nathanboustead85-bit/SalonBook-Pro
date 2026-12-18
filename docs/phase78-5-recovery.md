# Phase 78.5 recovery rehearsal
Existing migration-backup validator checks trusted digest, schema and business scope; existing restore guard is preview-only and cannot authorize writes. New local synthetic serialization tests exercise those boundaries, not a real cloud restore.
Real recovery gate: independently approve isolated staging, select backup storage and retention, preserve trusted digest separately, export fictional records only, restore into a separate empty approved target, compare full record identities and relationships, verify isolation and failure atomicity, measure recovery time and data loss against approved targets. Rehearse rollback of an identified release with compatible schema and verify service health independently. Never restore over original DEV or production records. No actual cloud restore or deployment rollback performed; both gates remain open.

## Compare normalized synthetic exports offline

Use `compareRecoveredExport` in `sync/migration-recovery.cjs` with the existing rehearsal inputs followed by the normalized export string and its independently retained SHA-256 digest. Keep both source and target digests separate from the files. The check first runs the source rehearsal, then compares all customer and appointment fields by ID within each collection. Record order may differ. Missing, duplicated or changed records fail the comparison, including a visit reassigned to another existing customer.

The result covers only the two normalized collections. It cannot verify how an export was created, database isolation, restoration time, rollback or service health. It returns no records and authorizes no writes.
