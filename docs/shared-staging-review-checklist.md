# Staging reviewer checklist — 2026-12-01

Candidate: boustio-staging. Protected: salonbook-pro-ad5ff. All S1–S7 and launch G1–G7 remain open. Source: Phase 57.2 verification JSON, Phase 78.2 runtime evidence, shared staging read-only plan.

| Check | Existing evidence | Missing independent evidence |
|---|---|---|
| S1 project identity | Owner confirmation | Console project identity and resource inventory |
| S2 credential isolation | Historical tester permission and metadata denial | Effective inherited permissions and credential inventory |
| S3 IAM | Owner screenshots and restricted federation | Independent least privilege review |
| S4 rules | Reported deny-all rules and synthetic GET denial | Published revision, client rule tests and Storage inventory |
| S5 CI scope | Successful federation and combined negative test | Independent policy review and individual negative cases |
| S6 monitoring | GBP 10 planned ceiling | Audit logs, budget alert delivery and stop controls |
| S7 approval | None | Independent signed review and separately scoped owner approval |

First owner-assisted read-only step: open Firebase Console for boustio-staging, Project settings > General, confirm project ID and registered app inventory. Do not create apps or change settings. Redact personal account details and credentials. Subsequent review: IAM, published rules, Authentication, App Check, hosting/backend inventory and billing. No cloud changes or additional runtime probes authorized by this checklist.

Physical Samsung connectivity remains blocked. Do not enable network permissions or deploy. Existing DEV data must not be accessed or migrated.
