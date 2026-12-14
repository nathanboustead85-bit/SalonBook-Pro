# Firebase Token Creator dependency review

Inspected google-sdk-dependencies.cjs, google-identity-adapter.cjs, identity-runtime.cjs, staging-auth-adapter.cjs, index.cjs and booking-verifier.cjs. index explicitly assigns dedicated calendar, writer and verifier service accounts. Firebase verifier calls verifyIdToken(token,true), not createCustomToken. Google SDK internal transport uses getIdTokenClient and fetchIdToken; runtime identity and audience are checked. No explicit default Firebase Admin SDK service account impersonation or custom-token signing is present in these inspected files. Runtime activation remains hard-disabled.

This is a limited source review, not proof that the project-wide Token Creator grant is unnecessary. Other workloads, Firebase managed functionality, ADC selection, and internal Google ID-token minting requirements need independent review. Do not remove the grant based on this evidence. Inventory deployed workloads and their service accounts, inspect relevant token signing dependencies and audit evidence, and assess a resource-scoped alternative with Firebase support or an independent IAM reviewer. Any policy change requires separate owner approval, rollback plan and isolated regression verification. No cloud changes, deployment, live mutations or gate closure authorized.

## Owner workload inventory, 2026-12-10
Cloud Shell `gcloud functions list --project=boustio-staging` returned Listed 0 items. `gcloud run services list --project=boustio-staging` returned SERVICE_DISABLED for run.googleapis.com; owner declined activation. Cloud Run inventory is therefore unknown, not zero. Neither result establishes absence of other workloads or managed Firebase dependencies.

## Proposed remediation and verification (not authorized for execution)
1. Obtain independent review of the unconditional project-level Firebase Admin SDK Token Creator grant, including managed Firebase dependencies and audit evidence. Inventory remaining enabled workload services without enabling APIs.
2. If signing is required, evaluate a narrowly scoped grant on the actual signing service account rather than a project-wide grant; if unnecessary, evaluate removal. Retain existing policy until dependencies and rollback are approved. Do not grant writer impersonation to additional principals.
3. Before any separately approved change, capture authoritative policy and rollback details, establish baseline authentication and token-signing behavior, and validate isolated emulator regressions for booking, duplicate protection, cancellation, calendar visibility and revoked sessions. Emulator tests cannot prove cloud IAM enforcement.
4. After separately approved remediation, independently verify effective impersonation and database permissions, including default database write denial, using supported non-mutating analysis where possible. HTTP 501 is not a pass. Require explicit approval before any synthetic cloud transaction. Keep activation disabled and all seven launch gates open.

## Firebase Support case 10480510

See the [audit procedure, dependency assessment and conditional rollback plan](../docs/firebase-case-10480510.md). Resource-level scoping is recommended. No target account has been established by observed signing evidence and no IAM change is approved.
