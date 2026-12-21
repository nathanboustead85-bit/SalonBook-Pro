# Boustio private staging approval request

21 December 2026 UTC · Request S1 · **Budget approved. Deployment decision pending. Hold execution.**

[Live gate report](launch-progress.md) · [Samsung session](#one-samsung-session) · [Technical plan and ten G1 findings](G1-STAGING-VERIFICATION-PROPOSAL.md#what-still-needs-proof)

## Owner decision in one place

**[Current Direct VPC and Cloud Run job plan](s1-private-run.md) · preparation approved, execution on hold.** This operator sheet supersedes earlier route and pricing assumptions below. It includes the temporary network, job, session secret, lease and retirement controls. The operator must attach the exact change set, observed effective access, independent shutdown and alert evidence before requesting final A–D approval. No paid reviewer.

**Original S1 scope.** One supervised private staging diagnostic in London. Three new internal-only functions, one build each, 15 minutes of invocation at most and 12 total attempts including internal hops. No public gateway, production traffic, paid reviewer, Samsung traffic, load test or shared data change. [Approved budget and ledger](launch-staging-budget-approval.md) cover £20 in total, £5 initially allocated and £3 reserved across the programme. No further budget confirmation is needed.

**Recommendation today is HOLD.** The disabled package is ready for review. Effective rights, internal connectivity, the full price and independent stop remain unresolved. No new permission is requested without an exact before and after comparison. A general “approved” cannot authorise missing facts or a later code change.

### Samsung actions now

1. **Now on Samsung**, open [Cloud Console](https://console.cloud.google.com/home/dashboard?project=boustio-staging). Confirm **boustio-staging** and project number **1035453677284**. In the browser menu choose Desktop site if needed. Use read-only screens. Do not press Enable, Upgrade, Link or Save.
2. From **Billing → Reports**, filter to this project and current month. Note the plan, currency, current spend and any shared billing usage. Budget settings already recorded. Check for an existing matching budget alert email and note its date and trigger if available. Never generate spend to test delivery. London location confirmed. [Synthetic database eligibility](launch-staging-budget-approval.md#firestore-location-and-quota) confirmed false. Record unknowns. Share only the short summary below.
3. Identify an already authorised, unpaid person for any mandatory separate review and an operator able to stop the test independently of the caller. The owner can perform the owner checks. Do not add users or grant access. If either function is unavailable, leave it pending.
4. The previous filter covered the original service inventory. For the new session secret and build review, an authorised operator should check Secret Manager, IAM, Resource Manager, Service Usage and scanning status read-only. Owner confirmed no manually configured private route. No further network history is needed. No additional service-list capture is needed. Do not create a service, enable an API or send a test request. If the screen asks for a change, record unknown. Leave installed apps alone.

Send one short response. Omit all credentials, account identifiers, billing numbers and customer details. No APK or terminal commands are needed.

```text
Staging plan, currency and current month spend —
Existing budget alert received and approximate date, or unknown —
Unpaid separate reviewer and independent stop operator available — yes / no / unknown
```

### API and routing decision

**21 December 2026 · 10:32 UTC review · S1 blocked.** The owner's enabled-services query for boustio-staging returned only cloudfunctions.googleapis.com among four requested APIs. Treat the three absent dependencies as unavailable for planning. This is a filtered inventory, not a complete project inventory. No activation has been performed.

| Dependency | Observation | Proposed scope for decision B |
|---|---|---|
| cloudfunctions.googleapis.com | Listed | Preserve existing service |
| run.googleapis.com | Absent | Gen 2 runtime management |
| cloudbuild.googleapis.com | Absent | Source builds |
| artifactregistry.googleapis.com | Absent | Container images |
| logging.googleapis.com and monitoring.googleapis.com | Both listed | Preserve. Verify delivery and stop separately. |
| firestore.googleapis.com and storage.googleapis.com | Both listed | Preserve. No data access granted by this observation. |
| iamcredentials.googleapis.com and identitytoolkit.googleapis.com | Both listed | Preserve. Caller and runtime decisions remain open. |
| compute.googleapis.com and vpcaccess.googleapis.com | Neither listed | Neither included in the proposed three-service scope. Resolve routing first. |

**21 December 2026 · 10:34 UTC follow-up.** The owner supplied a second enabled-services inventory for the same project, covering eight additional APIs. Seven of the twelve queried services appeared across the two snapshots. No automatic change is authorised by either result.

#### Consolidated S1 control decision

**Hold execution.** The proposed API-only scope for boustio-staging (1035453677284) is Run, Cloud Build and Artifact Registry, only if still absent when required. No other project, network provisioning, IAM edits, builds, uploads or deployment. No additional budget allocation requested. Before activation, compare the private baseline with the [documented service agents](https://cloud.google.com/iam/docs/service-agents). Enabling or first using these services can introduce Google-managed identities with roles/run.serviceAgent, roles/cloudbuild.serviceAgent and roles/artifactregistry.serviceAgent respectively. These are possible effects, not verified current grants. Record and obtain explicit consent for expected changes before proceeding. Stop on any additional dependency or unapproved binding. Do not grant these roles to human users or the test accounts.

**Routing is the unresolved design choice.** The reviewed entry point requires internal ingress and does not configure VPC egress. Check both the private operator to calendar/writer path and writer to verifier path. Cloud Shell access alone does not establish either path. [Google documents](https://cloud.google.com/run/docs/securing/private-networking) Direct VPC egress or a connector for a Cloud Run source, with traffic routed through the VPC. One option uses all-traffic routing and Private Google Access on the subnet. Check compatibility with the selected Gen 2 deployment method, the exact verifier URL and other required Google APIs. Do not assume that a connector is mandatory or that a shared network is absent. If no approved route exists, prepare a separately priced design before requesting any activation. Avoid persistent connector costs, new network resources or public ingress by default.

[Google's setup guidance](https://cloud.google.com/functions/docs/console-quickstart) and [build process](https://cloud.google.com/functions/docs/building) identify the required services. Before requesting activation, confirm the exact enabled set, existing service agents and role bindings, and whether the designated private caller and writer can reach their internal destinations. [Cloud Run ingress](https://cloud.google.com/run/docs/securing/ingress) requires a qualifying internal route for the service-to-service hop. IAM alone cannot prove connectivity. An enabled networking API does not prove a route exists. Do not relax ingress or provision a connector to resolve uncertainty.

Keep B on hold until service-agent creation, automatic grants, dependencies and potential networking charges have been assessed. If separately approved, capture before and after service and IAM inventories, stop on unexpected changes, and reconcile costs before any builds. An API approval would not authorise a deployment, new network, build, trial write or manual role grant. Never disable shared APIs as cleanup.

### Private route amendment

**Owner response reviewed 21 December 2026 at 10:46 UTC.** No owner-configured VPC or private server connection. This does not establish whether Google created a default network or another administrator configured resources. Do not rely on a default network. The existing S1 package alone cannot supply the caller.

**Recommended design for review.** In boustio-staging only, use one temporary London Cloud Run Job as the keyless caller and [Direct VPC egress](https://cloud.google.com/run/docs/configuring/vpc-direct-vpc) for that job and the booking writer. Retain private IAM and internal-only ingress on all three functions. Proposed path is job → calendar or writer → verifier. No phone-to-function route. Keep the 12 total requests including internal calls. Do not create a continuously running connector, public endpoint, VPN, external address, NAT gateway, load balancer or VM.

| Item | Proposed boundary and stop condition |
|---|---|
| APIs | The earlier Run, Build and Registry proposal remains on hold. Assess Compute Engine API separately for VPC management, including possible default network, firewall, service-account and automatic role creation. Check existing constraints and service agents first. Do not enable Serverless VPC Access for this option. |
| Network | Prefer a dedicated temporary custom-mode network, one non-overlapping London subnet of /26 or larger, Private Google Access and no peering. Review all routes, DNS, private Google API access and least-privilege egress. No inbound allow rules. Stop if routing requires general internet access or shared infrastructure changes. |
| Function compatibility | [Functions v2 can be managed via the Run Admin API](https://cloud.google.com/run/docs/functions/comparison). Verify Direct VPC egress support on the actual writer revision and preserve the exact cloudfunctions.net verifier audience. Never detach the function. Check [internal routing](https://cloud.google.com/run/docs/securing/private-networking) and [Google API destinations](https://cloud.google.com/vpc/docs/configure-private-google-access) for both hops. Do not infer success from IAM or switch to public ingress. |
| Job and identities | One task, one execution, no retries, 1 CPU, 512 MiB, 900-second timeout maximum including startup margin. A dedicated caller may invoke only calendar and writer. No direct database, verifier or deployment rights. Operator executes only that job without overrides. Require independent cancellation, short-lived synthetic session delivery and a durable request counter. No tokens in job parameters, environment variables, logs or GitHub. |
| Cleanup | Stop and verify task exit, revoke approved temporary access, delete only the session job and functions, then verify network attachments released before removing session-owned subnet, routes, rules and network. Reconcile image, log, storage and delayed billing. Never delete a default or shared network. |

**Incremental example.** Using [Cloud Run base prices](https://cloud.google.com/run/pricing), 900 seconds × (US$0.000018 + 0.5 × US$0.000002) = US$0.01710. Allow one additional five-minute build at US$0.030 and 1 GiB of extra image storage for a day at US$0.00329. Adding these to US$0.098133 gives US$0.148523, approximately £0.18 with the same illustrative 1:1 assumption and 20% tax. This replaces the earlier £0.12 partial estimate for this option. Direct VPC egress avoids always-on connector capacity. Network transfer, actual region rates, build overruns, logs, independent monitoring, secure session delivery, cleanup delays and other unpriced usage remain outside this example. The initial £5 envelope and £3 programme reserve are unchanged.

**Decision required before any mutation.** Hold the entire amended run until a reviewed job artifact, exact activation and network manifests, IAM and automatic agent changes, synthetic session mechanism, independent stop, delivered alerts and GBP exposure estimate are available. Include the fourth build, job, network and removal decisions explicitly in A–D. Neither a budget approval nor the owner's network history authorises creation. If the design cannot meet these constraints, stop and revise the proposal.

### Deployment decision form

The operator must fill the [final approval record](#final-approval-record) first. Then use one dated decision with the exact activation revision, UTC window and evidence references. Each selection is independent.

- **A · Private deployment** — approve or hold one 900-second job with Direct VPC egress, the named three functions in this request and the bounded read checks. No replacement of an existing service.
- **B · Control changes** — default none. Explicitly approve or decline each attached IAM, API, networking, budget or monitoring change. If existing rights or connectivity are insufficient, stop.
- **C · Synthetic fixture** — approve or decline only the manifest-bound creation, booking replay and conflict checks. Without this authorisation stop after approved reads. Never use an existing customer or DEV record.
- **D · Teardown** — authorise removal of only the listed new resources, session grants, fixtures and artifacts. Require this before creating anything. No permission to delete a pre-existing resource.

No approval applies to a different revision or a public service. If a response is incomplete, continue only independent preparation.

## Expected exposure and limits

**Historical baseline only. Use the [revised cost model](s1-private-run.md#one-session-cost-model) for the complete proposed session.**

Use the [pricing sources and arithmetic](G1-STAGING-VERIFICATION-PROPOSAL.md#cost-decision) reviewed 21 December. This is one short diagnostic run. It excludes a new gateway, device traffic, load, other projects, paid sign-in and subsequent exercises. London Firestore rates checked. Remaining shared credits and other regional prices are unverified.

| Meter | One-run model before free credits |
|---|---|
| Build | 3 builds × 5 minutes × US$0.006 ≈ $0.090 on the assumed eligible machine |
| Invocations | 12 total attempts × 15 seconds, 1 CPU, 256 MiB ≈ $0.00444 at the example rates |
| Registry | 1 GiB for 24 hours ≈ $0.00329 |
| [London Firestore](launch-staging-budget-approval.md#firestore-location-and-quota) | 1,000 billable reads, 10 writes and 10 deletes ≈ US$0.000403 with no free quota |
| Partial subtotal | US$0.098133. Illustrative £0.10 using a planning assumption of £1 per US$1, or £0.12 with a hypothetical 20% tax. Neither is a currency quote or total. |

**What can exceed the model** includes build duration and machine type, cold starts and transient scaling, background or rejected requests, retries, Auth usage, Firestore reads, indexes, writes, backups and deletes, network transfer, source buckets, image scanning and retention, monitoring, logging sinks and delayed cleanup. Only one Firestore database per project gets the free allocation. Credits can be consumed elsewhere. Exchange rates, tax and late billing can move the final amount. No dependable all-in upper bound is established. A separate gateway, new paid service or retry requires a revised estimate. No production or cloud load testing.

**Spend controls.** Use the [cumulative ledger](launch-staging-budget-approval.md) including £5, £10 and £15 reviews and the £3 reserve. S1 must fit the initial £5 including cleanup and tax. No more than £4 routine work in S1. Before any chargeable action verify actual and forecast delivery, the [billing preflight](../security/phase78-billing-preflight.cjs), estimated unposted charges and an independent stop. No reliable hard cap has been verified.

## Review package

[Source 0838856](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/083885634461e87d6796b23cc46c78e95cbc0352) · **Disabled** · source tar SHA-256 `a34acdb2dbef5220f8d2ad0c938358cfc61fccec2b7716c75db80eb55d4964fe`.

The [assembler](../verification/s1/prepare.py) verifies the baseline manifest and all 21 file checksums, keeps 19 unchanged files including the lock, and packages only the separate [diagnostic entry](../verification/s1/index.cjs) and [window guard](../verification/s1/window.cjs) in place of the original entry and disabled composition. The original backend is unchanged. Reproduce the disabled archive using `python3 verification/s1/prepare.py NEW_ARCHIVE.tar`. No upload occurs. No permit is present. This digest identifies the review source only.

**New evidence, 21 December 2026.** Using Node 22.24.0 and the cached locked SDK, the [package checks](../verification/s1/check.cjs) verified missing and incomplete decisions, database scope, separate synthetic write consent, expiry, required 15-second tail margin, private invokers, internal-only ingress, service accounts, resource settings and three 503 refusals. These are local SDK observations. A 503 is expected here and gives no effective access proof.

**Required activation diff.** A separate approval-bound release must include the exact immutable window, owner and independent decisions, current IAM and billing checks, fixture and cleanup references. Review and bind its final hash before execution. No request header or budget setting can turn on this package. The guard limits admission only. Verify the shared attempt counter, independent stop and deadline outside the functions. No reliance on process-local counts or automatic timeout cleanup. Verify internal reachability for both the caller and writer-to-verifier hop, including exact audience and header handling. Internal ingress may require approved VPC routing. No connector, paid network, external ingress or gateway is authorised. If either path is absent, hold and price the missing dependency.

## Exact S1 scope and missing release facts

**Proposed target.** Only boustio-staging, europe-west2, Firestore boustio-synthetic. Three new private Gen 2 HTTP functions on Node 22, request billing, 256 MiB, 1 CPU, min 0, max 1 per service, concurrency 1, timeout 15 seconds. No overwrite or broad Firebase deploy. No new public route, Hosting change, rule change, App Check enforcement, GitHub role change, service key or production contact.

| Entry point | Account prefix at boustio-staging.iam.gserviceaccount.com | Invocation boundary |
|---|---|---|
| stagingCalendar | boustio-staging-calendar | Approved keyless test operator only, synthetic reads and reviewed revocation lookup |
| stagingBookingWriter | boustio-staging-booking-writer | Same restricted operator, exact synthetic role, no delete or Auth admin |
| stagingBookingVerifier | boustio-staging-auth-verifier | Writer only, Auth user lookup, no database |

[Runtime, builder, deployer and invoker permissions](G1-STAGING-VERIFICATION-PROPOSAL.md#permissions-proposed-for-review-only) must be reconciled with effective rights and time-limited changes. No IAM diff is approved. Preserve project-wide Token Creator, existing GitHub grants, disabled features and all preflight checks. Confirm platform and application authentication separately on both hops without logging credentials.

**Frozen comparison baseline.** [8e76614](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/8e7661472d8a8ff91099827e8918f41d613d39fe), [21-file manifest](staging-review-source.sha256), manifest SHA-256 `9b112a5ea68c6d8e4ca3bbfa3e0335ba52eddaf1e4ac510749c2b59410251f57`. It covers index.cjs, its literal local require dependencies and both npm manifests. From staging-backend run `sha256sum -c ../docs/staging-review-source.sha256` to compare those files. This does not exclude extra files. Use an explicit reviewed packaging allowlist.

**Do not deploy that baseline.** [Calendar](../staging-backend/index.cjs) and [writer and verifier](../staging-backend/identity-runtime.cjs) are explicitly disabled. The [gateway transport](../staging-backend/gateway-transport.cjs) exports no cloud endpoint. The [shared physical environment](shared-staging-environment.json) is unapproved. A 503 or successful package build cannot establish runtime access. The separate review package adds an expiry guard. An approved private operator path and a final release decision remain outstanding. Do not turn on the shipping defaults. The physical demo depends on IAM evidence, so it cannot be used to approve its own prerequisites.

### Final approval record

The operator completes these fields together before asking for one scoped execution decision. Any unresolved item blocks the affected work. A change to scope invalidates that part of the approval.

- [ ] Candidate SHA and allowlist digest, reviewed diff, exact builder and operator references, private caller route, service audiences, isolation and expiry. Verify final image digests and attached identities after build before any invocation.
- [ ] Current effective permission and protected-project review, API status including Cloud Run, service agents, policy versions, exact additions, removals and expiries. Record “none” only after checking. Any billing plan, API, IAM or budget change needs an explicit separate selection.
- [ ] Actual GBP estimate including tax, remaining allowances, existing spend, confirmed notifications, independent stop evidence and approved maximum. Record start and end UTC and unattended expiry. No overspend authority.
- [ ] Private fixture manifest with approved disposable identities, exact empty paths, ownership, expected counts, triggers, retention, cleanup operator and version checks. No pre-existing customer, DEV or default records. No live booking.
- [ ] Named review and stop references, rollback inventory, owner decision with date and recorded £5 allocation and separate answers for **deployment**, **listed control changes**, **synthetic writes** and **session-only deletion**. No automatic reruns. No pilot or launch approval.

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
