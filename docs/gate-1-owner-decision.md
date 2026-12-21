# Boustio Gate 1 · single owner proposal

**21 December 2026 · S1 · HOLD for execution**
Scope is `boustio-staging` in London (`europe-west2`), database `boustio-synthetic` only. The owner retains final authority. No change has been made to cloud resources, costs, roles or governance by this proposal.

**Recommendation.** Keep the accepted four steps. Use one owner decision for tightly bounded controls, teardown and conditional private verification. Do not sign for execution yet. There is no proven independent supervisor for the first chargeable operation. Enabling five APIs alone cannot fix that. No additional host, subscription or paid reviewer is proposed. The existing safeguards are internal owner decisions. Cloud IAM enforcement, endpoint permissions and network constraints remain technical requirements. No external reviewer requirement was discovered.

## One decision, one release

Use the existing [release record](staging-approval.md#final-approval-record). Complete its missing values before requesting the owner's signature. Record one dated response with separate yes/no selections below. No blank or conditional field defaults to yes. The same decision covers progression after verified receipts within scope. It cannot authorise different binaries, additional permissions, paid retries or overruns.

| Selection | Exact scope and release condition |
|---|---|
| **B · Controls and IAM** | Specify the API and IAM changes below individually, the temporary key route, independent pre-start protection and one isolated controls exercise. No backend, application build, customer access or fixture credentials at this stage. |
| **D · Cleanup** | Required before B or A. Stop on success or failure. Remove only verified session-created resources and grants. Keep recovery authority until absence is confirmed. |
| **A · Private staging** | Only after B passes. One private /26, Private Google Access, three egress rules, Direct VPC all-traffic egress for the caller and writer, three internal functions and one single-task caller. No public ingress, NAT, external IP, VM or connector. Verify effective routing and destinations. Port 443 alone does not restrict destinations. |
| **C · Synthetic data** | Separately select two disposable seed records and, optionally, the manifest-bound synthetic booking tests. Without seeds, hold the caller. Six calendar calls, at most three writer and three verifier calls including failures. Maximum 900 seconds, zero retries. No default database, real customer, DEV, payment or messaging operation. |

**Before signature** the release record still needs the exact reviewed activation revision and image digests where available, session identifier and UTC window, operator and recovery identities, specific IAM diff and expiry, isolated target and fixture manifests, signed spending envelope and independently verified pre-start evidence. Pin generated IDs and final digests by trusted readback before use. The [review candidate](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/265b4674219f8407342023663ecc7aebfd009dcd) is disabled. Preserve both original DEV appointments, existing records, deny-all synthetic client rules and Boustio Signature Design 1.0.

## 1 · API and identity boundaries

**No-cost work now.** Reuse the owner inventory, billing overview, ilert Free subscription, Tests 001 and 002, and GitHub evidence. Offline review and reading the supplied evidence require no new Google service. No new console task today.

**Approval required even where the administrative action itself is free.** The minimum explicit additions for the proposed full configuration are below. The 22:02 UTC inventory covered the first four. Compute was absent in earlier evidence and must be checked for drift. Skip every service already enabled. Check automatic dependencies, service agents, default network and account effects, audit charges and mandatory scans before enabling anything. Stop on an unpriced or unauthorised side effect.

| Earliest use | Explicit API | Purpose |
|---|---|---|
| B | `artifactregistry.googleapis.com` | Private London repository, one reviewed prebuilt control image shared by control roles |
| B | `run.googleapis.com` | Temporary meter, observer, controller and inert verification target |
| B if using the proposed secret mount, otherwise A/C | `secretmanager.googleapis.com` | Isolated ilert version and separate synthetic fixture version |
| A | `cloudbuild.googleapis.com` | Caller build and three managed function builds |
| A | `compute.googleapis.com` | VPC, subnet and firewall lifecycle |

No new Cloud Functions, IAM, Storage, Logging, Monitoring, Auth or Firestore activation is proposed. Leave both Workflows APIs disabled. No Pub/Sub trial, budget edit, new billing export or separate scanning service request. Never disable required scanning to fit the estimate.

### Restricted identities

The [operator permission table](s1-private-run.md#permission-review) and [actual resource templates](../verification/s1/infra.py) form part of this request. The following is the intended boundary, **not a verified net grant list**. Freeze the exact before/after diff per named resource. No Owner, Editor, Deny Admin, broad Token Creator, service-account keys, public invoker or default identity substitution. Reuse existing authority only where effective scope is verified.

| Actor | Allowed operation and restriction |
|---|---|
| Owner/change operator | Existing authority for approved service changes and temporary keyless identities only. Resource-specific policy comparison and narrowly scoped binding edits. `iam.serviceAccounts.actAs` only on the named accounts the deployer attaches. No blanket IAM grant. |
| `boustio-staging-s1-meter` | Read approved inventory and usage metadata only. Conditional publication to its own telemetry objects, including negative readings. No invocation, cancellation, fixture or customer access. Key exception below remains unapproved. |
| `boustio-staging-s1-observer` | Read only registered build receipts and control signals. Require `cloudbuild.builds.get` and `cloudbuild.builds.update`. Exclude build creation. [Cancellation uses project scope](https://docs.cloud.google.com/build/docs/api/reference/rest/v1/projects.locations.builds/cancel). Receipt checks limit the program, not IAM. If unrelated builds could be affected and effective isolation cannot be demonstrated, keep builds blocked. |
| `boustio-staging-s1-controller` | Named job `run.jobs.get`, `run.executions.get`, `run.executions.cancel`. Read control signals, create one claim, conditionally update only its lease. D only for exact job delete, operation readback, fixture secret metadata and delete, and generation-matched lease cleanup. No invocation or secret content access. |
| Separate startup recovery and STOP publishers | Recovery gets only the exact meter job and execution read/cancel rights, plus separately scoped registry readback if needed. STOP publisher gets `storage.objects.create` on the single generation-zero STOP object. Owner presence writes only the presence object. No automatic renewal. These principals and paths are unverified. |
| Launcher, builder and caller | Separate launcher has `run.jobs.run` on the named job only, no overrides. `boustio-staging-s1-builder` gets generation-bound source read, image upload to the private repository and log output. `boustio-staging-s1-caller` gets `run.routes.invoke` only on calendar and writer, lease read and fixture-only `secretmanager.versions.access`. |
| Existing calendar, writer, verifier | Keep existing identities separate. Calendar needs synthetic get/list, database metadata and Auth lookup. Writer needs synthetic get/create, separately verified update and database metadata, and verifier-only invocation. Verifier needs Auth lookup only. Preserve all negative checks. No wider workload grants. |

Identity names use the suffix `@boustio-staging.iam.gserviceaccount.com`. The 22:02 UTC snapshot did not list the meter, observer or controller. Earlier evidence did not list the caller or builder. Confirm absence and ownership before any creation. Never assume the reader can become a supervisor. Read the precise [permission matrix](s1-private-run.md#permission-review) for network, provisioning, function and teardown operations. The table describes required functions. Exact changes still depend on live resource policies and agent bindings.

For telemetry select only actual sources. Candidate reads include `run.jobs.get`, `run.executions.get`, `cloudbuild.builds.get`, `artifactregistry.dockerimages.get/list` and, where used, `monitoring.timeSeries.list`. Reject unnecessary project-wide log or billing reads. Count the protected bucket's `storage.objects.get`, `create` and any required replacement `delete` separately by publisher and object. Use a dedicated private session bucket with uniform access and public access prevention. Bind object reads and conditional replacement to individual paths. Verify any overwrite/delete requirement before approval. Preserve write-once STOP and controller claims. Verify the [Cloud Run cancellation change](https://docs.cloud.google.com/run/docs/execute/jobs#cancel-job-execution) under the real recovery principal on the exact target. Do not add launch rights to fix a denial.

## 2 · Secure ilert handoff

Keep the existing owner-only source. The proposed hosted fallback is one separate London secret containing just one pinned version, read as a file by the meter only. Never use the fixture secret, a personal API key, environment variables, shell arguments, screenshots, GitHub or logs. Use a hidden owner input only after approval. Reject debug or response-body logging. A deployment operator able to replace the image could read the secret, so freeze the digest and restrict identity attachment and job changes.

**Permission conflict.** A [Cloud Run secret mount](https://docs.cloud.google.com/run/docs/configuring/jobs/secrets) requires the job identity to access the secret. The current meter has no secret rights. This route would require an explicit B decision on access to this one new ilert-only secret and implementation of the mount and private handoff. Preserve the prohibition on fixture and unrelated secrets. If no exception is authorised, only an already approved isolated delivery path can substitute. None is verified. The source key can acknowledge alerts, so verify a human action in the private timeline. No key is needed for this proposal.

## 3 · Startup protection and governance

**Before the first commitment.** An already independent, authenticated operator must see usage, verify current owner contact and alarm delivery, stop the uploader, suppress further dispatch and recover an ambiguous submission. Reserve the whole exposure before even a secret write, upload, chargeable read or automatic scan. Use a finite approved image, byte and time bounds, no retries, single-use receipts and independently reconciled registry content. A disconnect cannot recall accepted bytes. Keep the original observer active through an overlapping metering handover. Any gap stops progression.

**Why this is still blocked.** The current GitHub drill has read-only Actions access. Cloud Shell depends on session availability. Neither has the verified independent metering, alarm and recovery path. A temporary cloud job cannot supervise the upload that creates it. No current route meets this internal first-charge rule. No administrative approval makes that technical capability exist. Retain the rule. If no existing independently operated path can be authenticated and priced, hold the chargeable exercise rather than relying on owner presence, timeouts or budget emails alone.

**Remove the software circularity within the approved four steps.** [The meter and STOP entry points](../verification/s1/alarm.py) call the full [release validator](../verification/s1/activation.py), which already requires [live operational proof](../verification/s1/expenditure.py). The controller also expects a worker and fixture. These paths cannot produce their own prerequisites. Use separate controls-only authorization derived from B and D, limited to named inert targets, with no seed, workload, launch override or data authority. Keep independent rescue available through expiry. Bind the resulting receipts to the same owner decision before A/C can run. This separation still requires implementation and verification. No dummy receipts, new sign-off stage or relaxation of the first-charge rule.

## 4 · Live verification, stop and cleanup

1. **Controls only.** Exercise an inert, side-effect-free target under verified startup coverage. No application build or fixture. Bind identities, inventory, cancellation receipts and clocks. Exercise feed loss, phone loss, submitter failure, lost acknowledgement and controller loss. Keep a consumed session closed. Test actual build cancellation only on an authorised, separately bounded build after prearming. A successful inert test does not establish build permissions.
2. **Measure independently.** Use a staging-only posted baseline no older than 15 minutes, unposted commitments, actual starts and exits, billed minima, bytes, scans, operations, logs and retention. Reserve delayed quantities at verified maxima. Unknown quantities block. Use five-second polls. Stop at the approved alarm or on telemetry age ≥10 seconds, owner age ≥30 seconds, lost visibility, drift or budget risk. The current adapter consumes readings but does not collect them independently. Connect a trusted producer before reliance.
3. **Prove the remaining alarm.** Use an independent, session-bound usage signal without artificial spending. Preserve original trigger, verified device receipt under ten seconds including clock uncertainty, and separate owner acceptance. Tests 001 and 002 stand. No repeat. Billing notification remains due at G7 under S1-B1.
4. **Stop immediately.** Latch STOP, block dispatch and retries, invalidate further leases and cancel the exact execution or registered build without waiting for ilert. Independently confirm terminal state, zero activity, requests and possible writes within 30 seconds of the original trigger. Any ambiguity is an incident. No inert deadline extension is active. Reconcile already-submitted transactions before cleanup. Provider delay, shared control-plane failure and writes committed after client abort remain material risks.
5. **Retire on every outcome.** Retain authenticated recovery until all targets drain. Preserve redacted receipts. Match IDs, generations, etags and the freeze before removing approved fixtures, disposable identities, functions, jobs, image versions, source objects, temporary grants and both temporary secrets. Remove the upload path, bucket and repository. Drain network interfaces before deleting only the new firewall rules, subnet and VPC. Retire session accounts last. Restore an API only if enabled by this session, explicitly authorised and dependency-safe. Never force-disable or delete shared agents. Verify absence, baseline policies, unchanged protected records and delayed charges. Automatic retirement is partial, so hold until the remaining cleanup paths are operable and verified.

## Cost decision

**£0 incremental cloud spend for this review.** The account overview showed £0.00 and the top project £0 rounded. Pending exposure is unknown. This is insufficient to release funds. Keep £4 for routine exposure including prior charges and at least £1 for cleanup inside £5. Preserve £3 of £20 across all gates. Budget alerts cannot cap spending.

The [existing model](launch-staging-budget-approval.md#independent-observer-scenario) assumes four ten-minute builds, one reviewed prebuilt control image, 3,600 observer seconds, 4,500 meter seconds, 1,200 controller seconds, storage, transfer, monitoring, logs and private testing. The table adds one [secret](https://cloud.google.com/secret-manager/pricing) for 24 hours and 100 reads, and one [inert task](https://cloud.google.com/run/pricing) at a 60-second billing minimum. This is a pricing assumption only. Use USD 0.84868 + 24 × 0.000082192 + 100 × 0.03 / 10,000 + 60 × 0.0000228 + 0.26 per scan. Illustrative £1 per USD and 20% tax, round up to pennies. No free allowance assumed.

| Illustration | Routine | With £1 cleanup | Margin to £5 |
|---|---:|---:|---:|
| Five scans | £2.59 | £3.59 | £1.41 |
| Five scans, three managed builds at 60 minutes each | £3.67 | £4.67 | £0.33 |
| Nine scans | £3.84 | £4.84 | £0.16 |
| Ten scans | £4.15 | £5.15 | Reject |

**No verified maximum yet.** Replace assumptions with actual gross London rates, prior and delayed costs, startup supervision, required drill executions, billing minima, actual queue and execution limits, audit copies, scan count, failed transfers, retention and recovery. A 60-minute build exceeds the proposed monitoring schedule. The stress case grants no time extension. Reject if anything is unbounded or exceeds the envelope.

## Samsung and closure

**Today** leave ilert alerts on. No console change, key entry, repeat test or new screenshot is needed.

**When the release is ready**, in Billing → Reports, filter to Boustio Staging only, current month, all services. Record GBP, local time and time zone plus pending commitments. Review the completed A–D record and exact UTC window on your phone. Sign once only if all limits and pre-start protections are proven. If the secret route is approved, enter the source key only through the verified private input. During the session respond to the authenticated presence prompts and accept the fresh alarm in ilert. On uncertainty use the independent STOP path and do not restart. Resolve alerts only after preserving receipts.

**Before closure**, verify every [G1 finding](G1-STAGING-VERIFICATION-PROPOSAL.md#what-still-needs-proof) separately. Retain inherited policy, runtime identities, calendar reader, booking writer, default database denial, verifier, impersonation and signing, federation, protected projects and client rules. Owner closure follows verified cleanup and reconciliation only. No public launch.

Reuse one signed candidate and separate synthetic identities for G2/G3, keeping positive client evidence isolated from deny-all rules. Keep G4 device and provider checks separate. Preserve G5 conflict, late-write and recovery evidence and the performance hold. Review G6 disabled routes without transactions. Carry inventory, shutdown and cost evidence to G7 without substituting ilert for genuine billing delivery. All seven gates remain open.
