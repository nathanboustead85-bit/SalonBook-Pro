# Shared booking staging discovery — 2026-12-01

Candidate project: boustio-staging (owner-confirmed in Phase 78.2). Protected Android project: salonbook-pro-ad5ff. Emulator: demo-boustio-backend. Reported default hosting domains: boustio-staging.web.app and boustio-staging.firebaseapp.com; neither is an approved booking API endpoint.

Sources: docs/phase78-2-staging-runtime-evidence.md; docs/security/phase-51-staging-observations-2026-11-22.md; security/phase504-staging-approval.json; docs/launch-staging-budget-approval.md.
Historical evidence records successful federation, combined unauthorized identity rejection, metadata denial and staging synthetic fixture GET denial (run 46483917845). Owner confirmed fixture placement. Independent IAM and fixture verification remain open. Older Phase 50.4 approval record predates project creation and is not current cloud inventory or authorization.

Read-only review sequence:
1. Independent reviewer confirms exact staging project identity, billing status, registered apps and hosting inventory using existing authorized console access.
2. Review effective IAM including inherited roles, service identities, key inventories and federation conditions. Do not grant privileges or alter conditions to pass checks.
3. Inspect published Firestore rules revision, auth providers, authorized domains, App Check status, backend inventory and audit logging. Distinguish client rules from privileged IAM.
4. Review historical runtime logs and synthetic fixture placement evidence. Any additional cloud probes require separately scoped approval; no production document access or writes.
5. Record unresolved session expiry/revocation, booking runtime, monitoring, budget alerts and independent approval. Existing GBP 10 planned test ceiling is not authorization to enable billing or deploy.
6. Only after independent review and separate owner authorization consider a staging-only HTTPS backend design and network-enabled test variant.

No cloud calls, deployment, billing changes, permission changes, or app configuration activation performed by this discovery. Keep shared-staging-environment.json unapproved; all seven launch gates remain open. Preserve original DEV data and disable all live features.
