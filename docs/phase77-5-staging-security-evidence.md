# Phase 77.5 — staging identity evidence

2026-11-29. Evidence branch only; no deployment or cloud execution authorization.

## Verified results
- Run 46311818531: eight OIDC claims matched; STS exchange and dedicated service account impersonation succeeded.
- Run 46314163746: 13 selected project-level permissions returned no grants in each of boustio-staging and salonbook-pro-ad5ff.
- Run 46316990042, job 141516038872: repeated identity and permission checks passed; both default Firestore database metadata requests returned permission denial. Workflow commit 0c5b968c98d945dfe47637cf37ca883463db18dc.
- User-provided IAM console screenshots showed no matching project-level principal grants in either project. User reported restoring staging branch update protection.

## Limitations and mandatory gates
Project testIamPermissions is not exhaustive resource-level evidence; metadata denial does not establish document read/write denial. Policy Troubleshooter did not accept the attempted Firestore resource selection. Provider condition, inherited and resource-specific policies, effective document permissions, negative federation tests and independent review remain outstanding. No production records were requested by these workflows. No permanent key was created by these workflows. Do not grant data access, enable live features, deploy or run chargeable load tests on the basis of these results.

## Phase 77.6 proposed transition
Plan synthetic-only staging dataset, least-privilege resource access and independent isolation evidence. Keep protected production project salonbook-pro-ad5ff excluded from data operations. Require explicit approval before paid execution, maximum 1000 simulated concurrent users, and verified cost and performance gates. Preserve original DEV appointments and customer records. Identity workflow remains on its protected original branch; this evidence branch is not authorized to impersonate the staging account. Phase 77.5 identity milestone passed; full isolation gate remains open.
