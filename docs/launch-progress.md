# Boustio launch work

**20 December 2026 UTC · 0 of 7 closed · NO-GO.** [Decision register](../security/phase51-consolidated-gates.json) · [criteria](security/phase-51-consolidated-verification.md) · [technical handover](phase78-8-review-handover.md). The fourteen supporting checks feed these seven decisions. Keep independent review and launch authority separate.

## Evidence and outstanding work

| Gate | Completed evidence | Remaining verification |
| --- | --- | --- |
| G1 · IAM and isolation | Owner showed a matching private policy backup and a verified readback after removing only the staging App Engine default Editor grant. Owner and Token Creator bindings were preserved. Eight accounts showed zero user-managed keys. [Protected staging read](#first-protected-staging-read) passed. | Check post-change errors and affected workloads. Reconcile inherited grants, federation conditions individually, signing callers and targets and production denial. Preserve Token Creator pending separate approval. |
| G2 · Authentication | On 3 December synthetic sign-in and account cleanup passed in [4](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/47068405019), [5](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/47071077855) and [6](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/47075877218). Offline tests cover interrupted sessions. | Witness current staging verification, recovery expiry, switch, logout, revocation, private history clearing and rate limits. The old temporary tester grant expired. |
| G3 · Firestore | Run 6 showed one synthetic fixture owner read, denied foreign reads and writes, and unchanged snapshot. Protected read matched published synthetic deny-all rules. | Refresh the default database and capture release identifiers and times per [rules guide](BOUSTIO-FIRESTORE-OWNER-CHECKS.md). Verify current tenant isolation and privileged runtime access separately. |
| G4 · App Check | Protected read confirmed Authentication and Firestore unenforced. Owner observed web registration and no Android provider shown. Six Android dependency reports showed neither debug nor Play Integrity. | Confirm the proposed build and UTC capture time, provider restrictions, actual initialization, enforcement state, unsupported devices, monitoring and rollback. Keep enforcement unchanged. |
| G5 · Booking | Offline overlap, expiry, transaction retry and receipt recovery tests passed. | [Latency hold](phase78-7-performance.md#20-december-2026-local-observation) applies at 500 and 1,000 clients. Verify physical device recovery and witnessed synthetic concurrent bookings, replay, cancellation and rescheduling on a matched candidate. |
| G6 · Payments and messaging | Offline checks cover disabled routes, quotas, replay and media limits. Static hosting reports services disabled. | Verify tenant separation, retention, abuse handling and disabled deployment state. Review [payment boundaries](BOUSTIO-PAYMENT-ARCHITECTURE.md) before any separate activation decision. |
| G7 · Operations | Offline stop, SQLite restore, release rollback and performance evidence checks passed. | Independently verify release controls, key retirement, audit delivery, budget alerts, recovery objectives, worker exits, restore and rollback. Pilot consent and release approval remain outstanding. |

### G1 GitHub staging role

Owner console observations reviewed on 20 December 2026 at revision `9abd59e`. Capture time in UTC unverified. The staging GitHub environment principal showed the custom Boustio Staging IAM Inspector role. The displayed role definition (`BoustioStagingIamInspector`, Alpha) contained only `cloudfunctions.functions.list` and `resourcemanager.projects.getIamPolicy`. This supports function inventory and direct project policy inspection. The role itself grants no log viewing or published Firebase rules access. Other grants and effective inherited access remain unverified. Keep the federation identity unchanged and follow the [independent review](staging-independent-iam-review.md). G1 remains open.

### Separate staging reviewer setup

**20 December 2026 · Owner Cloud Shell evidence · Direct binding verified · Initial setup before federation.** The first attempt on `3606b1d` stopped during role creation or readback. The corrected [setup script](https://github.com/nathanboustead85-bit/SalonBook-Pro/blob/1a88a8721673f0904c32ed9f473c9573bc87ead2/tools/staging_reviewer.py) passed checksum verification and found no matching account, role or binding before creation. The exact capture time in UTC is unknown.

The owner ran the corrected script against `boustio-staging` (1035453677284). It verified the new `boustio-review-reader` service account and direct `BoustioReviewMetadata` binding, zero user-managed keys, no direct grants on the service account and unchanged other project bindings, including GitHub. Do not rerun provisioning.

The role lists functions, reads project IAM policy, reads Firebase Rules releases and rulesets and gets App Check service settings. It includes no raw logging, customer record or write permissions. The result covers configuration only. Effective inherited access and actual use remain unverified. Leave the GitHub identity unchanged. The owner subsequently authorised a separate keyless review connection. See the keyless review preflight below. G1 remains open.

### Keyless review preflight

20 December 2026 · Owner Cloud Shell verified the [revised inventory](../tools/reviewer_scope.py) at f2cb31d. The project matched by ID and had no folder or organisation parent. The previous numeric-only comparison was too restrictive. The reader retained its six permissions and had no direct caller bindings or user-managed keys. Three unconditional project roles with account authority each had one member. These were Owner, Service Account Token Creator and a Cloud Functions service role. Counts alone cannot identify the principals or prove effective access. No grant was made during the inspection.

The [connection installer](../tools/connect_reviewer.py) compares the owner to the active Cloud Shell user, Token Creator to the documented staging Firebase Admin SDK identity and Cloud Functions to the [Google service agent](https://docs.cloud.google.com/iam/docs/service-agents#google-cloud-functions-service-agent). It rechecks grants, admin keys and direct callers and stops on unresolved membership. Existing project-wide Token Creator may allow impersonation of the reader. Its retention, actual use, resource-specific grants, deny policies and external access still require independent review. Leave this grant and existing GitHub trust unchanged.

GitHub reported required reviewers, no administrator bypass and the integration branch allowed. The branch was unprotected. The [request workflow](../.github/workflows/staging-metadata-request.yml) calls a [fixed reader revision](https://github.com/nathanboustead85-bit/SalonBook-Pro/blob/0c9dcf4888cced0a644911a0312e2d44df6896a9/.github/workflows/staging-metadata-reader.yml) with no checkout or caller inputs. The [trust plan](../tools/reviewer_trust_plan.json) requires a separate single-provider pool, the default Google provider audience restriction, GitHub issuer, repository and owner IDs, branch, environment, push event, caller path, GitHub-hosted runner and immutable workflow. The only new binding targets the reader and the exact review subject. Do not reuse an existing pool or add another provider.

**Owner evidence · 5d100f7.** The previous installer stopped before any write. The diagnostic matched Functions, Token Creator and Owner. It reported one unconditional Firebase Management Service Agent binding to the exact staging Firebase agent. Google's [service agent directory](https://docs.cloud.google.com/iam/docs/service-agents#firebase-management-service-agent) identifies this principal and the [role reference](https://docs.cloud.google.com/iam/docs/roles-permissions/firebase#firebase.managementServiceAgent) includes `resourcemanager.projects.setIamPolicy`. This existing policy editor remains privileged. The corrected installer requires this precise binding and rejects any of the monitored account-use permissions on that role, extra editors, different members or conditions. No agent role is granted, removed or changed. The observation does not establish the absence of other effective access.

**20 December 2026 · Owner Cloud Shell verified federation configuration.** The [installer](https://github.com/nathanboustead85-bit/SalonBook-Pro/blob/306a5be027593a3718a901c5433315090bdfeae2/tools/connect_reviewer.py) matched all four expected project authorities. The owner’s terminal reported successful verification of the dedicated provider and restricted reader binding, with project bindings unchanged. Do not repeat provisioning. Exact capture time unknown. Future review requests remain subject to GitHub environment approval.

### First protected staging read

**20 December 2026, 21:35:04 UTC · Passed.** GitHub [run 50682787729](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50682787729/job/156391944927) at [5b79326](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/5b793268f843f17603969f5caa45de80093c1a63) initially waited for the required staging review. After approval, Google authentication, metadata checks and cleanup succeeded for the pinned reader on `boustio-staging`.

- G1 · Direct reader binding matched. The Cloud Functions v2 list returned zero functions. This confirms the approved path works. Independent effective-access review, excluded federation contexts and production isolation remain open.
- G3 · Published `boustio-synthetic` rules SHA-256 was `ecf30f940747dcc3c5ba4993093e9a11ac9fc5df7e14b2a1512d2446923d84eb`. The value matches the [deny-all fixture](../tests/phase78-firestore-evidence.test.cjs) for client reads and writes. The job emits a checksum and comparison was performed separately. This run did not test client operations, server access, the default database, or report release timestamps.
- G4 · Firestore and Authentication both returned the expected `UNENFORCED` state. Device attestation and provider behaviour remain unverified.
- Recheck · All three offline rules evidence tests and twelve reviewer tooling tests passed. No deployment, customer data access or launch approval.

### Scope corrections

The owner reported four Android activities during 15–17 December. DEV 11.13 does not establish the installed Firebase target. The staging preview showed a disabled connection and the hosted page was a static check. Exclude the Android observations from confirmed staging coverage. The [closed signing audit](firebase-case-10480510.md) found zero visible events. The historical Auth runs preceded that window. Neither missing activity metrics nor the empty pre-change log query proves that a permission is unused. The [IAM review](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49403484392) remained inconclusive despite twelve matching owner policy-context checks. No live rollback was tested.

## One checklist for the next available session

- [ ] **Owner with cloud access** · The removal time is recorded. Check [subsequent permission denials](#g1-post-change-log-review) and workload health. Record redacted service, time, outcome and coverage. Preserve the backup privately. Do not repeat the removal.
- [ ] **Cloud reviewer** · Verify the new reader’s effective permissions and who can impersonate it, including project and inherited grants. Capture scoped IAM, federation, production denial, signing attribution, published rules and App Check evidence for one identified revision. Record missing visibility explicitly. No real customer reads.
- [ ] **Samsung owner** · Only on an approved disposable test build with verified staging target, record version and redacted outcomes for account changes, session loss, offline calendar, reconnect and recovery. Leave DEV and its two appointments untouched. No credentials or debug tokens.
- [ ] **Independent witnesses** · Coordinate one approved synthetic session for G2–G6 and G7 stop, restore, audit and alert evidence. Record date, revision, expected and observed outcomes, retests and reviewer decisions per gate. Keep any expenditure, connected changes, pilot and production approval separate.

## Verification log and next work

- 20 December · [69516d1](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/69516d11590aa368ee676797f3c210b87616a745) · Reproduced integration readiness locally with Node 22.24.0. All 329 tests passed and the owner summary generated. The first sandbox blocked loopback and subprocesses. The retry used the unchanged suite with those capabilities. Offline only.
- 20 December · [fa25d65](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/fa25d65ebeb002551d4cb35f7b29ab3f7fef48ec) · Standing instructions and this record added on the integration branch. Default branch unchanged.
- 20 December · [5e62bee](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/5e62beeb564c9f507a17cf8b52eefd4b33a0d735) · [337 tests passed, zero skipped][integration]. Tested ambiguous reports, missing calendar fields, invalid Unicode, delayed revocation and message retries. [Provider inventory][inventory], [messaging core][core], [isolated transactions][transactions], [writer preparation][writer], [shared readiness][shared], [disabled backend including Android SDK emulator][disabled] and [hosting browser tests][browser] passed. The [Android workflow][android] passed the network build, native checks and Android emulator. GitHub verified the isolated package and signature, uploaded the signed TEST APK and completed temporary signing material cleanup. This does not establish a staging target or physical Samsung behaviour. The [App Check observations](phase78-8-review-handover.md#g4-owner-observations-from-staging) have no verified UTC capture time.
- 20 December · [cf737f7](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/cf737f758b84052295f38e1c2c9e7da4353a6f23) · [Firestore rules][rules] passed 10 root, 5 hosting and 11 candidate tests with no skips. Each root and candidate run checked both owners and both write orders against three trusted record types. All 13 fixture documents matched after each rejected batch. Hosting denied an unverified owner. Emulator scope only.
- 20 December · [2d24a43](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/2d24a437a3664335c4a45a8f5c07fecc3f1efa74) · [340 passed, zero skipped][guard]. Require explicit protected project inventory, staging evidence, visible review labels and complete test results. An inflated plan previously obscured the absolute stop reason. The unchanged ceiling test and new boundary assertions now pass. Local Node 22 passed 38 additional offline checks and five separate Auth and Firestore emulator suites covering isolation, readiness, fixtures, booking and synthetic data. The first broad invocation lacked emulator setup. Rechecks used firebase-admin 13.10.0, firebase-tools 14.27.0, Java 21 and demo-boustio. The SDK reported a metadata lookup warning (403). No cloud access inferred.
- 20 December · [b644549](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/b644549aaabb141a56f2df5f495bfd0fab8a4e5a) · [340 integration tests][current] passed again with no skips. Added an integration-branch lifecycle job because the historical workflow checks out a different branch and local Gradle is unavailable. [All four tests passed][lifecycle] with zero skips on demo-boustio, including slot contention, replay, interrupted responses and cross-business isolation. These four and the separate emulator reruns resolve all eight setup failures.
- 20 December · [fd71a05](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/fd71a056de1f4303ce59150785d3d56bf0299840) · [342 tests passed][receipt] locally and in GitHub with zero skips. The two new tests exposed fast header timing concealing late or missing receipts. Both passed after the evidence evaluator changed. All 26 offline IAM unit tests also passed. No new workload was dispatched to verify this correction.

### 20 December 2026 · Follow-up verification

- **G3** · [3bb6c75](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/3bb6c75cbaa9abbb15dd51f8d377c1551eef405d) · [Firestore emulator job](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50683439235/job/156394014821) passed 42 tests including parent tests, zero skipped. Root, hosting and Android candidate suites accounted for 10, 5 and 11. The remaining 5 and 11 exercised local rules matching the recorded synthetic and historical default checksums respectively. Synthetic clients were denied get, list, create, update and delete. Only the synthetic checksum has a [protected staging comparison](#first-protected-staging-read). Capture the current default release and timestamp before using default results for a decision.
- **G1 and G7** · [f577282](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/f5772820e534e989e5b5ed6f5e7abf823c143c40) · [GitHub readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50683570068/job/156394431384) passed 345 integration and 12 reviewer setup tests. Offline checks matched the pinned workflow and evaluated missing and changed values separately for each of ten planned federation conditions. Actual rejection by Google in each excluded context remains unverified. The existing GitHub role and reader trust were unchanged.
- **G2 and G6** · [e0aa79d](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/e0aa79daf2c6d5a09e418b8fbebe48bf7026dc73) · [GitHub readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50683890148/job/156395445966) passed 349 integration tests with zero skips and 12 reviewer setup tests. This supersedes the preceding integration count. Local Node 22 also passed all 349. A simulated browser tested delayed history and practice payment responses across account changes, hiding and reconnecting, and exit during renewal. Changes to the management page now trigger these checks. Physical device and witnessed staging outcomes remain outstanding.
- **G1, G3, G4, G7** · [263564d](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/263564dff7a17ff51227172d13596422daed7313) · The [offline job](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50684246941/job/156396554252) passed 349 integration tests with zero skips and 18 reviewer tests. Six new tests replay the pinned reader offline. They check the recorded output, pagination, incomplete inventories, additional direct grants, service identity and mode, and missing or ambiguous rules. No new cloud observation or IAM change. [GitHub checks already reviewed](phase78-8-review-handover.md#github-checks-already-reviewed-on-20-december-2026) identifies device instructions that only reproduce CI evidence. The four external checklist items remain open.
- **Decision** · All seven gates remain open. No deployment, new cloud permission, live transaction or load run in this follow-up. G4 still needs provider and device evidence. G5 remains subject to the performance hold. Use the [single checklist](#one-checklist-for-the-next-available-session) for remaining external work.

### Performance exception and resumption

The 100-client loopback fixture reconciled 50 synthetic visits and returned 50 expected conflicts. Complete receipt p95 was 1,550.54 ms against the proposed 1,000 ms limit. Codex inadvertently ran the held 500 and 1,000 fixtures locally after checking the exit code alone. Exclude those runs from qualification. [Measurements and scope](phase78-7-performance.md#20-december-2026-local-observation) are preserved. The root instructions now highlight the existing hold. No further load tests or live changes.

Next reconcile a dated, redacted post-change G1 observation and the published G3 revision against the exact proposed candidate when access is available. Recheck any changed application inputs before relying on prior runs. Follow the single checklist above for device and witness work. This branch has no authority to certify a gate independently.

[android]: https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50668367919
[browser]: https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50668367826
[lifecycle]: https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50669040482
[receipt]: https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50669508842
[integration]: https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50668367849
[inventory]: https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50668367903
[core]: https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50668367932
[transactions]: https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50668367857
[writer]: https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50668368054
[shared]: https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50668367823
[disabled]: https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50668367883
[rules]: https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50668449374
[guard]: https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50668889819
[current]: https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50669040367

## G1 post-change log review

**Owner observation · 20 December 2026 at 15:52:00.813288 UTC.** Cloud Shell returned a matching project policy update for `projects/boustio-staging`. The Activity log query required REMOVE, Editor and the App Engine default account in the same binding delta and excluded nonzero status codes. Use `2026-12-20T15:52:00.813288Z` as the start of the denial review. Subsequent denials, logging coverage and workload impact remain unverified. G1 stays open.

Use [Logs Explorer for boustio-staging](https://console.cloud.google.com/logs/query?project=boustio-staging) with existing authorised visibility. Confirm the project and choose a time range covering the change. Use the query editor with the filters below. Leave permissions, logging configuration and the private backup untouched.

**Find the change.** Look for a successful project policy update. Check the project resource and look for `REMOVE`, `roles/editor` and `serviceAccount:boustio-staging@appspot.gserviceaccount.com` in the **same** binding delta in the event. Repeated fields can match different deltas. If the event is ambiguous or the delta is unavailable, record the change time as unverified.

```text
log_id("cloudaudit.googleapis.com/activity")
protoPayload.serviceName="cloudresourcemanager.googleapis.com"
protoPayload.methodName:"SetIamPolicy"
```

**Check for subsequent denials.** Replace the first filter entirely. In the time selector set the start to the confirmed event timestamp in UTC and the end to the review time. This filter covers direct calls with the service account recorded as principal and standard permission-denied status. Review any matches alongside existing workload health evidence. Correlation alone cannot establish the cause.

```text
protoPayload.authenticationInfo.principalEmail="boustio-staging@appspot.gserviceaccount.com"
protoPayload.status.code=7
```

Privately record the UTC interval, visible log scope, matched change or uncertainty, denial count, affected service and observed workload outcome. For no matches record **no visible denials in scope**. For missing access record **unverified**. Missing Data Access logs, delegated calls, redaction or idle workloads can leave gaps. Neither result establishes safe removal or closes G1. Keep raw logs, identity lists and credentials out of the repository. Refer unresolved impact to the [independent IAM review](staging-independent-iam-review.md). No rollback or new access is authorised here.
