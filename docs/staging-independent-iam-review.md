# Independent staging IAM review

**21 December 2026 · [Owner verification applies across G1–G7](owner-verification.md).** Use this scope for the zero-cost owner review. Keep any separately required independent decisions distinct. No paid engagement is required.

Status: BLOCKED — independent evidence outstanding. This document is a review request, not approval or evidence of effective access.

## Observed evidence

GitHub Actions run [48259583975](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/48259583975): federation authentication, direct calendar identity inspection and function inventory succeeded. Project ancestry was denied; all seven project-level Policy Troubleshooter queries returned UNKNOWN_INFO. Do not interpret these as permission denials or grants.

## Reviewer instructions

Use an independently authorised cloud reviewer with existing appropriate read-only visibility. Do not expand the GitHub federation identity, impersonate runtime accounts, change IAM, deploy functions or access customer records for this review. If visibility is insufficient, report the limitation and leave the gate blocked.

Scope: project boustio-staging, database boustio-synthetic, region europe-west2. Record actual calendar reader, booking writer and separate verifier identities and effective inherited grants, conditions, group membership and deny policies. Verify database-specific access, reader write denial, writer permitted transaction operations and forbidden deletes, default database read/create/update/delete denial, verifier revocation lookup and invocation restrictions, key and impersonation restrictions, federation scope and negative cases, DEV/production isolation and published client rules. Use policy inspection and existing approved evidence; do not perform live mutations. Distinguish policy analysis from actual runtime tests. Missing runtime evidence remains outstanding.

## Evidence handoff

For each of the ten checks in staging-backend/physical-test-preflight.cjs, provide a dated evidence reference, scope, method, finding and limitations. Record reviewer identity, project, database, runtime identities and UTC observation timestamp. Do not include tokens, credentials or customer data. Owner approval must be separate from the independent review and explicitly tied to its reference. No status or activation flag may be changed on the basis of this document alone. All seven launch gates remain OPEN.
