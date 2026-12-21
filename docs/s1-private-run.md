# S1 private London verification · operator sheet

**HOLD · preparation authorised · no cloud changes or spend initiated.** This revision supersedes earlier S1 routing and cost estimates. [Owner decision and Samsung session](staging-approval.md) · [gate report](launch-progress.md) · [ledger](launch-staging-budget-approval.md). Apply all existing release and review controls. A successful job by itself cannot close G1.

## Prepared and verified offline

[Source](../verification/s1/) at 369cfee41b9776d79a6f20a98eabf212649c5d38. Run `bash verification/s1/verify.sh` with Node 22, Python, npm and Docker for changes only. The disabled Functions review ZIP SHA-256 is `0b6f14e6d63744ca0efd0a434c954c2cd80406663c140735925c3ce487d13fd7`. Three handlers still return 503. The zip is **not an activation candidate**. Keep the existing permit closed until the exact activation diff, new digest and evidence are reviewed. No change to UI, DEV, production or existing records.

Local review covered the non-root caller image, lease, spend and negative controls, disabled package and four final retirement tests. Request shapes were checked against Google discovery schemas for Compute, Run, Functions, Storage, Secret Manager and Artifact Registry. Schema acceptance cannot prove regional support, routing, IAM or deployment. [Renderer](../verification/s1/infra.py) emits example bodies only. Replace dummy session, source generation, image digest and example CIDR from verified receipts. No apply runner, authenticated observer or live cleanup daemon is installed.

## Order of work after separate approval

1. Verify project boustio-staging (1035453677284), europe-west2, linked billing, available quotas, monitoring and independent operator. Record empty target inventory, existing grants, API and service agent baselines, effective policies including inherited grants and deny rules, routing, project isolation, signed release provenance and exclusive change window. Any collision, unknown or broader-than-approved permission stops the session.
2. Owner evidence shows Cloud Functions, Storage, Logging, Monitoring, Firestore, Identity Toolkit and IAM Credentials enabled. Run, Cloud Build, Artifact Registry and Compute were absent from the filtered result. Check Secret Manager for this newly proposed secret plus IAM, Resource Manager and Service Usage for control operations. Check Container Analysis and scanning charges. No VPC Access connector API required. Review default network creation, default accounts and automatic grants **before** any API activation. Stop if defaults would violate scope. Approve each change by name. Never disable shared APIs during rollback.
3. Reserve fresh 12-hex session ID. Use one dedicated custom VPC, London non-overlapping /26 with Private Google Access. No NAT, peering, external IP, VM, connector or new ingress allow. Verify actual routes, DNS, hierarchical firewalls and absence of other attachments. Rules deny RFC1918, allow TCP 443 then deny other egress. **443 allows arbitrary destinations at firewall level**. Require independent evidence of no usable public internet path and approved Google destinations. Private Google Access alone does not restrict Google project access.
4. Create only approved session resources. London private bucket with uniform access and public prevention, generation-bound source, private Docker repository, dedicated secret with London replica and one synthetic version. Never log tokens or place them in Git, build arguments or environment. Build caller once from reviewed source and pin digest. Build each Gen 2 Node 22 function once. Confirm actual build identities, generated buckets, cache, retention, logs and image digests. Abort on extra resources outside approved inventory.
5. Internal-only stagingCalendar, stagingBookingWriter and stagingBookingVerifier, separate attached identities, each 1 CPU, 256 MiB, concurrency 1, min 0, max 1, timeout 15 s. Writer and job use Direct VPC all traffic on that subnet. Verify effective internal-only ingress on every URL, authenticated invocation, exact audience and revision traffic. Ensure job → calendar/writer and writer → verifier traverse approved paths, including DNS and TLS. Use platform logs with redacted correlation IDs. No public fallback. Verify expected denials through approved policy evidence. A 401 from application logic alone proves neither internal routing nor IAM denial.
6. Start operator monitoring first. One job execution, 1 CPU, 512 MiB, one task, zero retries, 900 s timeout, no scheduler. Bind execution UID immediately. Require independently verified one-shot launch authority and a separate stop operator. Test stop readiness before issuing the first lease. No live workload if operator adapters, timeout, cleanup or independent review are unavailable.
7. Use the existing pinned staging test identity only if verified synthetic and authorised. Never modify an existing account to make a test pass. If existing credentials or records cannot be isolated, stop. Use disposable sessions only. [Fixture planner](../verification/s1/fixture.cjs) requires both fixed roots and descendants absent, frozen inventory, two create-only seeds even for reads, then optionally one 10:00 slot, receipt, appointment and six locks. Independently record creation versions. Cleanup requires drained complete inventory, identical contents and creation versions, and an atomic commit with update-time preconditions. Confirm absence afterwards. The planner emits data only. No automatic deletion on partial results. Confirm explicit database ID boustio-synthetic in London and effective denial outside it using policy evidence. No probing default or DEV data. Validate auth fixtures independently. Expect empty calendar 200, missing, foreign, expired, revoked and disabled sessions each 401. Optional separately approved write phase only with pre-absent manifest paths, one 30-minute booking, replay same ID and conflict 409. At most nine direct calls and three internal hops. No load tests. Reconcile actual requests, data changes and principals. If the empty calendar, client rules or writer boundaries cannot be proved, record the gap.

