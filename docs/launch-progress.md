# Boustio launch work

**20 December 2026 UTC · 0 of 7 closed · NO-GO.** [Decision register](../security/phase51-consolidated-gates.json) · [criteria](security/phase-51-consolidated-verification.md) · [technical handover](phase78-8-review-handover.md). The fourteen supporting checks feed these seven decisions. Keep independent review and launch authority separate.

## Evidence and outstanding work

| Gate | Completed evidence | Remaining verification |
| --- | --- | --- |
| G1 · IAM and isolation | Owner showed a matching private policy backup and a verified readback after removing only the staging App Engine default Editor grant. Owner and Token Creator bindings were preserved. Eight accounts showed zero user-managed keys. | Check post-change errors and affected workloads. Reconcile inherited grants, federation conditions individually, signing callers and targets and production denial. Preserve Token Creator pending separate approval. |
| G2 · Authentication | On 3 December synthetic sign-in and account cleanup passed in [4](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/47068405019), [5](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/47071077855) and [6](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/47075877218). Offline tests cover interrupted sessions. | Witness current staging verification, recovery expiry, switch, logout, revocation, private history clearing and rate limits. The old temporary tester grant expired. |
| G3 · Firestore | Run 6 showed one synthetic fixture owner read, denied foreign reads and writes, and unchanged snapshot. Local rule checksums are reproducible. | Capture published revisions and database scope per [rules guide](BOUSTIO-FIRESTORE-OWNER-CHECKS.md). Verify current tenant isolation and privileged runtime access separately. |
| G4 · App Check | Offline Gradle inventory checks distinguish runtime providers from constraints. | Verify registrations, provider restrictions, actual initialization, enforcement state, unsupported devices, monitoring and rollback. Keep enforcement unchanged. |
| G5 · Booking | Offline overlap, expiry, transaction retry and receipt recovery tests passed. | Verify physical device recovery and witnessed synthetic concurrent bookings, replay, cancellation and rescheduling on a matched candidate. |
| G6 · Payments and messaging | Offline checks cover disabled routes, quotas, replay and media limits. Static hosting reports services disabled. | Verify tenant separation, retention, abuse handling and disabled deployment state. Review [payment boundaries](BOUSTIO-PAYMENT-ARCHITECTURE.md) before any separate activation decision. |
| G7 · Operations | Offline stop, SQLite restore, release rollback and performance evidence checks passed. | Independently verify release controls, key retirement, audit delivery, budget alerts, recovery objectives, worker exits, restore and rollback. Pilot consent and release approval remain outstanding. |

### Scope corrections

The owner reported four Android activities during 15–17 December. DEV 11.13 does not establish the installed Firebase target. The staging preview showed a disabled connection and the hosted page was a static check. Exclude the Android observations from confirmed staging coverage. The [closed signing audit](firebase-case-10480510.md) found zero visible events. The historical Auth runs preceded that window. Neither missing activity metrics nor the empty pre-change log query proves that a permission is unused. The [IAM review](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49403484392) remained inconclusive despite twelve matching owner policy-context checks. No live rollback was tested.

## One checklist for the next available session

- [ ] **Owner with cloud access** · Check the existing staging audit timestamp and any subsequent permission denials affecting the default App Engine account. Record redacted service, time, outcome and coverage. Preserve the backup privately. Do not repeat the removal.
- [ ] **Cloud reviewer** · Capture scoped IAM, federation, production denial, signing attribution, published rules and App Check evidence for one identified revision. Record missing visibility explicitly. No real customer reads.
- [ ] **Samsung owner** · Only on an approved disposable test build with verified staging target, record version and redacted outcomes for account changes, session loss, offline calendar, reconnect and recovery. Leave DEV and its two appointments untouched. No credentials or debug tokens.
- [ ] **Independent witnesses** · Coordinate one approved synthetic session for G2–G6 and G7 stop, restore, audit and alert evidence. Record date, revision, expected and observed outcomes, retests and reviewer decisions per gate. Keep any expenditure, connected changes, pilot and production approval separate.

## Verification log and next work

- 20 December · [69516d1](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/69516d11590aa368ee676797f3c210b87616a745) · Reproduced integration readiness locally with Node 22.24.0. All 329 tests passed and the owner summary generated. The first sandbox blocked loopback and subprocesses. The retry used the unchanged suite with those capabilities. Offline only.
- Next inspect evidence quality across the seven gates and verify the resulting revision in GitHub. Prioritise concrete failures over further status reports.
