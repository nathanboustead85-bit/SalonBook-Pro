# Owner verification · G1–G7

**Current direction · 21 December 2026 UTC.** The owner approved £20 in total across seven gates with £5 initially allocated and £3 reserved for contingency and cleanup. Gate allocations are flexible. Apply the [S1 approval and Samsung session](staging-approval.md) and [spending review](launch-staging-budget-approval.md). Keep every technical and independent control. No paid reviewers, blanket deployment, cloud permissions, production or live data changes are authorised. Continue eligible work in parallel. Reuse valid results and retest affected changes only. Close each gate separately when its documented evidence and required decisions are complete.

**Earlier owner decision, retained for context · 21 December 2026 UTC.** The owner verifies all seven gates and makes the owner-readiness decision for each. Codex prepares evidence, runs authorised checks, records gaps and retests fixes. No paid reviewer, paid workflow capacity, new billing, paid tests or activation is authorised. Use existing access and free capacity only. If cost or access is uncertain, use offline evidence where possible and leave the affected check pending.

This changes who performs the owner review. In older handovers, the owner can perform the evidence collection, assessment and witnessing described for reviewers. Record those observations as owner-verified. No separate hire is required. Keep the original criteria and every technical check. Preserve protected environment approvals, separation of duties, applicable independent controls, security tests and the [release register](../security/phase51-consolidated-gates.json). Never use an owner observation to populate an independent approval field. Where a control requires a separate party, leave it pending unless independently satisfied at zero cost. Pilot, expenditure, production and launch each need separate authority.

## Gate 1 sequencing decision

