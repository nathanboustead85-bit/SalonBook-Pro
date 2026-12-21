# Boustio private staging approval request

21 December 2026 UTC · Request S1 · **Budget approved. Deployment decision pending. Hold execution.**

[Live gate report](launch-progress.md) · [Samsung session](#one-samsung-session) · [Technical plan and ten G1 findings](G1-STAGING-VERIFICATION-PROPOSAL.md#what-still-needs-proof)

## Owner decision in one place

**HOLD · deployment approval deferred, notification test blocked before creation.** [Technical details, scoped permissions, checks and rollback](s1-private-run.md) · [Ten G1 findings](G1-STAGING-VERIFICATION-PROPOSAL.md#what-still-needs-proof). Only the exact completed [approval record](#final-approval-record) can authorise the [A–D selections](#deployment-decision-form). No production, public services, real records, existing DEV appointments, UI changes, paid reviewers or load work.

### Who can approve

| Source | Effect |
|---|---|
| [Owner verification](owner-verification.md) and [handover](phase78-8-review-handover.md) | Owner can collect and assess evidence, witness technical outcomes, accept cost and decide readiness. Older generic reviewer instructions do not mandate hiring anyone. Automated checks can substantiate individual observations. |
| GitHub API readback, 21 Dec 2026, repository environments and effective integration branch rules | Function deployment, hosting release, read-only verification, staging and staging auth each list the owner as sole required reviewer, prevent_self_review false and administrator bypass disabled. Owner may review eligible jobs. Branch rules returned deletion and non_fast_forward. No second person imposed by those settings. Preserve branch restrictions, environment approval and all other controls. |
| [Phase 51 checklist](security/phase-51-consolidated-verification.md), [G1 register](../security/phase51-consolidated-gates.json), [Phase 78.2 findings](phase78-2-security-review-findings.md) and [repository limits](../AGENTS.md) | R1 prospectively replaces the internal human sign-off only. Keep the original technical criteria. No external mandatory reviewer known to the owner. Required or uncertain external review blocks this path. |
| [S1 admission code](../verification/s1/window.cjs) and [entry point](../verification/s1/index.cjs) | This particular package is disabled. Its local guard requires distinct decision references before admission. Reference strings cannot authenticate a reviewer. No fabricated approvals. An external supervisor can be operated by the owner if independent of the job. No separate human shutdown operator requirement was found. |

Generic cloud alert delivery and cancellation safeguards apply to this chargeable trial. They are separate from the ten IAM findings. The existing [watchdog](../verification/s1/watchdog.py) requires verified delivery. Do not generate charges to test it.

### Samsung actions now

**Completed 21 December 2026 at 11:38:53 UTC.** The owner supplied the checksum-verified [collector](../verification/s1/owner_snapshot.py) result. No repeat command or screenshot needed. [Prior collection instructions](https://github.com/nathanboustead85-bit/SalonBook-Pro/blob/51c600e218753e1e1bbf8c9441933dbcd450b52a/docs/staging-approval.md#samsung-actions-now).

**Owner response recorded** — [R1 adopted](owner-verification.md#r1-governance-review--21-december-2026), no known external requirement. No repeat governance response needed.

**Project policy checks complete.** Owner results at 12:07:52 and 12:13:25 UTC covered 18 synthetic and 15 default cases across two runs. All matched the expected project-level outcomes. No repeat Cloud Shell command or quota increase. [Evidence and limitations](launch-progress.md#verification-log-and-next-work).

Google documents [conditional project bindings for named Firestore databases](https://firebase.google.com/docs/firestore/manage-databases#manage_access_permissions). The [Firestore v1 database API](https://cloud.google.com/firestore/docs/reference/rest/v1/projects.databases) has no database testIamPermissions method. Do not retry the rejected target format or use document reads to fill that gap. Assess the complete applicable policy chain, actual database attributes, resource support, role contents, membership and independent denial evidence. A contextual match alone does not meet the effective isolation requirement.

**Cloud Shell step complete at 12:27:24 UTC.** [Account scope evidence](launch-staging-budget-approval.md#current-ledger) confirms the Pub/Sub service is enabled. The two proposed names were unlisted.

**Budget screen checked at 13:03 device time.** Both role email options selected. Monitoring email and Pub/Sub unlinked. Leave via Cancel. Keep the £10 alerts budget. No need to repeat this screen. [Ledger and limits](launch-staging-budget-approval.md#current-ledger).

**Owner approved notification test only · saved scope confirmed.** £0.01 planning allowance inside £5, no enforced cap. Owner expanded Applies to for Firebase Project boustio-staging. It explicitly shows Project “Boustio Staging”. Earlier project selector identifies boustio-staging. This resolves the ambiguous editor count.

**Samsung · 13:17:23 UTC · hold creation.** [Original inventory](https://github.com/nathanboustead85-bit/SalonBook-Pro/blob/b4ba27aad21be20070f122ad8c1c3148dba89d3d/verification/s1/notification_access.py) checksum passed. Names unused at observation. Zero missing direct user prerequisites in the selected set. One Cloud Functions standard service agent role member had attachSubscription, consume, setIamPolicy and update in the role. One Firebase Rules system role member had publish. This does not identify members or prove actual access. Active user publishing was excluded from that report.

**21 December 2026 · 13:20:07 UTC · original route blocked before creation.** Owner ran [7f09f07](https://github.com/nathanboustead85-bit/SalonBook-Pro/blob/7f09f071329b435da4b7ccbc542a9b676f49a06f/verification/s1/notification_access.py) with --bindings-only. Checksum matched. The project allow policy showed unconditional grants. No evidence of actual use or compromise.

| Matched category | Relevant observed permission suffixes |
|---|---|
| Functions agent pattern | subscriptions.consume, subscriptions.setIamPolicy, subscriptions.update, topics.attachSubscription |
| Rules agent pattern | topics.publish |
| Active user with Owner | snapshots.seek, subscriptions.consume, subscriptions.setIamPolicy, subscriptions.update, topics.attachSubscription, topics.publish, topics.setIamPolicy |

[Inherited allows](https://cloud.google.com/iam/docs/resource-hierarchy-access-control) remain additive. A topic-only publisher binding cannot establish exclusive Billing publication. A [pull message](https://cloud.google.com/pubsub/docs/reference/rest/v1/PubsubMessage) has no authenticated publisher identity field. Keep onlyBillingPublisher unasserted. No trial, policy, link or budget edits. Do not repeat the inventory or alter service agents.

**21 December 2026 · owner inventory complete.** The two staging list commands returned zero topics and zero subscriptions. No separate timestamp was visible. This snapshot rules out a collision with an existing listed resource at that point. It does not rule out concurrent creation or change inherited access.

**21 December 2026 · 13:26:23 UTC · rollback not established.** Owner checksum matched [312014a](https://github.com/nathanboustead85-bit/SalonBook-Pro/blob/312014a81e77580723f3778676e3fad5d02cd2ea/verification/s1/notification_rollback.py). No unconditional direct iam.denypolicies.create or iam.denypolicies.delete found. Pub/Sub tag checks reported no missing grants. The attachment count was unknown. The prior 07:18:57 UTC empty IAM response is historical only. The checker incorrectly requested resourcemanager.tagValues.use. Disregard that result. [Resource Manager permissions](https://cloud.google.com/iam/docs/roles-permissions/resourcemanager) list resourcemanager.tagValueBindings.create and .delete.

**21 December 2026 · 13:40:38 UTC · deny-policy route retired.** Owner verified [58b5b71](https://github.com/nathanboustead85-bit/SalonBook-Pro/blob/58b5b7185478581464ecbcc26470737dce7daf61/verification/s1/notification_rollback.py) by checksum. No missing direct tag binding permissions. IAM v2 returned zero attached project deny policies. The application default credential project test returned false for both create and delete. This corroborates the earlier direct grant gap within the tested context. Neither result establishes safe rollback. No further shell checks, IAM grants, policy changes or setup under this design.

**Existing email path.** Keep both selected recipient groups and the current budget unchanged. [Google Billing](https://cloud.google.com/billing/docs/how-to/budgets) sends threshold email when a rule fires. No receipt reported. If a genuine alert arises in ordinary use, verify the delivered original privately against the linked account, staging budget, current period, actual £5/£9/£10 or forecast £8 and corresponding console event. Record only threshold type and amount, event and receipt UTC times and distinct redacted references. Reconcile spend and stop at the review limits. Never create spend, alter thresholds or forward the email to obtain evidence. A qualifying email can support the channel review. It cannot establish Pub/Sub delivery or provide live shutdown telemetry. Until supported evidence exists, keep chargeable activation blocked.

**Archived procedure · do not run.** The following was conditional on isolation that could not be established. No clock started.

**Before creation.** No deployment or general B approval. Before any change, open Billing from Boustio Staging, match the linked account privately and verify the saved scope is explicitly staging alone. Stop for all-project scope, uncertain recipients, effective publisher or subscriber access beyond the approved parties, or any missing permission. Budget viewers can see the topic and project IDs. Use existing access only. Validate location and cost before proceeding.

1. Record staging-only GBP and UTC before starting. Arrange an owner alarm well before 24 hours from first creation. After preflight only, check both names below are unused. Create only the standard topic and one pull subscription with no automatic extra subscription. Require pubsub.topics.create/get/attachSubscription/delete, pubsub.subscriptions.create/get/consume/delete and applicable policy read access alongside the link rights below.
2. Connect that topic in the existing budget, allowing only the Google Cloud Billing publisher grant on that topic. Check the saved settings and effective access. Keep email, thresholds and scope unchanged.
3. Check for one authentic update after several hours. Verify privately using the receipt validator, acknowledge only the matched event and record only time and outcome. No continuous polling. The owner must be available to unlink and clean up on failure, unexpected activity, success or at 24 hours at latest. No automatic expiry assumed.
4. Disconnect only this link if present, confirm original budget settings including both email groups, remove only this trial subscription then its topic and verify absence. Topic deletion removes the temporary topic-level grant. Verify no additional grant or resource remains. Apply the same cleanup on partial setup failure. Stop on ownership or concurrent edit conflict. Record cleanup UTC, saved settings comparison, grant removal, resource absence and staging cost immediately and again after billing catches up. No raw message, IDs or personal details in GitHub.

**Consolidated private evidence list.** For existing records below supply only an opaque reference and outcome if available. Missing records can be marked unknown together. Never post private evidence to public GitHub or change permissions to collect it.

| Existing private record | Decision it supports |
|---|---|
| Project and resource allow/deny policies, ancestry, groups, conditions, principal boundaries, organisation constraints and service agent defaults | Effective grants, permitted API changes and side effects. Check default network creation and automatic default-account grants. |
| Service account policies, custom role definitions, key metadata, federation provider restrictions, protected environments, actAs, token and signing audit coverage | Exactly who can invoke, build, deploy, delegate and sign. Include policy versions and visibility gaps. |
| Effective policy decisions for synthetic and default databases, Auth, DEV and production, plus published rules release references | Only named synthetic rights permitted. Policy records only for protected environments. No real data queries. |
| London routing, address overlap, firewall hierarchy, DNS, existing names, active triggers, retention, audit sinks, scanning and quota settings | Approve precise network, cleanup ownership and upper exposure. No provisioning for evidence collection. |
| Billing and notification records | £0 and no email already recorded. Refresh project-scoped charges, tax, unposted estimates and cleanup provision at execution. |

**Notification dependency · conditional consent only.** [Google documents](https://cloud.google.com/billing/docs/how-to/budgets-programmatic-notifications) that budget status goes to Pub/Sub several times daily even at zero usage. Emails require a threshold event. A separate test message does not prove Google Billing delivery. The previously reported no email at £0 remains expected.

The approved test scope is one private topic boustio-s1-budget and one pull subscription boustio-s1-budget-pull in staging with no public push endpoint, exports or custom retention. Confirm effective publisher restrictions, account privacy, API status, message storage location and rates before approval. Restrict publishing to Cloud Billing. Do not replace an existing connection. Existing budget modification requires billing.budgets.get/list/update and topic access including pubsub.topics.list and applicable setIamPolicy. Additional creation, attachment, subscription consumption and removal rights must be reviewed. Do not add broad permissions. Check the scoped topic and actual budget metadata privately against a received push or pull event. Do not put the raw payload in Git. Preserve redacted evidence and restore only the session link and new resources after authorised use.

[billing_delivery.py](../verification/s1/billing_delivery.py) validates a private pull message and matched metadata. A status message without a threshold can demonstrate programmatic delivery only. It cannot satisfy the current trigger-specific approval proof or verify email. Keep that release check closed until actual qualifying evidence is available. Never create spend to cross a threshold. Billing delay makes this feed unsuitable as the five-second usage monitor.

### API and routing decision

#### Consolidated S1 control decision

Project boustio-staging (1035453677284), London europe-west2, boustio-synthetic only. Compare the [operator permission table](s1-private-run.md#permission-review) with actual policies before approval. The five requested APIs absent from the enabled list are compute.googleapis.com, run.googleapis.com, cloudbuild.googleapis.com, artifactregistry.googleapis.com and secretmanager.googleapis.com. No other activation requested. Container Analysis and Container Scanning were absent too. Check automatic dependencies and pricing before execution.

The current templates reference two unlisted accounts, boustio-staging-s1-caller and boustio-staging-s1-builder. Confirm absence and any prior ownership before proposing creation. Keep them keyless and separate. No runtime account recreation, default account substitution or broad role grants. Limit caller invocation to calendar and writer, read access to the exact lease object and session secret. Restrict builder to source read, private artifact build and log output. Retire only session-created identities after all dependent resources are gone. Require before and after policy comparison. Zero explicit project audit configurations leaves Data Access log coverage unresolved. Confirm existing evidence coverage before proposing any log configuration or charges.

Check [service agents](https://cloud.google.com/iam/docs/service-agents), default network/account side effects and scanning first. No blanket grants. No connector, VM, NAT, public invoker or production change.

### Private route amendment

Propose one fresh custom VPC, one non-overlapping /26 subnet with Private Google Access, three egress rules, one private repository, one protected bucket, one session secret, one job and three internal functions. Writer and job use Direct VPC all traffic. One task, no retry, 15 minutes maximum, six calendar requests and optionally three writer requests and three internal verifier calls. Verify identities, effective denials, routing, matching releases and cleanup separately. Published synthetic rules stay deny-all. Never assume the deployment covers every G1 finding. [Historical alternatives and prior estimates](https://github.com/nathanboustead85-bit/SalonBook-Pro/blob/bab2004/docs/staging-approval.md) are superseded.

### Deployment decision form

The operator must fill the [final approval record](#final-approval-record) first. Then use one dated decision with the exact activation revision, UTC window and evidence references. Each selection is independent.

- **A · Private deployment** — include a separate opt-in 1,200-second controller job alongside one 900-second verification job with Direct VPC egress, the named three functions in this request and the bounded read checks. No replacement of an existing service.
- **B · Control changes** — default none. Explicitly include temporary controller identity, narrowly scoped storage and cancellation permissions and separate feed publishers if used. Explicitly approve or decline each attached IAM, API, networking, budget or monitoring change. If existing rights or connectivity are insufficient, stop.
- **C · Synthetic fixture** — approve or decline only the manifest-bound creation, booking replay and conflict checks. Even a calendar read requires two newly created synthetic fixture documents. Without authorised seeding, hold the run. Booking writes require an explicit opt-in within C. Never use an existing customer or DEV record.
- **D · Teardown** — authorise removal of only the listed new resources, session grants, fixtures and artifacts. Require this before creating anything. No permission to delete a pre-existing resource.

No approval applies to a different revision or a public service. If a response is incomplete, continue only independent preparation.

## Expected exposure and limits

[Worked model](s1-private-run.md#one-session-cost-model) £0.47 for the base quantities, with [additional scenarios](launch-staging-budget-approval.md#current-ledger) before host costs. Additional build, scanning, network, telemetry, tax and retention exposure remains unresolved. No hard cap. Require posted plus pending plus proposed routine exposure ≤£4, total with cleanup ≤£5 initially, reviews at £5/£10/£15, £3 protected out of £20. Stop on unknown exposure. No extra allocation requested.

## Review package

[R1 package](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/718b7dbf39854c6326923667f0d5cbb140cd6444) · Disabled. [GitHub checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50793155335) confirmed the reviewed Functions ZIP digest and preserved activation blocks. [Original package record](https://github.com/nathanboustead85-bit/SalonBook-Pro/blob/304d6b4/docs/staging-approval.md#review-package).

**Required activation diff.** A separate approval-bound release must include the exact immutable window, R1 governance and release-specific owner decisions, residual risk acceptance, external applicability review, current IAM and billing checks, fixture and cleanup references. Review and bind its final hash before execution. No request header or budget setting can turn on this package. The guard limits admission only. Verify the shared attempt counter, independent stop and deadline outside the functions. No reliance on process-local counts or automatic timeout cleanup. Verify internal reachability for both the caller and writer-to-verifier hop, including exact audience and header handling. Internal ingress may require approved VPC routing. No connector, paid network, external ingress or gateway is authorised. If either path is absent, hold and price the missing dependency.

## Exact S1 scope and missing release facts

**Proposed target.** Only boustio-staging, europe-west2, Firestore boustio-synthetic. Three new private Gen 2 HTTP functions on Node 22, request billing, 256 MiB, 1 CPU, min 0, max 1 per service, concurrency 1, timeout 15 seconds. No overwrite or broad Firebase deploy. No new public route, Hosting change, rule change, App Check enforcement, GitHub role change, service key or production contact.

| Entry point | Account prefix at boustio-staging.iam.gserviceaccount.com | Invocation boundary |
|---|---|---|
| stagingCalendar | boustio-staging-calendar | Dedicated S1 job caller only, synthetic reads and reviewed revocation lookup |
| stagingBookingWriter | boustio-staging-booking-writer | Same job caller, exact synthetic role, no delete or Auth admin |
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

**Proposed stop agreement.** Before any paid operation, demonstrate a controller independent of the job can cancel builds, block further dispatch and confirm exit from separate telemetry. Proposed limits are a heartbeat every 5 seconds, stop on 10 seconds without telemetry, no new dispatch after stop and every exit confirmed within 30 seconds of the trigger. Record request and exit times against a separately captured worker inventory. Missing confirmation is an incident. Keep the latch closed across restart. These are proposed limits pending agreement. A function timeout cannot guarantee termination. The [G7 stop protocol](phase78-4-cloud-stop-verification.md) remains mandatory.

1. Freeze baseline policies, services, revisions, invokers, billing, artifacts and rules. Abort on name collision, wrong project, uncertain isolation, unsupported ingress or missing stop control. One build per service. Verify private access, identities and telemetry before testing. Do not send credentials through GitHub.
2. Start a **15-minute maximum** invocation window. Use one supervised caller, no automatic retries and a counter reserving internal hops before dispatch. Six calendar attempts maximum including valid, foreign, expired, revoked, disabled and missing session checks. Up to three writer attempts each reserving one verifier call for an approved synthetic create, identical replay and conflicting request. **12 total including failures.** Stop before any additional call. Record policy decisions separately. An end-user denial alone does not establish platform IAM denial. No device traffic in this allocation.
3. Order valid calendar and writer cases before any session revocation. The current runtime pins a single test owner. Verify exclusive fixture ownership first. Obtain fresh controlled sessions where needed. Do not disable, reset or delete a pre-existing identity. If the pinned account cannot safely support a test, record the gap and require a reviewed disposable fixture revision. Do not relax identity matching.
4. Only with approved seeds and writes, verify one 30-minute appointment, one receipt and six locks, unchanged on replay and no second booking on conflict. Stop on any unexpected outcome. This small exercise cannot prove simultaneous concurrency, every IAM condition, physical operation or all G7 failure scenarios.
5. At failure or expiry stop dispatch, verify worker exits independently, revoke only authorised temporary invokers and confirm no further changes. Preserve the stop latch. Remove only the new functions and verify backing resources. Use version-checked deletion for unchanged session-owned children then parents and exclusively created test users. Remove approved temporary grants, image versions and source objects. Quarantine mismatches. No bulk deletion, shared service shutdown or policy replacement.
6. Compare the before and after inventories. Retain redacted evidence and deletion receipts. Check delayed billing after posting and again on the next statement. Resolve orphan resources and unexplained cost before another run. Follow the [full rollback sequence](G1-STAGING-VERIFICATION-PROPOSAL.md#stop-rollback-and-cleanup).

## One Samsung session

**Schedule once after operator clearance.** Allow about 35 minutes. Require working independent observation, a coordinated synthetic second client and verified cleanup before the sole owner starts. Combine tests only when the same protected candidate supports them. Connected device requests need an approved route, separate request count, cost allowance and physical-demo clearance before scheduling. Never share backend credentials with the phone. Device testing cannot replace control-plane or independent review.

- [ ] **0–5 min · Safe start, G1/G4.** Operator supplies signed build, package, version, hash and staging target. Check against the handover and Settings → Apps. Stop if Android offers to update an existing app. Never clear, update or uninstall DEV. No installation of the disabled staging, offline-only or emulator package for connected proof. Record Samsung model, Android version, UTC, build and private session reference. Operator confirms provider registration, attestation result, restrictions and unchanged enforcement.
- [ ] **5–12 min · Account privacy, G2/G3.** Use synthetic A. Check verification and intended calendar. Background and resume. Sign out, press Back, then sign in as synthetic B. Confirm no A appointments, history, cached previews or notifications. Operator verifies authorised isolated client allow and cross-owner denials separately. Keep synthetic deny-all rules intact.
- [ ] **12–22 min · Booking, G3/G5.** Return to A. With the approved automated second client, request the same synthetic slot. Expect one winner. Interrupt connectivity only on the disposable test path, reopen and reconnect, then retry the same request. Expect the same receipt and one appointment. Check reschedule and cancellation only where approved and implemented. Record calendar and lock reconciliation privately.
- [ ] **22–28 min · Recovery, G2/G6.** Use prepared expired recovery and revoked synthetic sessions. Confirm reauthentication, old link rejection and no session crossover. Operator checks rate-control evidence without a request burst. Verify payment and messaging actions stay unavailable. Where a local preview is supported, deny microphone access then switch chats during an empty recording. No personal media, message or charge.
- [ ] **28–35 min · Exit, G5/G7.** Check offline calendar, reconnect and restart. Sign out and confirm no private history. Operator stops the session, confirms telemetry, no retries and exact cleanup. Remove only the disposable package if approved. Preserve both original DEV appointments, all existing customer records and Boustio Signature Design 1.0.

Stop on wrong data, unexpected access, paid prompts or active live features. Record only a redacted failure reference. For each item keep UTC, build, expected and actual result, evidence link, reviewer and any retest. Mark unsupported steps pending. A single Samsung cannot prove unsupported-device fallback across the device fleet.
