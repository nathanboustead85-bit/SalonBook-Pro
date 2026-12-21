# Boustio private staging approval request

21 December 2026 UTC · Request S1 · **Budget approved. Deployment decision pending. Hold execution.**

[Live gate report](launch-progress.md) · [Samsung session](#one-samsung-session) · [Technical plan and ten G1 findings](G1-STAGING-VERIFICATION-PROPOSAL.md#what-still-needs-proof)

## Owner decision in one place

**HOLD · deployment approval deferred, notification trial retired before creation.** [Technical details, scoped permissions, checks and rollback](s1-private-run.md) · [Ten G1 findings](G1-STAGING-VERIFICATION-PROPOSAL.md#what-still-needs-proof). Only the exact completed [approval record](#final-approval-record) can authorise the [A–D selections](#deployment-decision-form). No production, public services, real records, existing DEV appointments, UI changes, paid reviewers or load work.

### Who can approve

| Source | Effect |
|---|---|
| [Owner verification](owner-verification.md) and [handover](phase78-8-review-handover.md) | Owner can collect and assess evidence, witness technical outcomes, accept cost and decide readiness. Older generic reviewer instructions do not mandate hiring anyone. Automated checks can substantiate individual observations. |
| GitHub API readback, 21 Dec 2026, repository environments and effective integration branch rules | Function deployment, hosting release, read-only verification, staging and staging auth each list the owner as sole required reviewer, prevent_self_review false and administrator bypass disabled. Owner may review eligible jobs. Branch rules returned deletion and non_fast_forward. No second person imposed by those settings. Preserve branch restrictions, environment approval and all other controls. |
| [Phase 51 checklist](security/phase-51-consolidated-verification.md), [G1 register](../security/phase51-consolidated-gates.json), [Phase 78.2 findings](phase78-2-security-review-findings.md) and [repository limits](../AGENTS.md) | R1 prospectively replaces the internal human sign-off only. Keep the original technical criteria. No external mandatory reviewer known to the owner. Required or uncertain external review blocks this path. |
| [S1 admission code](../verification/s1/window.cjs) and [entry point](../verification/s1/index.cjs) | This particular package is disabled. Its local guard requires distinct decision references before admission. Reference strings cannot authenticate a reviewer. No fabricated approvals. An external supervisor can be operated by the owner if independent of the job. No separate human shutdown operator requirement was found. |

Generic cloud alert delivery and cancellation safeguards apply to this chargeable trial. They are separate from the ten IAM findings. The existing [watchdog](../verification/s1/watchdog.py) requires verified delivery. Do not generate charges to test it.

### Samsung actions now

### First private exercise decision

**Owner approval in principle · execution withheld.** The sole owner accepts sequencing real Cloud Billing delivery at G7. For S1 only, substitute an independently measured, owner-received and acknowledged operational expenditure alarm after its live verification. No Google budget event is claimed. Never trigger spend for evidence. Preserve existing role email alerts. A genuine Google Cloud Billing receipt is mandatory for G7 even if every S1 drill succeeds. No Deny Admin, Pub/Sub setup, new reviewer or support ticket is needed to adopt the sequencing. R1, protected environments and all security controls remain in force.

**Candidate [986dc64](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/986dc6419cde9f16186a32ad0099810605ca2a97) · HOLD.** [Meter contract and preconditions](s1-private-run.md#independent-expenditure-monitor) · [cost calculation](launch-staging-budget-approval.md#independent-observer-scenario) · [offline run](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50816716748). The release digest is unset. This is a review build. Neither a passing workflow nor a support answer constitutes runtime verification.

**One private owner handoff, no configuration edits.** On Samsung use the staging project → Billing → linked account → Reports. Filter to Boustio Staging only, this month, group by service. Record GBP amount, time and whether any unexpected service appears. In Billing → Pricing if visible, check currency, contract pricing or scan-tier differences for regional Run jobs, Build, Artifact Analysis and transfer. Do not change permissions for pricing. Check existing private policy and signing evidence against the [ten rows](G1-STAGING-VERIFICATION-PROPOSAL.md#what-still-needs-proof). Return only the redacted values below. Unknown is acceptable and keeps that item open. No screenshots, secret IDs, records, raw policies or repeat Cloud Shell commands. A fresh execution-time baseline will still be required. Billing support is optional for G7 only.

```text
Staging-only GBP / report time / unexpected services
London pricing or scanning exceptions known / unknown
Existing private effective-policy, signing and DEV/production exclusion records available / missing
Existing evidence that the pinned staging test identity is disposable and synthetic / unknown
```

### Sequencing review across seven gates

External platform constraints come from [Google billing](https://cloud.google.com/billing/docs/how-to/budgets), [Firestore](https://firebase.google.com/docs/firestore/manage-databases#manage_access_permissions), [Cloud Run networking](https://cloud.google.com/run/docs/configuring/vpc-direct-vpc) and configured GitHub environment rules. The seven decisions and test order are internal. No new legal requirement is inferred. The [Phase 51 criteria](security/phase-51-consolidated-verification.md), [technical handover](phase78-8-review-handover.md) and [R1](owner-verification.md) govern acceptance. These proposals preserve every distinct expected result.

| Gate | Requirement retained | Proposed ordering and reuse |
|---|---|---|
| G1 | Effective isolation, actual attached identities and denied access, authenticated calls, signing and protected-project exclusion | Require pre-existing permission and route review before release. Bind generated IDs, digests and actual effective policies after creation but before invocation. Collect traffic evidence during the bounded exercise. Never require successful traffic as a precondition for creating its first endpoint. |
| G2 | Verified, unverified, expired and revoked sessions, logout, rate limits, recovery and no account crossover | Use one timestamped A/B switch for G2 and G3 with separate assertions. Test destructive session invalidation last using separate disposable identities so it cannot invalidate the baseline. |
| G3 | Published release match, positive owner access and cross-tenant denials | Deny-all synthetic cannot show a positive owner result. Preserve it. Require a separately isolated approved rules fixture or a matching dated staging record. Never direct a client to the private S1 endpoint or use default customer data to fill the gap. |
| G4 | Genuine provider registration, key restriction and device results, rollback with enforcement off | Review existing metadata before the device session. Reuse the signed build identity. Demonstrate unsupported-device behaviour separately if the Samsung is supported. Do not enable enforcement as proof. |
| G5 | One winner under contention, replay, recovery, reschedule, cancellation and no stale lock | Reuse only matched booking receipts. A serial replay cannot establish concurrency. Keep the second client isolated and the performance hold intact. Do not add requests to S1. |
| G6 | Disabled deployed payment and messaging routes, tenant and abuse boundaries, media limits, quotas, retention | Review disabled configuration now. Provider transactions and actual sends belong to separately authorised activation work. No paid transaction or real message is needed for disabled-state review. |
| G7 | Real Billing receipt, audit, key retirement, operational alarm, independent shutdown, worker exit, restore and cleanup | Verify a no-data alarm and prearmed independent observer before workload dispatch. Collect in-flight cancellation, exit and cleanup after authorised creation. Reuse exact receipts, never an offline simulation. Keep G7 open if a natural billing event never arrives. |

**Scope conflict.** The 35-minute Samsung checklist is a later connected-client session. The 900-second internal job has no public mobile endpoint. Do not stretch the timer, expose an endpoint, or count the phone checklist as S1 traffic. Pre-stage installation and offline review once. Combine connected tests only within an approved route and window. One acknowledgement of an alarm cannot renew owner presence automatically.

#### Delivery decision and owner action

**21 December 2026 · S1 on hold.** The current £10 staging budget is correctly scoped. Selected recipients confirm configuration. No received event is recorded. The displayed £0.00 lacks a staging-only refresh. No notification infrastructure was started. No new IAM or deployment approval requested.

| Route | What Google supports and what would count | Permissions, cost and owner action |
|---|---|---|
| Existing role email | [Recipient guidance](https://cloud.google.com/billing/docs/how-to/budgets-notification-recipients) and [budget guide](https://cloud.google.com/billing/docs/how-to/budgets) say email is threshold driven. £5, £9 and £10 actual or £8 forecast must naturally trigger. No email is expected without usage. [Budget API methods](https://cloud.google.com/billing/docs/reference/budget/rest/v1/billingAccounts.budgets) document no test-send or resend. | £0 incremental to receive. Existing eligible owner mailbox and budget view only. No threshold, role or subscription edits. Check an original against the budget, period and matching event only if one arrives. No repeat inbox check needed now. |
| Monitoring email | Linking a verified address still requires a budget threshold. A channel test alone cannot demonstrate an event from Billing. | Would require budget update and channel access. No link, channel creation or additional spend recommended. |
| Periodic [Pub/Sub status](https://cloud.google.com/billing/docs/how-to/budgets-programmatic-notifications) | Google sends status several times daily even at zero usage. Initial delivery can take hours. A status without a threshold proves neither a threshold nor email. [Publish and Pull are excluded from audit logging](https://cloud.google.com/pubsub/docs/audit-logging). Turning on extra logging cannot authenticate the publisher. | Existing-budget link needs billing.budgets.get/list/update and pubsub.topics.list on the target project via the billing-account path. Granting publisher needs topics.setIamPolicy. Existing owner access has not proved all billing rights. The inherited grants described below prevent exclusive publication proof. £0.01 planning only. No creation, Deny Admin, separate project or extra roles. |
| Billing support | [Google offers free billing and payments support](https://cloud.google.com/support/docs/get-billing-support). Only Google can clarify undocumented account-specific delivery diagnostics. It cannot certify our IAM, release or shutdown. | £0 via existing Billing Account Administrator. Project Owner alone does not establish this. No paid technical support or new grant. |

**Optional G7 enquiry only.** From Boustio Staging open Billing → linked account → [Billing support](https://console.cloud.google.com/support/chat) → Get billing support. Select the linked account privately if prompted. Paste the following once. If unavailable, use the free Billing Assistant guidance only. Return only the redacted answer or “admin access unavailable”. No billing IDs, screenshots, headers, customer data or raw messages. No request has been sent.

> We have an existing single-project GBP 10 monthly alerts-only budget. Both role email options are enabled, actual thresholds are 50%, 90% and 100%, forecast is 80%, and no email has arrived at displayed GBP 0.00. Does Cloud Billing offer an official zero-usage test or replay for this existing budget without changing thresholds, recipients, IAM or usage? Can you confirm whether an alert event ever occurred and whether you can distinguish dispatch, bounce and delivery for my recipient role? If no test is supported, is there a documented Billing-origin receipt or signed periodic message that a subscriber can verify independently of other Pub/Sub publishers? Please identify minimum viewing permissions and any charges. Advice only. Please make no account changes and do not open paid support.

A support response, send record or bounce is not a received threshold. If Google confirms no qualifying zero-use test, close the enquiry. Do not repeat it or wait for a spontaneous alert with no usage.

### Which requirements govern the first run

* **Google platform.** Workloads require enabled dependencies, supported networking, identities, permissions and billing eligibility. No reviewed Google deployment instruction requires prior receipt of a budget email or exclusive Pub/Sub publication. [Direct VPC requirements](https://cloud.google.com/run/docs/configuring/vpc-direct-vpc) include a subnet of /26 or larger. Budgets do not grant execution authority or enforce the £20 total.
* **Owner and technical controls.** Keep sole-owner R1, private access, synthetic isolation, full effective permission evidence, approved costs, monitoring, independent stopping, rollback, protected data and final release approval. [Phase 51](security/phase-51-consolidated-verification.md) separates IAM in G1 from operations in G7. [Phase 78.8](phase78-8-review-handover.md) retains delivered alerts for G7. Existing records and non-chargeable review can progress without a threshold. No gate sign-off follows from configuration.
* **Revised internal timing.** A threshold-only rule would require £5 actual before a £4 routine exercise. The [assembler](../verification/s1/activation.py) and [signal validator](../verification/s1/operations.py) now support a separate operational proof in the disabled candidate. The original [threshold validator](../verification/s1/supervisor.py) stays separate. All financial, technical, authentication and release-specific safeguards still apply. No first exercise or G7 decision is approved.

### Remaining work by dependency

All prices are incremental planning figures. Rows share the same exercise and must not be added. [Permission boundaries](s1-private-run.md#permission-review) and the [ten acceptance rows](G1-STAGING-VERIFICATION-PROPOSAL.md#what-still-needs-proof) remain authoritative. Permissions listed here describe functions, not grants to apply.

| Obstacle | Least-privilege resolution | Cost and manual involvement |
|---|---|---|
| G1 inherited access, impersonation, federation and protected projects | Compare existing private membership, allow and deny, principal boundary, keys, signing, actAs, WIF and environment records at the same revision. Existing records need no API permission. If absent, staging-only getIamPolicy, role/provider/key metadata and repository environment reads need review. No DEV or production request. | £0 for records. Owner privately reconciles gaps and records redacted decision references once. |
| G1 default and synthetic separation, calendar, writer, verifier and client rules | Database-target policy evaluation was inconclusive. Project matches cannot substitute. Reconcile named conditions, actual role contents and published rules against effective records. Preserve calendar synthetic get/list, writer get/create/update, database metadata rights as required, Auth lookup only for calendar and verifier, writer-only verifier invocation. Resolve extra viewer permissions. Prove default denials by policy only. Require live synthetic positive and negative outcomes including replay and direct client denial. | £0 records. Paid synthetic database within S1. Owner supplies existing authoritative decisions or authorises exact isolated fixtures later. |
| G1 runtime identities and private path | No matched runtime/revision receipts. Verify service accounts, digest, invokers and correlated requests. Five unlisted APIs and unconfirmed network/DNS need the separately approved [control decision](#consolidated-s1-control-decision). Limit serviceusage.services.enable to reviewed changes, role-specific actAs, jobs.run and routes.invoke to approved resources. | Shared S1. Owner reviews exact names, activation diff and cleanup once. No public endpoint. |
| G1/G7 presence and independent telemetry | No trusted live owner action or producer for current inventory and unposted usage. Restrict conditional storage.objects.create/get/delete to approved per-signal objects as needed. Observer needs scoped resource reads, monitoring.timeSeries.list, logging.logEntries.list and billing report access. No receipt or credential sharing. | See observer scenario. Actual tariffs and producer wiring unresolved. Owner must stay present in the supervised window. No background timer simulates presence. |
| G1/G7 independent cancellation | No observer covering submission through registration of every build, including controller bootstrap. Obtain a pre-existing independent host or a separately costed bootstrap design, native timeouts and exact operation receipts. Require cloudbuild.builds.get/update, run.executions.get/cancel and operation reads with verified scope. Do not assume update is cancellation-only. | £0 design. See observer scenario below for proposed job costs. Independent startup protection unconfirmed. Owner witnesses bounded live cancel and exit after approval. No additional shutdown features proposed. |
| G7 costs, audit, secrets, rollback and authority | Check private branch and environment restrictions, audit coverage, credential remediation and retirement records, key metadata and exact cleanup receipts. Restrict deletion to approved created inventory. Reconcile staging-only gross GBP, shared allowances, unposted use, scans, retention, transfer and cleanup. | £0 records. Owner reviews ledger at £5/£10/£15, suspends on uncertainty, verifies no workers, resources or temporary access remain and rechecks delayed charges. |
| G2 and G3 | Device session expiry, recovery, logout and cross-tenant access still lack matched evidence. Use synthetic A/B sign-ins, an approved isolated owner-positive rules fixture and controlled revocation by the authorised fixture operator. Never change synthetic deny-all to force a pass. | £0 offline records. Live reads, writes and Auth usage unpriced outside S1. One shared Samsung session once eligible. |
| G4 | Missing release provider, supported and unsupported device results and key restrictions. Use existing registration, key restriction metadata and App Check read access only. No enforcement change. | £0 record review. Owner checks separate signed test install. Require existing unsupported-device evidence or an additional eligible device. |
| G5 | Replay cannot prove concurrent conflict, cancellation, rescheduling or recovery. Approved second synthetic client and bounded fixture operations only. Keep load hold. | £0 source comparison. Live operations need a separate measured estimate. Same Samsung session where possible. |
| G6 | Disabled deployed state, tenant controls, quotas, media retention and abuse review remain. Use read-only deployment configuration and existing policy evidence. No provider keys, payment, message send or activation. | £0 records. Owner confirms deployed disabled state and outstanding risks. |

**Earlier scenario excluding independent producers, superseded.** [Ledger](launch-staging-budget-approval.md#current-ledger) models £0.81 with zero scans, £2.37 with five, £3.93 with ten and £4.24 with eleven. These scenarios use illustrative conversion and tax. Ten leaves only £0.07 before the £4 routine limit. No reliable maximum for bootstrap, signal hosting, managed builds, late charges or total live G2–G7 cost. Preserve £1 initial cleanup margin inside £5 and £3 cumulative contingency inside £20. No deployment decision until all quantities are bounded.

### Completed owner checks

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

[Archived conditional steps](https://github.com/nathanboustead85-bit/SalonBook-Pro/blob/80d0f61a398ac6456a49a7fd49c9b7d845a9cefa/docs/staging-approval.md#samsung-actions-now) are retired. Do not run them.

**Consolidated private evidence list.** For existing records below supply only an opaque reference and outcome if available. Missing records can be marked unknown together. Never post private evidence to public GitHub or change permissions to collect it.

| Existing private record | Decision it supports |
|---|---|
| Project and resource allow/deny policies, ancestry, groups, conditions, principal boundaries, organisation constraints and service agent defaults | Effective grants, permitted API changes and side effects. Check default network creation and automatic default-account grants. |
| Service account policies, custom role definitions, key metadata, federation provider restrictions, protected environments, actAs, token and signing audit coverage | Exactly who can invoke, build, deploy, delegate and sign. Include policy versions and visibility gaps. |
| Effective policy decisions for synthetic and default databases, Auth, DEV and production, plus published rules release references | Only named synthetic rights permitted. Policy records only for protected environments. No real data queries. |
| London routing, address overlap, firewall hierarchy, DNS, existing names, active triggers, retention, audit sinks, scanning and quota settings | Approve precise network, cleanup ownership and upper exposure. No provisioning for evidence collection. |
| Billing and notification records | £0 and no email already recorded. Refresh project-scoped charges, tax, unposted estimates and cleanup provision at execution. |

### API and routing decision

#### Consolidated S1 control decision

Project boustio-staging (1035453677284), London europe-west2, boustio-synthetic only. Compare the [operator permission table](s1-private-run.md#permission-review) with actual policies before approval. The five requested APIs absent from the enabled list are compute.googleapis.com, run.googleapis.com, cloudbuild.googleapis.com, artifactregistry.googleapis.com and secretmanager.googleapis.com. No other activation requested. Container Analysis and Container Scanning were absent too. Check automatic dependencies and pricing before execution.

The current templates reference two unlisted accounts, boustio-staging-s1-caller and boustio-staging-s1-builder. Confirm absence and any prior ownership before proposing creation. Keep them keyless and separate. No runtime account recreation, default account substitution or broad role grants. Limit caller invocation to calendar and writer, read access to the exact lease object and session secret. Restrict builder to source read, private artifact build and log output. Retire only session-created identities after all dependent resources are gone. Require before and after policy comparison. Zero explicit project audit configurations leaves Data Access log coverage unresolved. Confirm existing evidence coverage before proposing any log configuration or charges.

Check [service agents](https://cloud.google.com/iam/docs/service-agents), default network/account side effects and scanning first. No blanket grants. No connector, VM, NAT, public invoker or production change.

### Private route amendment

Propose one fresh custom VPC, one non-overlapping /26 subnet with Private Google Access, three egress rules, one private repository, one protected bucket, one session secret, one job and three internal functions. Writer and job use Direct VPC all traffic. One task, no retry, 15 minutes maximum, six calendar requests and optionally three writer requests and three internal verifier calls. Verify identities, effective denials, routing, matching releases and cleanup separately. Published synthetic rules stay deny-all. Never assume the deployment covers every G1 finding. [Historical alternatives and prior estimates](https://github.com/nathanboustead85-bit/SalonBook-Pro/blob/bab2004/docs/staging-approval.md) are superseded.

### Deployment decision form

The operator must fill the [final approval record](#final-approval-record) first. Then use one dated decision with the exact activation revision, UTC window and evidence references. Each selection is independent.

- **A · Private deployment** — list independent build observer and usage producer with separate execution ceilings, verified image, identity and cleanup for each if selected. Include a separate opt-in 1,200-second controller job alongside one 900-second verification job with Direct VPC egress, the named three functions in this request and the bounded read checks. No replacement of an existing service.
- **B · Control changes** — default none. Explicitly include temporary controller identity, narrowly scoped storage and cancellation permissions and separate feed publishers if used. Explicitly approve or decline each attached IAM, API, networking, budget or monitoring change. If existing rights or connectivity are insufficient, stop.
- **C · Synthetic fixture** — approve or decline only the manifest-bound creation, booking replay and conflict checks. Even a calendar read requires two newly created synthetic fixture documents. Without authorised seeding, hold the run. Booking writes require an explicit opt-in within C. Never use an existing customer or DEV record.
- **D · Teardown** — authorise removal of only the listed new resources, session grants, fixtures and artifacts. Require this before creating anything. No permission to delete a pre-existing resource.

No approval applies to a different revision or a public service. If a response is incomplete, continue only independent preparation.

## Expected exposure and limits

[Current observer scenario](launch-staging-budget-approval.md#independent-observer-scenario) £2.58 with five scans, £4.14 with ten before cleanup. Count bootstrap, upload, retries, tax, billing lag, retained artifacts and recovery. No hard cap. Require posted plus pending plus proposed routine exposure ≤£4, total with cleanup ≤£5 initially, reviews at £5/£10/£15, £3 protected out of £20. Stop on unknown exposure. No extra allocation requested.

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
- [ ] Actual GBP estimate including tax, remaining allowances, existing spend, verified independent operational alarm and owner acknowledgement, preserved budget configuration, independent stop evidence and approved maximum. Record start and end UTC and unattended expiry. No overspend authority.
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