## Permission review

Candidate operation permissions below are scoped to the new resources wherever supported. Create permissions may require parent scope. This is a review list, **not a grant script**. Exact net additions require live effective policy comparison, managed service agent inventory and the selected build and cleanup methods. Do not grant broad roles to resolve missing evidence.

| Principal | Required operation boundary |
|---|---|
| Job caller | run.routes.invoke on calendar and writer only, storage.objects.get conditioned to lease.json only, secretmanager.versions.access on session secret only. No verifier, database, billing or administration rights. |
| Calendar | datastore.entities.get/list and datastore.databases.get on synthetic only, firebaseauth.users.get for staging. Reconcile existing broader viewer contents separately. |
| Writer | datastore.entities.get/create/update and datastore.databases.get on synthetic only, run.routes.invoke on verifier only. No delete, list or direct Auth administration. |
| Verifier | firebaseauth.users.get only. No datastore access. |
| Launcher | run.jobs.run once on named job, no overrides. |
| Independent supervisor | run.jobs.get/delete, run.executions.get/cancel, operation readback, storage.objects.get/create/delete for lease only and secretmanager.secrets.get/delete on exact secret. Separate observation rights for approved inventory, metrics, logs and billing reports. No fixture secret access. |
| Network operator | compute.networks.create/get/delete/updatePolicy, compute.subnetworks.create/get/delete, compute.firewalls.create/get/delete, compute.globalOperations.get and compute.regionOperations.get. Separate inventory list rights for observer. Verify Run service agent network/subnetwork get and compute.subnetworks.use. |
| Release operator | cloudfunctions.functions.create/get/delete and operations readback, run.jobs.create/get, iam.serviceAccounts.actAs only on named builder and runtimes as required. Dedicated builder needs source object read, repository image upload/download and logging.logEntries.create. Confirm build submission, staging bucket and cache rights before grant. |
| Resource custodians | storage.buckets.create/get/delete, scoped storage.objects.create/get/list/delete, artifactregistry.repositories.create/get/delete, secretmanager.secrets.create/get and secretmanager.versions.add for fixture custodian. Restrict cleanup to created inventory. Separate conditional synthetic record cleanup principal only if approved. |
| Change owner | serviceusage.services.list/get and separate serviceusage.services.enable if approved. Review resource-specific getIamPolicy/setIamPolicy and any account creation separately. No project-wide grant inferred. |

## Sole owner and loss of contact

One owner is available. There is no second operator or separate reviewer. The existing shutdown design requires independence from the caller. A candidate owner-operated controller would need its own authenticated process outside the job, durable state, independent telemetry and a verified cancellation path. Never rely on a Samsung browser tab remaining open. No such controller is connected. Preserve any separate-person requirement.

| Loss scenario | Required observation before reliance |
|---|---|
| Owner phone disconnects | Independent observer withdraws consent when owner presence expires. Demonstrate cancellation and no further dispatch. Require a session-bound original owner timestamp on every poll. At 30 s without renewal withdraw the lease and cancel, even if telemetry keeps refreshing. The authenticated presence feed is still unavailable. |
| Controller dies | Observe lease expiry and no new requests. The job timeout limits task lifetime. Neither mechanism deletes resources. Reconcile remaining infrastructure before any restart. |
| Storage channel fails | Verify cancellation via the Run control plane and confirm the execution drained. |
| Both channels unavailable | Treat status and spend as unknown. Freeze new work, restore authorised access, reconcile inventory, billing and cleanup receipts. |