**ADOPTED · 21 December 2026 UTC · governance only.** The sole owner approved the [four-step proposal at dad9c28](https://github.com/nathanboustead85-bit/SalonBook-Pro/blob/dad9c2844d63c3edddf39bf9c88e76ffd322332d/docs/staging-approval.md#gate-1-critical-path). Follow [the current sequence](staging-approval.md#gate-1-critical-path). Verify prerequisites and independent startup protection, prove controls alone on isolated inert targets, conditionally verify private staging, then clean up and reconcile costs before an owner closure decision. Retain all ten findings, every technical safeguard, the £5 initial allocation, £20 overall limit and £3 protected contingency. This decision grants no expenditure, cloud changes, permissions, deployment or gate closure. The owner retains final deployment approval.

**21 December 2026 UTC · conditional only.** The owner accepted the [inert controls-only option](phase78-4-cloud-stop-verification.md#correction-and-transaction-reconciliation) in principle subject to correction and verification. No eligible target or priced outer deadline has been demonstrated. The original 30-second rule remains active in full.

## S1-B1 billing evidence sequencing

**ADOPTED · 21 December 2026 UTC · governance only.** This prospective amendment changes the timing of one item of evidence for the first private S1 exercise. R1 remains in effect. [Technical implementation](../verification/s1/activation.py) · [operator checks](s1-private-run.md#independent-expenditure-monitor) · [deployment record](staging-approval.md#final-approval-record).

1. Prior receipt of a genuine Google Cloud Billing email is not required for this one exercise if the operational safeguards below are independently demonstrated before dispatch. Preserve the £10 budget, existing thresholds and recipients. Record the linked scope and eligible recipient roles. Never spend to generate an alert.
2. Require an authenticated independent usage source and a real owner-acknowledged alarm drill, evidence of loss-of-feed stop and recovery, current inventory and tariffs, full allowance for unposted commitments, independent observation before build submission, bounded cancellation and verified cleanup authority. Refuse dispatch on uncertainty, missing evidence, expired owner presence or cost drift. Do not use a simulated pass or a support response as operational evidence.
3. Require the same release-specific owner approval, reviewed revision and one-use session. Pin the decision only after evidence verification. Bind billingSequence S1-B1 and operationalProof to that decision. Its notificationReference identifies the operational alarm receipt only. Approval of this text cannot authorise deployment, new permissions, APIs, test spending or activation. If evidence is absent, stay on hold. No automatic substitution or extension to subsequent exercises.
4. Keep the initial £5 allocation including £1 initial cleanup margin, £20 cumulative ceiling, £3 protected contingency and reviews at £5, £10 and £15. Stop routine activity before crossing £17 or earlier if costs are uncertain. Alerts and planning estimates cannot enforce this ceiling.
5. **G7 still requires genuine Google Cloud Billing notification evidence.** Preserve the delivered original, account and budget match, source, timestamps and owner verification privately. Commit only redacted references. A verified periodic status can show programmatic delivery only. It cannot establish a triggered threshold, email receipt or all of G7. Keep the existing threshold evidence requirement. If no eligible event occurs, leave that finding open. No control, device check or gate decision is waived.

**Decision recorded.** The sole owner explicitly approved S1-B1 as proposed in [0b6291d](https://github.com/nathanboustead85-bit/SalonBook-Pro/blob/0b6291d/docs/owner-verification.md#s1-b1-billing-evidence-sequencing). The five clauses above are unchanged. Pub/Sub is outside the prerequisites for the first controlled private exercise. Keep the original £10 alerts. All seven gates remain open. No workload, expenditure, permissions, deployment, cleanup or production action is authorised by this amendment. The release pin stays unset pending separate owner approval.

### Google Cloud Billing Support response

Recorded 21 December 2026 from the sole owner's summary of a response received from Google Cloud Billing Support. The original correspondence was not supplied for independent inspection. No case identifiers, account details or raw messages are included. This is supporting governance evidence only. The enquiry is complete.

- Support advised that genuine alert emails cannot be generated on demand at zero expenditure. It does not provide budget email delivery logs or failure reporting. Budget configuration and recipient IAM roles can be checked.
- Support confirmed that Pub/Sub receives genuine periodic budget status messages even at zero spend. Authenticity depends on IAM limiting publication to the Cloud Billing service agent. Basic message inspection requires no elevated administrative role.
- Support indicated that checks can be free within applicable allowances. Remaining shared allowance and the actual cost of any future configuration are unverified.

[Budget recipients](https://cloud.google.com/billing/docs/how-to/budgets-notification-recipients) · [Programmatic updates](https://cloud.google.com/billing/docs/how-to/budgets-programmatic-notifications) · [Pub/Sub access control](https://cloud.google.com/pubsub/docs/access-control) · [IAM inheritance](https://cloud.google.com/iam/docs/resource-hierarchy-access-control) · [Pricing](https://cloud.google.com/pubsub/pricing).

### Least-privilege decision

For an existing approved pull subscription, pubsub.subscriptions.consume is the delivery permission for pull and acknowledgement. Subscription metadata readback needs pubsub.subscriptions.get. The consumer needs no publisher or IAM administration power. Creating or linking resources is a separate operation. A verifier must check the exact subscription, target topic, original resource creation and linkage times, trusted service identity, scoped budget, effective grants and absence of other readers or control paths through receipt. Preserve and compare private policy snapshots. The [reader](../verification/s1/billing_delivery.py) rejects missing attestations. It cannot discover or authenticate IAM by inspecting a payload.

At 13:20:07 UTC the [owner evidence](staging-approval.md#completed-owner-checks) showed unconditional project grants to publish for the Owner and Rules agent pattern and subscription access/control for the Functions agent pattern. At 13:40:38 UTC the direct deny inventory returned zero. No evidence neutralises those inherited grants. Adding an exclusive-looking topic binding cannot remove them. The project had zero topics and subscriptions. There is no existing isolated destination to inspect.

**Decision** — no Pub/Sub test in the current project under the existing constraints. No Deny Admin, basic-role removal, agent changes, budget edits, test publishes, additional project or paid workaround. Reconsider only if an authorised destination with independently verified exclusive access becomes available. Do not alter existing permissions to manufacture evidence. Prefer a naturally delivered original email through the existing channel. No trial started and no cleanup timer exists.

## R1 governance review · 21 December 2026

**R1 adopted · 21 December 2026 UTC.** The sole owner explicitly approved R1 and separately declared no known external mandatory reviewer requirement. This is an owner statement, not an independent legal finding. It authorises the governance change only. It does not accept any release risk or authorise a deployment. See the [R1 decision record](r1-decisions.json) and [preserved proposal](https://github.com/nathanboustead85-bit/SalonBook-Pro/blob/304d6b4/docs/owner-verification.md).

**Scope.** For future G1–G7 decisions R1 supersedes only the internally imposed second human sign-off in [Phase 51](security/phase-51-consolidated-verification.md) and [Phase 78.2](phase78-2-security-review-findings.md). Historical reviews and register values remain intact. This amendment takes precedence over earlier internal reviewer wording. Keep all technical findings, independent controls, protected environments and approval boundaries. If any external obligation emerges or becomes unclear, suspend affected owner-only decisions and obtain the applicable review before proceeding.

**Adopted replacement for internal human decisions only, G1–G7.** Apply per gate and per revision. Owner remains accountable. Record all of the following in a dated, redacted GitHub decision linked to the exact source and evidence revisions.

1. Owner identity reference, UTC, gate, staging scope, candidate digest, change set and explicit decision. Use owner-verified status only. Keep independentApproval false absent genuine separate approval.
2. Reproducible workflow and test references covering each original technical criterion, expected and actual results, negative cases and raw evidence locations held privately. A skipped or simulated check cannot fill a live requirement.
3. Least-privilege and isolation decisions for all affected identities, effective policies, prohibited operations and protected resources. Preserve environment protections and access boundaries. No self-granted access.
4. Verified cancellation, notification delivery, bounded exposure, rollback and reconciliation. Before a trial require readiness evidence. For closure require actual runtime and cleanup results. Do not require the run's own evidence before it starts.
5. State the residual loss of a second person's challenge, correlated owner error, compromised owner account, automation blind spots, delayed billing and any other residual risks. Record mitigations, owner acceptance, expiry, retest and reopening triggers. Never accept missing technical evidence or mandatory external approval as residual risk.
6. Record external obligations and their disposition. Where a person is explicitly required, retain that decision separately. Technical independence of a control, test or observation remains mandatory wherever required.
7. Preserve the decision history. Reopen on code, policy, identity, budget or scope drift. Pilot, paid execution and production authority remain separate.

**Decision boundary.** Use a separate dated owner decision for each eligible gate. The S1 permit requires distinct governance, owner, technical evidence and risk references. Independent approval remains false. Never populate an independent reviewer field with the owner or an automated run. Approval of a private S1 test does not grant launch authority.

## Recording a decision

Use the [single checklist and evidence log](launch-progress.md#one-checklist-for-the-next-available-session). For each check record the gate, UTC time, project, exact revision, method, expected and observed result, redacted reference, limitations, fixes and retest. Separate live observations from policy analysis, historical runs and simulations. Store sensitive evidence privately. Missing visibility, skipped tests, empty logs and unrelated revisions cannot establish success.

The owner may record an explicit decision for one gate when all its technical requirements have supporting evidence. Until then keep it open. Link the decision to its reviewed revision and evidence. Reopen affected checks on changes. Owner verification alone cannot grant production authority or override an unmet release control.

| Gate | Owner decision | Evidence to complete |
| --- | --- | --- |
| G1 | Open | Reconcile the ten IAM checks below, including DEV and production isolation. |
| G2 | Open | Verify account boundaries, recovery, expiry, revocation, rate limits and device sessions. |
| G3 | Open | Match published releases to tested rules and verify tenant and privileged access using approved synthetic data. |
| G4 | Open | Verify registrations, restrictions, build behaviour, device support, monitoring and rollback. Leave enforcement unchanged. |
| G5 | Open | Verify concurrency, retries, cancellation, recovery and latency. Retain the 500 and 1,000 client hold. |
| G6 | Open | Verify disabled payment and messaging services, isolation, quotas, abuse controls and retention. |
| G7 | Open | Check credentials, alerts, audit delivery, release controls, shutdown, restore, rollback and pilot prerequisites. |

## Zero-cost G1 decision path

**21 December 2026 · OPEN.** Start with existing records. The [launch decision](security/phase-51-consolidated-verification.md) concerns effective IAM and staging isolation. The [handover](phase78-8-review-handover.md#g1--iam-and-environment-isolation--open) specifies the cloud evidence and separate review. The [physical preflight](../staging-backend/physical-test-preflight.cjs) also requires actual runtime evidence and separate activation approval. Preserve all ten checks below. A successful preflight test can confirm that activation remains blocked.

| Order | Review using existing authorised records | Decision if missing |
| --- | --- | --- |
| 1 | Establish whether a release record identifies the deployed staging calendar reader, booking writer and separate authentication verifier. Match project, region, database, revision, runtime identity and permitted invokers. The [London inventory](#regional-runtime-inventory) returned zero Functions v2 and skipped Cloud Run. | Record unknown or never deployed as applicable. Do not treat planned identities as deployed. Keep runtime verification open. |
| 2 | Using private dated IAM reviews, reconcile human and service principals, resource policies, conditional grants, keys, impersonation and each federation restriction. Map expected and actual database access and verifier permissions to the [effective access criteria](staging-effective-iam-review.md). Include the need for unconditional Auth Viewer and any evidence of impact after Editor removal. | Preserve failures and unknown results. Do not infer denial from an empty deny policy list or approve a broad grant from its name. |
| 3 | Match existing DEV and production policy assessments against the staging identities, groups, federation and delegated access paths. Require effective isolation on both protected projects. | No live protected-project access. A staging-only inventory cannot establish this result. |
| 4 | Correlate existing workload records with signing evidence for caller, delegate and target. Match the reviewed release and time window. See [coverage limits](firebase-case-10480510.md#github-coverage-review--21-december-2026). | Keep Token Creator and restored logging unchanged. Missing calls do not resolve the dependency. |
| 5 | Link dated redacted outcomes, revision, reviewer, exceptions and retests to the evidence map. Obtain any required independent decision through an already authorised, no-cost reviewer. Then record the owner's gate decision separately. | If any required evidence or independent decision is unavailable, keep G1 open. No deployment, trial write, new logging, paid review or release approval follows from this plan. |

Keep raw evidence private. Record only an evidence reference, scope, UTC time and redacted finding. If no suitable records exist, identify the precise missing evidence before considering a separately authorised exercise. Free quota alone cannot guarantee zero spend.

## G1 evidence map

Scope is `boustio-staging`, database `boustio-synthetic`, region `europe-west2`. Keep the [ten preflight requirements](../staging-backend/physical-test-preflight.cjs) and [findings](phase78-2-security-review-findings.md). The metadata reader is separate from the calendar reader, writer and verifier.

| Check | What remains |
| --- | --- |
| inheritedPolicy | Standalone ancestry matched on 21 December. Project member screen and [direct deny inventory](#project-deny-policy-inventory) recorded. Review resource policies, conditions, principal access boundaries and the [empty post-change sample](launch-progress.md#g1-post-change-log-review). |
| runtimeIdentities | [History review](#staging-backend-history-check) complete. No deployment evidenced. All three [candidate accounts](#candidate-service-account-inventory) were enabled. Actual runtime attribution remains open. |
| calendarReader | Direct condition matched. Verify effective synthetic reads and write denial. |
| bookingWriter | Direct condition and four permissions matched. Verify effective transaction permissions and forbidden deletes. |
| defaultDatabase | Verify read, create, update and delete denial for the scoped runtimes. Do not access customer records. |
| verifier | [Direct access](#verifier-direct-access-review) matched the lookup requirement. Verify effective revocation lookup and restricted invocation when runtime evidence exists. |
| impersonation | Review key metadata, callers, account-use rights, signing targets and deployment scope. Preserve Token Creator. |
| federation | Metadata provider configuration matched on 21 December. [Environment and local workflow checks](#owner-review-update-21-december-2026) passed. Cloud decisions for each individual restriction remain outstanding. One successful run and offline checks cover only part of this. |
| protectedProjects | Verify effective DEV and production isolation using already authorised policy evidence. No live probes. |
| clientRules | Both [published sources](#published-staging-firestore-releases) matched and local denials passed. Connected behaviour remains open. |

### Owner review update, 21 December 2026

**G1 remains open.** Owner observations support direct configuration. No new Cloud Shell read is needed to repeat those observations. The self-assessment covers the evidence below. No independent approval, owner signature or deployment authority has been inferred.

**Identity checks.** [b119bae](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/b119bae1c4376df36f6a6312991d6b6464656f40) requires `verifierIdentity` alongside the calendar and writer identities in physical review evidence. Tests confirm that missing, wrong-project and substituted identities block a hypothetical otherwise complete review. The repository remains blocked on all ten formal IAM entries. This is a count of outstanding evidence fields, not a measure of work completed.

**GitHub review.** Read-only GitHub checks at 08:20 UTC found the two expected branches, one required reviewer, self-review permitted and administrator bypass disabled on the staging environment. Integration deletion and force pushes were blocked without a listed bypass. Ordinary pushes remain possible. The identity branch at `cb5a763` still required a pull request with zero required approving reviews. Neither configuration establishes independent code approval.

[580bb72](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/580bb72ba133ac42d848f9594b2b534d99e93052) checks the integration calendar and writer verification jobs and both inspector jobs. With PyYAML 6.0.3 installed, run `python3 -B -m unittest discover -s tools -p 'test_g1_workflow_scope.py'` offline. Each job matched the expected branch, repository, numeric owner and repository IDs, manual event, staging environment, provider, project and account route. All 56 single changes were flagged locally. These consist of 40 omitted or changed job conditions and 16 changes to environment, provider, account or project. The tests compare workflow source. They do not evaluate hosted credentials or prove that the cloud provider rejects each case.

The separate [Hosting inventory run](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/47190889663) failed at federation on a push. Its workflow path is outside the two recorded inspector routes. This is consistent with the restrictions but does not isolate the reason. Keep the routes unchanged. Do not broaden the provider for this job. Recheck the exact source before a future protected run.

**Local checks.** 175 Node tests, 87 Python tool tests and 26 staging IAM tests passed. A separate clean loopback Auth and Firestore run against `b119bae` on demo-boustio-sdk passed four tests with zero skips. These covered owner-scoped transactions, revocation, foreign-owner denial and concurrent booking replay. Temporary dependencies matched the manifest's Firebase Admin 13.4.0, Firebase Functions 6.4.0 and Google Auth Library 9.15.1. This resolves the earlier direct SDK version mismatch. The Firebase CLI could not fetch its informational remote configuration. Emulator tests completed successfully.

**Least privilege decision.** The pinned Admin SDK revocation path looks up the user. The verifier's observed single permission covers that lookup at the role level. The calendar's Auth Viewer role contains six more permissions. The tests do not establish that the calendar needs the entire role or that it can safely lose those permissions. Preserve both revocation checks and the grants pending effective access evidence. No role changes, signing changes, extra logging, deployment or customer data access were performed.

**Next evidence.** First use any existing, authorised, dated access assessment for the three accounts and their delegates across staging, DEV and production. It must cover conditional database decisions, restricted invocation, signing attribution and individual federation restrictions. Keep missing cases open. No confirmed runtime release was available to connect to that evidence. Without new evidence, repeating the same inventories or running more emulators cannot certify the live environment.

### First owner check after connection

Completed on 21 December 2026 at 06:01 UTC. See the [observation and limitations](launch-progress.md#verification-log-and-next-work). Keep the command for later rechecks.

Run [the read-only checker](../tools/g1_owner_read.py) in the owner's Cloud Shell from a verified revision. It checks project identity and ancestry, user-managed key metadata, the dedicated role, direct bindings, absence of direct App Engine Editor and the installed pool, provider and caller. It prints a UTC time and summaries only. No installer, role modification, key creation, customer reads or test traffic. A mismatch or unavailable read requires review. Do not rerun provisioning or enable services. A match covers only the configuration sampled at that time.

For local reproduction use `python3 -B -m unittest discover -s tools -p 'test_*.py'`. The fixture checks compare the installed configuration model to the reviewed trust plan without connecting to Google.

Run in Cloud Shell using the existing authorised staging account. Stop if the checksum fails.

```bash
(
set -e
f=$(mktemp)
curl -fsSL https://raw.githubusercontent.com/nathanboustead85-bit/SalonBook-Pro/41aacd20cadc77eb616d82aa81b6e8fe371b6d86/tools/g1_owner_read.py -o "$f"
echo "1310e4c8dc8dc0d29fff8826fc527515321e0e75a11c10f02608d52722d68dd7  $f" | sha256sum -c -
python3 -I "$f"
)
```

### Direct database roles

Owner check completed 21 December 2026 at 06:05 UTC. Both direct database conditions matched. The separate Auth Viewer grant needs review. Keep this command for future rechecks.

Use the existing owner Cloud Shell session. This reads staging project IAM, service account metadata, key metadata and the writer role. It checks both exact synthetic conditions and reports the calendar Auth Viewer grant separately. Keep any unexpected result for review. Do not change a grant. A direct binding comparison cannot establish effective database permissions, runtime deployment or verifier behaviour.

```bash
(
set -e
f=$(mktemp)
curl -fsSL https://raw.githubusercontent.com/nathanboustead85-bit/SalonBook-Pro/8fb22afdf0920fa22d3ced914c07349c91b79d7f/tools/g1_database_roles.py -o "$f"
echo "41c2e76c62653a1d6212c4e2dc49c26a8d9c0aaa13cfaca82a9172d18c0867e6  $f" | sha256sum -c -
python3 -I "$f"
)
```

### Calendar Auth Viewer scope

The calendar has an unconditional project grant of `roles/firebaseauth.viewer`. Its Firestore database condition does not constrain this role. The [disabled staging entry](../staging-backend/index.cjs) passes Firebase Admin Auth to the calendar. The [calendar service](../staging-backend/staging-calendar-service.cjs) checks the session before and after reading. The [runtime](../staging-backend/runtime-calendar.cjs) requires revocation checking. In the [Firebase Admin 13.4.0 source](https://github.com/firebase/firebase-admin-node/blob/v13.4.0/src/auth/base-auth.ts), checking revocation calls getUser. This explains a need for user lookup in the proposed code. It does not justify every permission in the Viewer role or demonstrate current deployed usage.

The [offline checks](../tools/g1-calendar-lookup.test.cjs) show that a lookup failure before reading prevents the read and a failure after reading withholds the result. Both return an uncached 401. Keep the role and revocation checks intact while evaluating the scope. Do not grant permissions or change a role during review.

**Owner observation · 21 December 2026 session, exact capture time unavailable.** Cloud Shell reported seven permissions in the GA role. The project binding was previously confirmed unconditional. No user records were requested. Predefined role contents can change. The following assessment covers the disabled calendar code at [d8b890b](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/d8b890b5ad64f6db4006f955614a16b924c421a6).

| Permissions in the observed role | Calendar review |
| --- | --- |
| `firebaseauth.users.get` | Corresponds to the revocation lookup. Even a role limited to this permission would have project-wide user lookup scope. Application checks on the synthetic owner do not constrain the IAM grant. |
| `firebaseauth.configs.get` | No direct Auth configuration read identified in the calendar flow. |
| `firebase.clients.get`, `firebase.clients.list`, `firebase.projects.get` | No direct client inventory or Firebase project metadata request identified. |
| `resourcemanager.projects.get`, `resourcemanager.projects.list` | The [identity adapter](../staging-backend/google-sdk-dependencies.cjs) resolves the project ID through GoogleAuth. Check runtime discovery dependencies before concluding either permission can be removed. |

No user mutation permission appears in this role. Other grants and actual usage remain unverified. Retain the existing binding and both revocation checks. Before considering a separately authorised change, confirm custom role support, review dependencies and assess whether a dedicated verifier can isolate lookup access. Require a rollback plan and approved synthetic retests of valid, disabled and revoked sessions. No permission change is authorised here.

Reproduce the role inventory only if the reviewed configuration changes.

```bash
gcloud iam roles describe roles/firebaseauth.viewer --format='yaml(name,stage,includedPermissions)'
```


### Custom role support

The following read-only metadata query checks whether the lookup permission appears in the staging project’s testable permissions. It makes no user lookup. Keep missing results or errors unresolved. A supported permission alone cannot establish sufficiency or approve an IAM change.

```bash
gcloud iam list-testable-permissions \
  //cloudresourcemanager.googleapis.com/projects/boustio-staging \
  --project=boustio-staging --quiet \
  --filter='name=firebaseauth.users.get' \
  --format='json(name,stage,customRolesSupportLevel,apiDisabled)'
```

**Owner result · 21 December 2026 session.** The query returned one permission, `firebaseauth.users.get`, stage GA. Neither customRolesSupportLevel nor apiDisabled was printed. [Google’s IAM schema](https://github.com/googleapis/googleapis/blob/master/google/iam/admin/v1/iam.proto) defines SUPPORTED as the default custom role support value. This supports evaluating a narrower role. GA describes the permission’s launch stage. The result does not test a role assignment or access to any record.

The [Google Auth library pinned at 9.15.1](https://registry.npmjs.org/google-auth-library/-/google-auth-library-9.15.1.tgz) checks GCLOUD_PROJECT first in getProductionProjectId. The adapter requires that variable to equal boustio-staging. This path alone does not justify the two Resource Manager permissions. Other consumers and deployed dependencies remain unverified. Retain the current grant pending an explicit IAM decision, rollback preparation and approved synthetic runtime testing. A lookup-only role still permits project-wide user lookup.

### Direct caller counts

[Read-only check](../tools/g1_direct_callers.sh) for the two service account policies. It counts unconditional Workload Identity User subject grants from the corresponding staging pool and groups every other direct grant, including conditional grants, under otherGrants. A match on the pool prefix does not verify the exact subject, provider conditions, GitHub protections or indirectly inherited rights. A nonzero other count needs classification before any conclusion. Keep raw identities and policies private.

```bash
(
set -e
f=$(mktemp)
curl -fsSL https://raw.githubusercontent.com/nathanboustead85-bit/SalonBook-Pro/9fe6046d997aefbc0f12d420afe3fb61660f8477/tools/g1_direct_callers.sh -o "$f"
echo "7c03bcb9f7519dd45110fd5d6bea0a0dbb31e02a98499755fedd8b011d5bd2fc  $f" | sha256sum -c -
bash "$f"
)
```

### Direct caller classification

The 21 December count found one additional calendar grant. This could be a different role, a conditional binding or a different type of member. It need not represent another person or confer impersonation. These policies govern access to the service accounts. The project Auth Viewer grant discussed above concerns access held by the calendar account itself.

Run the [read-only classifier](../tools/g1_caller_scope.py) with the same owner visibility. Compare the direct roles, caller categories and condition indicators to the intended workflow. A dedicated pool subject match checks the repository and environment string only. Confirm provider conditions, GitHub protections, effective grants and any other caller separately. Keep identities, policy exports and condition text private. No access changes.

```bash
(
set -e
f=$(mktemp)
curl -fsSL https://raw.githubusercontent.com/nathanboustead85-bit/SalonBook-Pro/3ce851514cbf714733a8208828b0baec5ef4ce6f/tools/g1_caller_scope.py -o "$f"
echo "9e6d22fe2b66bcdb22ad9a2559c851fcffea404d1777a9d964cc9e35414347c6  $f" | sha256sum -c -
python3 -I "$f"
)
```

### Inspector comparison

The 21 December owner classification identified an unconditional Service Account Viewer binding on the calendar account. The [staging IAM workflow](../.github/workflows/staging-runtime-iam-probe.yml) describes that account through the shared staging pool. This is a plausible use for metadata access. The first classification only reported a principal category for this grant.

The [comparison](../tools/g1_inspector_match.py) checks exact direct account policies, the shared inspector subject at project level, and a conservative metadata permission allowlist. It checks the three pools, provider inventories, issuer, subject mapping and six simple claim comparisons. The shared provider may serve other approved workflows. Complex expressions, alternate mappings and additional grants require review. A difference by itself does not establish misuse. Keep the policies unchanged.

A match does not prove runtime identity, absence of indirect grants, GitHub environment protection, actual rejection of excluded claims or production isolation. Check each line separately. No raw policy output is required.

```bash
(
set -e
f=$(mktemp)
curl -fsSL https://raw.githubusercontent.com/nathanboustead85-bit/SalonBook-Pro/03a434e4b0fc137e379d86ada65816c3fe855541/tools/g1_inspector_match.py -o "$f"
echo "fd105866383b8677f3e8389e893e826655318227048f8e0bf0437869db6ea3df  $f" | sha256sum -c -
python3 -I "$f"
)
```

### Three configuration differences

The 21 December comparison matched the calendar Viewer to the shared inspector principal. It matched the exact writer binding and the writer provider’s six claim comparisons. This evidence covers configuration only.

- Viewer · Check for missing service account get permission or permissions outside the initial narrow allowlist. Do not expand that list just to obtain a match.
- Inspector · The initial checker only understood a conjunction of simple equalities. The [Hosting inventory](../.github/workflows/shared-staging-hosting-inventory.yml) also references this pool. Compare the actual restrictions with each intended workflow. An unparsed expression is inconclusive.
- Calendar · Five comparisons matched. The explicit environment equality was missing or different. The direct IAM subject matched the exact staging environment and the provider mapped the subject from the GitHub sub claim. Assess the controls separately. A subject match alone does not prove every negative case.

The [diagnostic](../tools/g1_review_details.py) reads only the two provider descriptions and predefined Viewer role. It prints known labels and operators, replacing unrecognised values. It does not evaluate the expression. Treat OTHER_VALUE, OTHER_FIELD or unsupported syntax as unresolved. Do not disclose the underlying policy or modify grants.

```bash
(
set -e
f=$(mktemp)
curl -fsSL https://raw.githubusercontent.com/nathanboustead85-bit/SalonBook-Pro/d3e297b2017a1d5b1bb7d4f98ccc9fb3493fc9cf/tools/g1_review_details.py -o "$f"
echo "983d542ce4458853b1698cb387277a941a4ee0c3c2369071f1e37e7b068ceb57  $f" | sha256sum -c -
python3 -I "$f"
)
```

### Shared provider routes

**21 December 2026 at 06:26:05 UTC · Owner observation.** The diagnostic explained two earlier warnings and narrowed the third.

- Service Account Viewer included service account get. The four additional permissions were `iam.serviceAccountKeys.get`, `iam.serviceAccountKeys.list`, `iam.serviceAccounts.listEffectiveTags` and `iam.serviceAccounts.listTagBindings`. These read key metadata and tags. They do not retrieve private key material, create keys or confer impersonation. The need for all four remains a least-privilege question. Preserve the earlier narrow comparison.
- The calendar provider mapped the subject from sub and compared it to the exact repository, numeric IDs and staging environment subject. The [calendar workflow](../.github/workflows/staging-calendar-reader-verification.yml) declares that environment. The diagnostic also matched repository identifiers, manual event, integration branch and workflow. There was no separate environment claim comparison. Keep any explicit claim requirement and effective negative cases open.
- The shared provider also used the staging subject and manual event. One allowed pair matched the integration inspector. The earlier diagnostic could not label the other branch or workflow. [Historical identity run](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/46316990042/job/141516038872) identified the [staging identity workflow](https://github.com/nathanboustead85-bit/SalonBook-Pro/blob/cb5a763ad7f44139e765b89c8781a19d81eaab96/.github/workflows/boustio-staging-identity.yml) on boustio-staging-identity. Its source references the shared provider. This makes it a candidate only.

The [read-only comparison](../tools/g1_compare_routes.py) requires the recorded common constraints and the two exact branch/workflow pairs in the observed order. Different syntax can require manual review. A match means both routes share the subject at the provider level. Verify continued need, environment protections and access for each separately. Do not dispatch a workflow, edit IAM or remove either route on the strength of this check.

```bash
(
set -e
f=$(mktemp)
curl -fsSL https://raw.githubusercontent.com/nathanboustead85-bit/SalonBook-Pro/40fb48db1c2060223bb4d47afdafe2e4dda5e821/tools/g1_compare_routes.py -o "$f"
echo "77c362c4e5c0f8c6a6ab77ad69e8e6de5fb1b273cc7dab88ce5f54ee5899de74  $f" | sha256sum -c -
python3 -I "$f"
)
```

### Shared route result and GitHub controls

**21 December 2026 · Owner Cloud Shell at 06:29:42 UTC.** The full comparison matched the exact two branch and workflow pairs under the common repository, numeric ID, environment-bearing subject and manual dispatch checks. This resolves the two unknown labels in the earlier diagnostic. The condition binds paths and branches. File contents can change at those paths. This observation concerns the shared provider only.

| Branch and observed revision | Workflow purpose | GitHub API observation at 06:30 UTC |
| --- | --- | --- |
| [boustio-staging-identity](https://github.com/nathanboustead85-bit/SalonBook-Pro/blob/cb5a763ad7f44139e765b89c8781a19d81eaab96/.github/workflows/boustio-staging-identity.yml) | Historical identity verification | Active [ruleset 28349867](https://github.com/nathanboustead85-bit/SalonBook-Pro/rules/28349867) covers this branch only, with no listed bypass actors. Creation, deletion and non-fast-forward updates are restricted. Pull requests require zero approving reviews. This supersedes the November observation of an update restriction. |
| [boustio-release-integration](https://github.com/nathanboustead85-bit/SalonBook-Pro/blob/16be5c4d3e359206e48bdb5e36a3c01b5e36b806/.github/workflows/staging-runtime-iam-probe.yml) | Staging IAM inspection | GitHub returned protected=false and no active branch rules. The environment review controls job access, leaving direct branch changes outside that review. |

The [environment](https://api.github.com/repos/nathanboustead85-bit/SalonBook-Pro/environments/boustio-staging) required one reviewer, the repository owner. Administrator bypass was disabled. The [branch list](https://api.github.com/repos/nathanboustead85-bit/SalonBook-Pro/environments/boustio-staging/deployment-branch-policies) contained exactly the two branches above. Self-review was permitted. This supports owner review only. No independent approval is inferred.

**Decision pending.** Preserve existing controls. Before the next protected run, compare the exact queued revision, workflow and executed dependencies against reviewed source. Hold unexpected changes. Assess protection for workflow changes on integration and whether both routes still need the shared principal. Do not disable self-review with only one eligible owner without first resolving the approval path. No settings change, additional trust, deployment or paid engagement is authorised. Effective runtime access, excluded contexts, signing dependencies and DEV/production isolation still require separate evidence.

**21 December follow-up.** See the [integration history ruleset and verification](github/integration-protection.md). The inspector workflow safeguards were published. After owner import, the GitHub API confirmed ruleset 30097511 active at 06:43 UTC. History protection is verified. Review the actual revision before approving protected workflows because normal pushes are still allowed.

### Staging project role contents

Run once in owner Cloud Shell. This compares three identities against the previously observed direct grants and reads four role definitions. It lists selected permissions and counts public, collective and unclassified member occurrences across the whole project policy. Counts include repeated memberships. A collective entry may be unrelated to these accounts. Review any findings privately before drawing conclusions about access. Share only the redacted summary.

```bash
(
set -e
f=$(mktemp)
trap 'rm -f "$f"' EXIT
curl -fsSL https://raw.githubusercontent.com/nathanboustead85-bit/SalonBook-Pro/48aef82d910501ae5ee9f9fc9f10363421f7ad22/tools/g1_project_scope.py -o "$f"
echo "8ac106d1a7d7e1e33c3d0b127e2710dcbe62dc6d44a0fea6413c2f40a5223e08  $f" | sha256sum -c -
python3 -I "$f"
)
```

The project policy etag is checked twice. Role definitions are separate reads. Synthetic condition means the expression matched literally. The check does not evaluate that condition, group membership, resource policies, deny rules, delegated access or actual workload behaviour. Missing permissions in this subset cannot prove effective denial. Keep G1 open.

**Owner result · 21 December 2026 at 06:57:05 UTC.** Cloud Shell showed checksum OK for `48aef82` and completed the comparison. The project policy etag remained stable. The following permissions are the selected subset reported by that check.

| Identity and scope | Selected permissions | Total in role |
| --- | --- | --- |
| Calendar, synthetic condition | Entity get and list, database get | 30 |
| Calendar, unconditional | Auth users get | 7 |
| Writer, synthetic condition | Entity get, create and update, database get | 4 |
| Metadata reviewer, unconditional | None of the selected permissions | 6 |

The project policy showed zero public, collective and unclassified member occurrences. This resolves the project group screen for this snapshot. The calendar Auth grant remains project-wide. The database condition does not restrict it. Keep the least-privilege decision and effective access review open.

### Regional runtime inventory

Use owner Cloud Shell to read enabled service names and inventory the planned London region. Share only the summary. The tool skips APIs missing from the enabled list. Unavailable results require review. Zero rows cannot establish that a proposed identity has ever served traffic. A matching identity still needs release, database and traffic attribution. This covers neither other regions nor Cloud Run jobs.

```bash
(
set -e
f=$(mktemp)
trap 'rm -f "$f"' EXIT
curl -fsSL https://raw.githubusercontent.com/nathanboustead85-bit/SalonBook-Pro/9a7e58d748ab3994838d15f5c0ed723c8146b62b/tools/g1_runtime_inventory.py -o "$f"
echo "17eacd9c22702d5b4c51091e526889c5587afa75f4b1423c06836851b0d90690  $f" | sha256sum -c -
python3 -I "$f"
)
```

**Owner result · 21 December 2026 at 07:00:48 UTC.** The checksum for `9a7e58d` passed. In `boustio-staging`, `europe-west2`, Functions v2 returned zero rows. The enabled API list omitted Cloud Run so both service and revision queries were skipped. Neither count is known. No reader, writer or separate verifier could be attributed to a running release. Keep runtimeIdentities open. Leave the API disabled. Revisit when authorised deployment evidence or a new inventory becomes available. The same query against the same configuration adds no evidence.

**Offline follow-up · 7c08513.** Staging physical preflight now checks the London region, exact proposed calendar roles, exact writer permissions and preservation of the two expected writer denials. Plan comparison cannot confirm actual runtime access or approve a deployment.

### Published staging Firestore releases

Owner Cloud Shell can compare both current releases to the previously observed source bytes in one step. The [comparison](../tools/g1_rules_releases.py) uses the existing Google authentication library, sends only GET requests to the staging Rules API for the release list and rulesets, and checks the release list again. No Firestore documents are read. Keep the output private except for the result lines. Stop if access, library availability, API activation or billing is an issue. Do not enable anything. Missing, duplicated, paginated, changed or mismatched results require review. A match shows continuity with the [earlier observations](BOUSTIO-FIRESTORE-OWNER-CHECKS.md), without establishing effective IAM or client behaviour.

```bash
(
set -e
f=$(mktemp)
trap 'rm -f "$f"' EXIT
curl -fsSL https://raw.githubusercontent.com/nathanboustead85-bit/SalonBook-Pro/ad491455c8b6b28e3607e3b082995c0e962a68ef/tools/g1_rules_releases.py -o "$f"
echo "e49e6a5e8377959da8936f650e7384e1fda0ca23a9f1c93b59d04fd841a0bb79  $f" | sha256sum -c -
python3 -I "$f"
)
```

**Owner observation · 21 December 2026 at 07:13:05 UTC.** The owner ran the checksum-verified script at `ad49145`. Both active staging releases matched their respective SHA-256 values in [the source comparison](BOUSTIO-FIRESTORE-OWNER-CHECKS.md#task-15--isolated-staging-verification-plan). The second list confirmed stable release references and update times during the read. Identifiers below are abbreviated from the screenshot. Retain the original privately.

| Database | Ruleset prefix | Release update UTC | Offline client tests |
| --- | --- | --- | --- |
| (default) | `364d6561` | 2026-12-02T20:30:41.525748Z | 11/11 |
| boustio-synthetic | `3a4a5cef` | 2026-12-07T21:52:16.400741Z | 5/5 |

**Local replay · 92dd092.** Two fresh loopback Firestore v1.19.8 emulators loaded the matching source bytes under demo-g3-default and demo-g3-synthetic. The [owner suite](../tests/firestore-owner-boundaries.test.cjs) covered owner isolation, rollback, retries and migration. The [deny-all suite](../tests/firestore-hosting-boundaries.test.cjs) verified denials for verified and unverified owners, another customer and a guest. Counts include parent tests, zero skips. No live document operations. Keep G1 and G3 open for effective server IAM, actual runtime attribution and separately authorised connected evidence. Preserve the synthetic deny-all policy.

### Project deny policy inventory

Count policies attached directly to the known staging project number. This is a read-only owner check. Stop on errors or an API enablement request. Record only the count and UTC time. A nonzero count requires private scope review. Zero does not establish access or denial. Resource policies, principal access boundaries and actual runtime checks remain separate.

**21 December 2026 · Inconclusive.** The original CLI filter expected an array and stopped on a different JSON type before the UTC timestamp. No count was established. Use the [direct IAM v2 read](../tools/g1_deny_inventory.py) below. It uses existing owner authentication and one fixed staging metadata GET. Only a successful JSON ListPolicies response can establish a count. IAM may omit an empty repeated field. Errors, unexpected fields and pagination leave the total unverified.

```bash
(
set -e
f=$(mktemp)
trap 'rm -f "$f"' EXIT
curl -fsSL https://raw.githubusercontent.com/nathanboustead85-bit/SalonBook-Pro/5a48114fb7e08a0870d036d99c6100375c7947f0/tools/g1_deny_inventory.py -o "$f"
echo "10f15a14c834d5ad83d5aac909cbf64035a182a06e26312f896854fceecb6d66  $f" | sha256sum -c -
python3 -I "$f"
)
```

**Owner result · 21 December 2026 at 07:18:57 UTC.** Cloud Shell confirmed the checksum of `5a48114`. The fixed IAM v2 request for staging project 1035453677284 returned HTTP 200 with an empty JSON object. The list response omitted the repeated policies field and had no continuation token. **Zero directly attached deny policies** were reported. This resolves the earlier parser error. Standalone ancestry and the earlier project member screen are separate observations. Absence of a deny policy grants no permissions. Resource policies, effective conditions, principal access boundaries and runtime access remain open.

### Historical read isolation review

On 21 December, GitHub job status and the corresponding workflow source established the following scope. Separate PASS lines were unavailable in the retrieved logs. These are historical workflow checks, not a new runtime test.

- [10 December calendar run](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/48482041860) passed the read verification step. Its [source](https://github.com/nathanboustead85-bit/SalonBook-Pro/blob/ed95effab005ddfe3223b05ab88360d20c2b5c17/.github/workflows/staging-calendar-reader-verification.yml) required a successful missing-document read and empty scoped query on the synthetic database and explicit permission denials for both on the default database.
- [14 December writer run](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49370119252) passed the writer read verification step. Its [source](https://github.com/nathanboustead85-bit/SalonBook-Pro/blob/d90b34f4d9905dc7912329982f6da53a39d163b3/.github/workflows/staging-booking-writer-verification.yml) required an authorised synthetic missing-document read and a denied default read. The overall run failed the separate reviewer job.
- [14 December IAM review](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49403484392) failed the effective calendar permission and completeness checks. Preserve the [case findings](firebase-case-10480510.md). The read checks predate Editor removal. They cannot establish current write denials, deployment identity or signing attribution.

### GitHub backend deployment history

**21 December 2026 UTC · G1 open.** At integration revision `399646c` a fresh bare GitHub clone contained 439 branch heads and 7,045 reachable commits. Reviewed workflow history (1,615 distinct YAML blobs), searched scripts and manifests for deployment commands and checked GitHub's 895 workflow entries and 183 deployment records. Environment records included 21 named boustio-function-deployment and 67 named boustio-staging. An environment record also appears for verification jobs. Its name alone cannot prove a backend release.

- **Existing Android-connected project.** The manually disabled inspector workflow had eleven manual runs, all marked failed. Ten reached the deployment step. In [13 November run 43335561052](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/43335561052), the [workflow](https://github.com/nathanboustead85-bit/SalonBook-Pro/blob/ad40ec232b57d82d4d78b7c2c5f0e3f0af0d030b/.github/workflows/boustio-readonly-inspector-deploy.yml) checked out [source 04885993](https://github.com/nathanboustead85-bit/SalonBook-Pro/blob/048859932e83c23fa40c9acd4987e2ce8de4e594/functions/index.js). Firebase reported deployment of inspectLegacyBookingMigration, a second-generation Node.js 22 function in europe-west2 on salonbook-pro-ad5ff. Setting the invoker policy and configuring image cleanup failed. The warning identified possible image storage cost. Present cost, current deployment and current IAM are unknown. The [existing Android project](security/phase-50-3-staging-design.md) is excluded from staging. Leave it unchanged.
- **Corroboration.** [IAM read](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/43338313737) found the corresponding service with no public binding and zero invoker bindings. [Unauthenticated check](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/43338668115) recorded 403. [Transport check](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/43338954827) reached the callable and recorded 401 for missing Firebase authentication. [17 November inventory](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/44065095430) reported one visible function in that project. These historical results cannot establish present access.
- **Boustio Staging.** [4 December run 47338416426](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/47338416426) created static Hosting release 1796388820411000. No GitHub deployment evidence found for the planned staging calendar, writer or separate verifier. The [regional inventory](#regional-runtime-inventory) remains inconclusive. Deleted history, manual deployments, other repositories and external systems are outside the search.

### Staging backend history check

Use existing owner Cloud Shell access only. The [read-only check](../tools/g1_backend_history.py) counts visible staging Admin Activity entries for function and service creation, updates, replacements and deletion across regions over the preceding 399 days, bounded by project creation when available. It leaves logging and disabled APIs alone. Stop if activation, new permissions or billing is requested. Share only the summary. Failed attempts, paired start and finish entries and linked Functions and Run events can inflate counts. Empty results cannot prove no deployment ever occurred. If records exist, reconcile successful releases with the planned runtime identities privately.

**21 December 2026 · Inconclusive first attempt.** The checksum passed for `84b5eb6` but the read returned UNVERIFIED. The failed stage and exact cause are unknown. Use the revised command below once. It checks the known 20 December staging IAM activity timestamp before querying Functions and Run Admin Activity and classifying methods locally. One visible control event cannot establish complete service coverage. Other admin events are counted separately. A missing control, capped history or command failure leaves the result open. Share only the summary.

```bash
(
set -e
f=$(mktemp)
trap 'rm -f "$f"' EXIT
curl -fsSL https://raw.githubusercontent.com/nathanboustead85-bit/SalonBook-Pro/a4a3dadcf7f6cabd0a1f5f35d33a5fdf8771e7a3/tools/g1_backend_history.py -o "$f"
echo "e5bba0f3f489abf240fe85fa24b53d8c507ea6030622507be0549636cdf10495  $f" | sha256sum -c -
python3 -I "$f"
)
```

**Owner result · 21 December 2026 at 07:47:59 UTC.** The Cloud Shell checksum for `a4a3dad` matched. Project identity matched and the known 20 December IAM event was visible. The all-region query from 22 November 2026 at 18:17:34 UTC inclusive to 21 December 2026 at 07:47:59 UTC exclusive returned zero visible Functions or Cloud Run Admin Activity entries and zero lifecycle entries. The script limited the start to project creation. One visible IAM event cannot establish complete logging coverage for other services.

Taken together with [GitHub history](#github-backend-deployment-history) and the [London inventory](#regional-runtime-inventory), there is no recorded deployment of the planned staging backend in the evidence reviewed. Treat the three handlers as deployment candidates only. Do not repeat the history read without a new reason. The legacy inspector belongs to another project. Static Hosting cannot establish runtime identity. At `7a8c904` the offline handler check confirmed three distinct private handlers returning 503 while disabled.

### Candidate service account inventory

Use existing Cloud Shell visibility to check the three account names from [the candidate entry point](../staging-backend/index.cjs). This fills the verifier inventory gap. The metadata reviewer has a different purpose. Share only labels, states and UTC time. A missing listing is inconclusive. Neither existence nor enabled state establishes invocation, effective permissions or deployment. Do not create, enable or grant anything.

```bash
(
set -eo pipefail
gcloud iam service-accounts list --project=boustio-staging --quiet --format='json(email,disabled)' |
jq -er '
def state($name):
  [.[] | select(.email == ($name+"@boustio-staging.iam.gserviceaccount.com"))] |
  if length==0 then "not listed"
  elif length!=1 then error("ambiguous")
  elif .[0].disabled==true then "disabled"
  elif (.[0]|has("disabled")|not) or .[0].disabled==false then "enabled"
  else error("unknown state") end;
if type!="array" or length==0 or any(.[]; (.email|type)!="string") then error("incomplete")
else
  "Calendar: "+state("boustio-staging-calendar"),
  "Writer: "+state("boustio-staging-booking-writer"),
  "Verifier: "+state("boustio-staging-auth-verifier")
end'
date -u
)
```

**Owner observation · 21 December 2026 at 08:07:38 UTC.** Cloud Shell listed calendar, booking writer and authentication verifier as enabled. This confirms the three account states at capture time. The staging backend still has no demonstrated deployment. No runtime or access approval follows.

### Verifier direct access review

The [authentication adapter](../staging-backend/staging-auth-adapter.cjs) requests revocation checking. The verifier needs user lookup. Its [loader](../staging-backend/index.cjs) does not require Firestore access. Use the [read-only inventory](../tools/g1_verifier_scope.py) to check direct project bindings, selected permission categories, user-managed key count and direct account policy binding count. Share only the summary. Stop on errors or activation requests. Treat unexpected permissions, missing lookup, keys or account bindings as review items. A stable project policy does not certify effective access, account policy stability, inherited delegation or service invocation.

**Owner result · 21 December 2026 at 08:13:32 UTC.** Cloud Shell verified the checksum for [767f4ce](https://github.com/nathanboustead85-bit/SalonBook-Pro/blob/767f4ce060299b608e5608c7bd9cd82a6a438c3c/tools/g1_verifier_scope.py). The verifier had one unconditional staging project grant through a custom role containing only `firebaseauth.users.get`. No other Auth user or datastore permissions appeared in that role. Zero user-managed keys and zero direct service account policy bindings were reported. The project policy etag stayed stable. This does not exclude project-level delegation or prove who can invoke a deployed service.

**Future recheck only.** The command below uses the updated comparison at `6910b59`. It flags changes to this observed direct scope, without pinning a role name or checking service invoker policy. It was tested offline. No repeat is needed for the current observation.

```bash
(
set -e
f=$(mktemp)
trap 'rm -f "$f"' EXIT
curl -fsSL https://raw.githubusercontent.com/nathanboustead85-bit/SalonBook-Pro/6910b592ec31952da0a3e2f1ac1f7539b712f200/tools/g1_verifier_scope.py -o "$f"
echo "ce627411f277b58e28589e5aa9352092ac922c2b9a6e4faf0a8fda9cda5bbe73  $f" | sha256sum -c -
python3 -I "$f"
)
```
