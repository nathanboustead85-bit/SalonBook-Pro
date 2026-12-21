# Boustio private staging approval request

21 December 2026 UTC · Request S1 · **Pending review. Execution blocked.**

[Live gate report](launch-progress.md) · [Samsung session](#one-samsung-session) · [Technical plan and ten G1 findings](G1-STAGING-VERIFICATION-PROPOSAL.md#what-still-needs-proof)

## Owner decision in one place

**£5 proposed for one essential staging exercise, including cleanup and tax. £0 released.** No recurring allowance. No paid reviewers. Preparation may proceed. The older £10 record cannot authorise this session. A decision on the design cannot authorise an unidentified build, a new permission or an overrun.

1. **Now on Samsung**, open [Cloud Console](https://console.cloud.google.com/home/dashboard?project=boustio-staging). Confirm **boustio-staging** and project number **1035453677284**. In the browser menu choose Desktop site if needed. Use read-only screens. Do not press Enable, Upgrade, Link or Save.
2. From **Billing → Reports**, filter to this project and current month. Note the plan, currency, current spend and any shared billing usage. Under **Budgets & alerts**, check project scope, amount, actual thresholds, forecast and recipients. Note whether a notification was actually received. Check **Firestore → Databases** for the synthetic database location and free quota eligibility if displayed. Record unknowns. Share only the short summary below.
3. Identify an already authorised, unpaid person for any mandatory separate review and an operator able to stop the test independently of the caller. The owner can perform the owner checks. Do not add users or grant access. If either function is unavailable, leave it pending.
4. Review the risk choice below. **Do not install or run anything yet.** The release operator must first complete the missing facts in the final approval record. One decision on that completed record will cover only the items expressly selected.

Copy this short reply. No screenshots containing account IDs, identities, billing details, keys, tokens or appointments.

```text
S1 planning — £5 must be a hard cap / I understand alerts can lag and want a final quote
Plan and currency —
Staging month-to-date and budget scope —
Actual alert levels, forecast and delivery confirmed —
Synthetic database region and free quota —
Independent reviewer and stop operator available — yes / no / unknown
```

If £5 must be an absolute cap, **hold metered deployment**. A willingness to review residual risk gives no permission to exceed £5. No new billing arrangement, spend, access, deployment or data changes follow from this reply.

## Expected exposure and limits

Use the [pricing sources and arithmetic](G1-STAGING-VERIFICATION-PROPOSAL.md#cost-decision) reviewed 21 December. This is one short diagnostic run. It excludes a new gateway, device traffic, load, other projects, paid sign-in and subsequent exercises. The account-wide remaining allowances and actual London rates are unverified.

| Meter | One-run model before free credits |
|---|---|
| Build | 3 builds × 5 minutes × US$0.006 ≈ $0.090 on the assumed eligible machine |
| Invocations | 12 total attempts × 15 seconds, 1 CPU, 256 MiB ≈ $0.00444 at the example rates |
| Registry | 1 GiB for 24 hours ≈ $0.00329 |
| Partial subtotal | US$0.09773. Illustrative £0.10 using a planning assumption of £1 per US$1, or £0.12 with a hypothetical 20% tax. Neither is a currency quote or total. |

**What can exceed the model** includes build duration and machine type, cold starts and transient scaling, background or rejected requests, retries, Auth usage, Firestore reads, indexes, writes, backups and deletes, network transfer, source buckets, image scanning and retention, monitoring, logging sinks and delayed cleanup. Only one Firestore database per project gets the free allocation. Credits can be consumed elsewhere. Exchange rates, tax and late billing can move the final amount. No dependable all-in upper bound is established. A separate gateway, new paid service or retry requires a revised estimate. No production or cloud load testing.

**Proposed spend controls.** Reserve £1 of £5 for cleanup and delayed charges. Require a current all-in estimate for planned work of at most £4 before approval. This is a planning margin, not a cap. Budget monitoring must isolate staging. Confirm a monthly £5 budget, actual alerts at £2.50, £4.50 and £5, forecast alert and verified delivery to the independent operator. Account for month-to-date spend and other traffic before starting. Do not replace shared alerts or generate spend to test delivery. Seek explicit approval for any budget change. Stop new requests at the first warning, unexplained usage, loss of monitoring or exhausted allowance. [Billing alerts can arrive late](https://cloud.google.com/billing/docs/how-to/budgets). The [billing preflight](../security/phase78-billing-preflight.cjs) cannot approve spending.

## Exact S1 scope and missing release facts

**Proposed target.** Only boustio-staging, europe-west2, Firestore boustio-synthetic. Three new private Gen 2 HTTP functions on Node 22, request billing, 256 MiB, 1 CPU, min 0, max 1 per service, concurrency 1, timeout 15 seconds. No overwrite or broad Firebase deploy. No new public route, Hosting change, rule change, App Check enforcement, GitHub role change, service key or production contact.

| Entry point | Account prefix at boustio-staging.iam.gserviceaccount.com | Invocation boundary |
|---|---|---|
| stagingCalendar | boustio-staging-calendar | Approved keyless test operator only, synthetic reads and reviewed revocation lookup |
| stagingBookingWriter | boustio-staging-booking-writer | Same restricted operator, exact synthetic role, no delete or Auth admin |
| stagingBookingVerifier | boustio-staging-auth-verifier | Writer only, Auth user lookup, no database |

[Runtime, builder, deployer and invoker permissions](G1-STAGING-VERIFICATION-PROPOSAL.md#permissions-proposed-for-review-only) must be reconciled with effective rights and time-limited changes. No IAM diff is approved. Preserve project-wide Token Creator, existing GitHub grants, disabled features and all preflight checks. Confirm platform and application authentication separately on both hops without logging credentials.

**Frozen comparison baseline.** [8e76614](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/8e7661472d8a8ff91099827e8918f41d613d39fe), [21-file manifest](staging-review-source.sha256), manifest SHA-256 `9b112a5ea68c6d8e4ca3bbfa3e0335ba52eddaf1e4ac510749c2b59410251f57`. It covers index.cjs, its literal local require dependencies and both npm manifests. From staging-backend run `sha256sum -c ../docs/staging-review-source.sha256` to compare those files. This does not exclude extra files. Use an explicit reviewed packaging allowlist.

**Do not deploy that baseline.** [Calendar](../staging-backend/index.cjs) and [writer and verifier](../staging-backend/identity-runtime.cjs) are explicitly disabled. The [gateway transport](../staging-backend/gateway-transport.cjs) exports no cloud endpoint. The [shared physical environment](shared-staging-environment.json) is unapproved. A 503 or successful package build cannot establish runtime access. Prepare a separately reviewed diagnostic candidate with enforced expiry and a private operator path before requesting execution. Do not turn on the shipping defaults. The physical demo depends on IAM evidence, so it cannot be used to approve its own prerequisites.

### Final approval record

The operator completes these fields together before asking for one scoped execution decision. Any unresolved item blocks the affected work. A change to scope invalidates that part of the approval.

- [ ] Candidate SHA and allowlist digest, reviewed diff, exact builder and operator references, private caller route, service audiences, isolation and expiry. Verify final image digests and attached identities after build before any invocation.
- [ ] Current effective permission and protected-project review, API status including Cloud Run, service agents, policy versions, exact additions, removals and expiries. Record “none” only after checking. Any billing plan, API, IAM or budget change needs an explicit separate selection.
- [ ] Actual GBP estimate including tax, remaining allowances, existing spend, confirmed notifications, independent stop evidence and approved maximum. Record start and end UTC and unattended expiry. No overspend authority.
- [ ] Private fixture manifest with approved disposable identities, exact empty paths, ownership, expected counts, triggers, retention, cleanup operator and version checks. No pre-existing customer, DEV or default records. No live booking.
- [ ] Named review and stop references, rollback inventory, owner decision with date and separate answers for **spend**, **deployment**, **listed control changes**, **synthetic writes** and **session-only deletion**. No automatic reruns. No pilot or launch approval.

### Execution and cleanup if approved

**Proposed stop agreement.** Before any paid operation, demonstrate an independent operator can cancel builds, block further dispatch and confirm exit from separate telemetry. Proposed limits are a heartbeat every 5 seconds, stop on 10 seconds without telemetry, no new dispatch after stop and every exit confirmed within 30 seconds of the trigger. Record request and exit times against a separately captured worker inventory. Missing confirmation is an incident. Keep the latch closed across restart. These are proposed limits pending agreement. A function timeout cannot guarantee termination. The [G7 stop protocol](phase78-4-cloud-stop-verification.md) remains mandatory.

1. Freeze baseline policies, services, revisions, invokers, billing, artifacts and rules. Abort on name collision, wrong project, uncertain isolation, unsupported ingress or missing stop control. One build per service. Verify private access, identities and telemetry before testing. Do not send credentials through GitHub.
2. Start a **15-minute maximum** invocation window. Use one supervised caller, no automatic retries and a counter reserving internal hops before dispatch. Six calendar attempts maximum including valid, foreign, expired, revoked, disabled and missing session checks. Up to three writer attempts each reserving one verifier call for an approved synthetic create, identical replay and conflicting request. **12 total including failures.** Stop before any additional call. Record policy decisions separately. An end-user denial alone does not establish platform IAM denial. No device traffic in this allocation.
3. Order valid calendar and writer cases before any session revocation. The current runtime pins a single test owner. Verify exclusive fixture ownership first. Obtain fresh controlled sessions where needed. Do not disable, reset or delete a pre-existing identity. If the pinned account cannot safely support a test, record the gap and require a reviewed disposable fixture revision. Do not relax identity matching.
4. Only with approved seeds and writes, verify one 30-minute appointment, one receipt and six locks, unchanged on replay and no second booking on conflict. Stop on any unexpected outcome. This small exercise cannot prove simultaneous concurrency, every IAM condition, physical operation or all G7 failure scenarios.
5. At failure or expiry stop dispatch, verify worker exits independently, revoke only authorised temporary invokers and confirm no further changes. Preserve the stop latch. Remove only the new functions and verify backing resources. Use version-checked deletion for unchanged session-owned children then parents and exclusively created test users. Remove approved temporary grants, image versions and source objects. Quarantine mismatches. No bulk deletion, shared service shutdown or policy replacement.
6. Compare the before and after inventories. Retain redacted evidence and deletion receipts. Check delayed billing after posting and again on the next statement. Resolve orphan resources and unexplained cost before another run. Follow the [full rollback sequence](G1-STAGING-VERIFICATION-PROPOSAL.md#stop-rollback-and-cleanup).

## One Samsung session

**Schedule once after operator clearance.** Allow about 35 minutes. One prearranged operator handles backend observations, the second synthetic client and fixture cleanup. Combine tests only when the same protected candidate supports them. Connected device requests need an approved route, separate request count, cost allowance and physical-demo clearance before scheduling. Never share backend credentials with the phone. Device testing cannot replace control-plane or independent review.

- [ ] **0–5 min · Safe start, G1/G4.** Operator supplies signed build, package, version, hash and staging target. Check against the handover and Settings → Apps. Stop if Android offers to update an existing app. Never clear, update or uninstall DEV. No installation of the disabled staging, offline-only or emulator package for connected proof. Record Samsung model, Android version, UTC, build and private session reference. Operator confirms provider registration, attestation result, restrictions and unchanged enforcement.
- [ ] **5–12 min · Account privacy, G2/G3.** Use synthetic A. Check verification and intended calendar. Background and resume. Sign out, press Back, then sign in as synthetic B. Confirm no A appointments, history, cached previews or notifications. Operator verifies authorised isolated client allow and cross-owner denials separately. Keep synthetic deny-all rules intact.
- [ ] **12–22 min · Booking, G3/G5.** Return to A. With the operator on an approved second client, request the same synthetic slot. Expect one winner. Interrupt connectivity only on the disposable test path, reopen and reconnect, then retry the same request. Expect the same receipt and one appointment. Check reschedule and cancellation only where approved and implemented. Record calendar and lock reconciliation privately.
- [ ] **22–28 min · Recovery, G2/G6.** Use prepared expired recovery and revoked synthetic sessions. Confirm reauthentication, old link rejection and no session crossover. Operator checks rate-control evidence without a request burst. Verify payment and messaging actions stay unavailable. Where a local preview is supported, deny microphone access then switch chats during an empty recording. No personal media, message or charge.
- [ ] **28–35 min · Exit, G5/G7.** Check offline calendar, reconnect and restart. Sign out and confirm no private history. Operator stops the session, confirms telemetry, no retries and exact cleanup. Remove only the disposable package if approved. Preserve both original DEV appointments, all existing customer records and Boustio Signature Design 1.0.

Stop on wrong data, unexpected access, paid prompts or active live features. Record only a redacted failure reference. For each item keep UTC, build, expected and actual result, evidence link, reviewer and any retest. Mark unsupported steps pending. A single Samsung cannot prove unsupported-device fallback across the device fleet.