Do not start with a single point of control. Simulations cover stale observations, lost owner contact, missing consent at completion and channel loss. Retirement checks 404 responses for the job, secret and lease. These checks cannot prove live absence or expiry of retained copies. A reviewer service account, automation or the owner's second session cannot supply a separate human decision.

## Independent stop and retirement

[Watch](../verification/s1/watchdog.py) needs a separate authenticated client, durable single-use latch, verified receipt and independent observation callback. Poll every five seconds. Fail closed on stale observations, unverified alert delivery, resource drift, expenditure hold or manual stop. Caller rechecks lease before dispatch, rejects age ≥10 s or last 20 s. In-flight work can finish. Operator loss stops new compliant requests after lease expiry. It cannot guarantee remote deletion.

On any exit use supervise_and_retire. Stop lease, cancel matching active execution and confirm drain within 30 s. On failure use separate operator cancellation, block new invocations and reconcile manually. Job, fixture secret and lease deletion depend on matching identities and etag/generation guards. Verify absence independently. Never auto-retry a failed run.

Under the signed cleanup manifest remove temporary invocation grants, confirm no traffic and retire only the three newly created functions after matching creation receipts and revisions. Revoke disposable sessions. Remove only newly created synthetic documents with exact update-time preconditions and no unknown descendants. Any mismatch requires review. Remove session images, build outputs, object generations, bucket and temporary bindings/accounts only after reconciling ownership. Record soft-deleted residue and expiry. No recursive database deletion or shared resource cleanup.

After interfaces drain, [retire_network](../verification/s1/retire.py) checks immutable IDs, independent inventory and exclusive freeze, then removes subnet, firewall rules and VPC with operation and absence checks. Compute deletion by name has a race without a freeze. Stop on pending operations or drift. Confirm baseline restored, residual logs/retention, billing after lag and final zero active resources. Functions, fixtures and shared control changes require supervised reconciliation. Automatic retirement is partial until operator integration and a live drill succeed.

## One-session cost model

London list-price illustration, no free allowances assumed. [Run](https://cloud.google.com/run/pricing) · [Build](https://cloud.google.com/build/pricing) · [Firestore](https://cloud.google.com/firestore/pricing) · [Registry](https://cloud.google.com/artifact-registry/pricing) · [Storage](https://cloud.google.com/storage/pricing) · [Secret Manager](https://cloud.google.com/secret-manager/pricing).

| Assumed high case | USD |
|---|---:|
| Four 10-minute e2-standard-2 builds at 0.006/min | 0.24000 |
| Job 900 s at 0.0000216 CPU/s plus half GiB at 0.0000024/GiB-s | 0.02052 |
| 12 × 15 s plus 180 s startup allowance at 1 CPU and 0.25 GiB, requests included | 0.01242 |
| Registry 4 GiB-day, bucket 1 GiB for eight days, 250 A and 500 B operations | 0.02065 |
| One secret version-day and 100 accesses, 1,000 reads, 10 writes and 10 deletes in paid synthetic database | 0.00268 |

**Approximately USD 0.2963 or £0.36** using illustrative £1 per USD plus 20% tax. This is the upper scenario for those quantities only. Confirm actual GBP SKUs and tax. Build duration, scanning, startup, network transfer, logs and sinks, additional index reads, managed artifacts, retention, delayed metering and unrelated usage have no reliable combined ceiling here. No hard maximum or guaranteed free run. Obtain a conservative bound for extras before proceeding.

Use [spend.py](../verification/s1/spend.py) with a private redacted snapshot from the [template](../verification/s1/spend.json). Include posted spend, unposted upper estimate, next action and cleanup separately in pence. Refresh billing observations within 15 minutes and track usage independently between reports. Missing inputs hold. Initial routine exposure ≤£4 and total including cleanup ≤£5. Review cumulative £5/£10/£15 across months, stop routine work before £17 and protect £3 of £20. Monthly alerts do not enforce these rules. Record actuals after billing settles.
