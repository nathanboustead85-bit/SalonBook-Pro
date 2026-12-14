# Restricted booking writer verification

Status: BLOCKED pending independent effective IAM evidence. This document grants no permission and enables no service.

## Required evidence

- Identify the actual writer service account and deployed runtime identity in boustio-staging; it must differ from the calendar reader. Record project, database and identity, never credentials.
- Inspect effective permissions including inherited organization/folder/project grants, groups, conditional bindings and deny policies. Record the evaluation resource and timestamp. Missing or indeterminate evidence fails the gate.
- Calendar reader must not create, update or delete documents. Writer must not administer IAM, deploy services, manage users, access production or modify existing DEV records. Verify required authentication and transaction permissions against the actual runtime identity.
- Firestore Admin SDK bypasses security rules. Do not infer collection isolation from client rules or project-level IAM. Require a dedicated synthetic database or isolated project boundary and independently verify that non-synthetic resources are inaccessible. If this cannot be demonstrated, stop.
- Verify synthetic transaction create, duplicate replay, overlap rejection, foreign owner denial and unchanged unrelated records in isolated emulators. Do not perform live write probes under this plan.
- Review App Check, budget alerts, restricted invocation and rollback controls independently.

## Physical Samsung preparation

- Verify staging application ID uk.co.boustio.staging, staging Firebase registration and approved synthetic UID without exposing credentials.
- Keep connectivity disabled until all evidence is reviewed and conditional approval requirements are satisfied.
- Install only the separately identified staging APK; preserve DEV installation and original records.
- After separately authorized activation, verify one synthetic website booking appears exactly once in the Samsung calendar, including reconnect and duplicate submission behavior.
- Keep all seven launch gates open and production, payments, messaging and DEV migration disabled.

No cloud permissions or deployment changes are authorized by this checklist. Emulator success is not proof of effective cloud IAM.

## Firebase Support case 10480510

See the [read-only decision matrix and evidence register](firebase-case-10480510.md). The database introspection fallback is retired. Launch remains blocked pending independent verification.
