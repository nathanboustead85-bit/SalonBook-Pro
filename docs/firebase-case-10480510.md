# Firebase Support case 10480510 · staging evidence and change plan

**BLOCKED.** Owner-relayed Firebase Support guidance replaces unsupported database-level permission introspection with IAM Policy Troubleshooter and recommends target-account scoping for Token Creator. This is supporting guidance only. No change to IAM, API enablement, workload activation, production, payments, data or the seven OPEN launch gates is approved.

## Updated owner-relayed guidance · case 10480510

This supersedes the failed database fullResourceName approach in the historical register. Use POST https://policytroubleshooter.googleapis.com/v3/iam:troubleshoot with accessTuple.fullResourceName fixed to `//cloudresourcemanager.googleapis.com/projects/boustio-staging` and accessTuple.conditionContext.resource as below. This models CEL context on a project. It cannot prove actual database isolation. UNKNOWN_CONDITIONAL, incomplete echoed context and unknown access states remain UNVERIFIED.

Run the protected staging-runtime-iam-probe on the reviewed integration commit. Approve only the read-only staging review in GitHub. Retain the sanitized job summary, timestamp and SHA. Check staticReview alongside all 12 decisions. The separate reviewer role test uses only project-level logging permission introspection. It does not call database testIamPermissions. Never use the writer as reviewer.

Compare the v3 policy with [the recorded exact CEL](../staging-backend/writer-iam-review-2026-12-10.md) and four writer permissions. Require one scoped binding. Investigate every extra or unconditional binding, inaccessible custom role, ancestor, public grant, deny policy or unexplained access. A direct match excludes default only for that binding. Independently inspect group and principal-set membership, service account impersonation, inherited roles, deny rules and exceptions, principal access boundaries and service perimeter restrictions. A denied or truncated policy listing requires an already authorised reviewer to complete it. Deny discovery flags policies for review without exporting their contents. Least privilege is pending until all evidence agrees.

### Controlled runtime plan · no cloud write authority

1. Require green offline tests and the restricted writer emulator job on this SHA. The loopback demo emulator exercises unique create, collision rejection, versioned update and conditional cleanup. Admin emulation cannot validate cloud IAM. Keep all seven gates OPEN.
2. Before any staging write obtain separate written owner approval specifying commit, project, database, exact random fixture path, operations, operator, isolated time window, separately authorised cleanup operator and expiry. Confirm no customer data, integrations or triggers at the reserved path. Verify cleanup authority first. Use short-lived existing identities only. Abort if any prerequisite is missing.
3. In a future approved isolated window check database metadata, exact masked document get and a bounded list on a dedicated empty probe collection for each allowed scope. Never export document contents. For synthetic only use create with exists=false, verify a marker and update with the captured updateTime. For delete denial use only the disposable owned marker with updateTime. Stop immediately on any unexpected success. Never add delete to the writer. Have the independent operator verify the marker and version, delete only that version and confirm absence. On collision or version drift stop and escalate without overwriting. Record UTC, operation, identity, expected and observed status, request ID and cleanup receipt. Missing documents, failed preconditions and malformed requests never prove denial.
4. **Default database create, update and delete remain prohibited.** Even a denial test may write. Require separate explicit default-specific owner approval after reviewing an isolated reserved namespace, trigger exclusion, preflight baseline, independent recovery access and exact rollback steps. No real record may be targeted. Require create-only collision protection and independently prepared disposable fixtures for version-bound update and delete. If a write succeeds halt, preserve evidence, quarantine the path, have the separate operator restore the empty baseline only for verified owned versions and confirm absence. If isolation or recovery is uncertain leave the probe unexecuted and the result UNVERIFIED. No such probes are implemented here.

## Writer verification

Principal under review is `boustio-staging-booking-writer@boustio-staging.iam.gserviceaccount.com`. Each cell is a separate Troubleshooter v3 query. Expected decisions come from the disabled writer plan and the existing writer verification contract.

| Database condition context name | datastore.entities.create | datastore.entities.update | datastore.entities.delete |
| --- | --- | --- | --- |
| projects/boustio-staging/databases/boustio-synthetic | CAN_ACCESS | CAN_ACCESS | CANNOT_ACCESS |
| projects/boustio-staging/databases/(default) | CANNOT_ACCESS | CANNOT_ACCESS | CANNOT_ACCESS |

Also require datastore.entities.get and datastore.databases.get only on the synthetic database and datastore.entities.list on neither. The resource name in the condition context omits the service prefix, the type is firestore.googleapis.com/Database and the service is firestore.googleapis.com. Keep timestamps in UTC. Each result records the principal, exact tuple, expected and observed state, HTTP status, allow and deny explanations at decision level, attempt and time. Only a complete consistent response for the requested tuple can match. A request failure including a 403, incomplete policy visibility, unknown condition, malformed response or missing evidence cannot prove denial. An unexpected grant or denial is a mismatch. Assess inherited roles, group membership, impersonation, principal access boundaries and conditions independently. Troubleshooter does not prove deployed identity or transaction behaviour.

Push runs offline tests only. Run both protected workflows on the same reviewed SHA. staging-booking-writer-verification exercises only the short-lived writer read probes. staging-runtime-iam-probe runs the independent policy job using its own validated GitHub workflow identity, protected staging environment and direct federation, without impersonation. Require both evidence sets. A green writer run alone cannot establish effective permissions. The writer probe checks writer identity, a masked synthetic missing-document read and default read denial. No writer write or signing test is performed. Neither the successful prerequisite job nor a read denial proves write isolation. Keep blocked if either protected job is skipped, fails or lacks sufficient visibility.

An independently authorised reviewer can run the same Python 3.10+ collector on the verified revision from a trusted Cloud Shell with existing access. Use a private directory outside the checkout, no debug logging and no impersonation. Do not enable missing services or expand access.

```sh
umask 077
evidence_dir=$(mktemp -d)
GITHUB_SHA=$(git rev-parse HEAD) python3 -I security/staging_iam_review.py > "$evidence_dir/review.json"
```

After a separately approved conditional policy change use `--recent-condition-change` to retain both attempts and wait five minutes before a single retest if the first matrix is incomplete or mismatched. For Actions wait the same interval before a new protected dispatch. No change was requested here. Keep both attempts and investigate any unexpected access. Retain sanitized output, revision, run ID, operator, reviewer, scope, UTC times, logging visibility and decision in the restricted evidence record. Never commit raw policies, logs, keys, credentials, signed payloads, customer data or URLs. Exit zero indicates automated contextual checks and required evidence were returned. It never certifies database isolation. Independent review remains mandatory.

## Evidence register

### Owner Cloud Shell screenshots · 2026-12-14 · case 10480510

Owner-supplied terminal output for boustio-staging (1035453677284). Separate identity from the protected GitHub reviewer. Screenshots and raw logs are excluded from the repository.

- One direct writer binding with SyntheticBookingWriterOnly and the exact synthetic-only expression. BoustioStagingBookingWriter (GA) contained only datastore.databases.get and datastore.entities.create, get and update. Ancestry listed just the project. No deny policies appeared in the project listing.
- Initial synthetic requests returned 403. With x-goog-user-project set to boustio-staging, all twelve project-context requests returned HTTP 200. The synthetic context returned CAN_ACCESS for create, update, get and database get and CANNOT_ACCESS for delete and list. The default context returned CANNOT_ACCESS for all six. All twelve displayed overall decisions matched. The screenshots omit echoed tuples and detailed allow and deny explanations. They do not establish runtime isolation or replace the protected evidence requirements.
- The filtered project auditConfigs result was empty for iam.googleapis.com, iamcredentials.googleapis.com and allServices. The owner queried the exact SignBlob filter below with 90-day freshness and a 100-entry cap. No rows or error appeared. Historical capture and retention remain unverified. No caller, signer or dependency can be excluded.
- Owner Cloud Shell project testIamPermissions returned HTTP 200 with both logging.logEntries.list and logging.privateLogEntries.list. This confirms current project permissions for that session only. The separate GitHub reviewer previously returned neither. An empty search cannot prove non-use. 
- Owner steps 11–12 showed two active global buckets with 30 and 400 days of retention. The display omitted bucket names. The _Default sink was enabled with an empty exclusions list. Owner step 13 confirmed the staging global _Default bucket is ACTIVE with 30-day retention. A 90-day query cannot recover expired entries. Step 14 listed only _Required and _Default, both enabled with destination type logging.googleapis.com. No additional project export sink was listed. The output omitted exact destinations and inclusion filters. Historical archives and Data Access coverage remain unverified. Current sink settings cannot establish that SignBlob events were captured or retained throughout the 90-day search. Preserve Token Creator bindings. No audit configuration change, cloud write probe or activation approved. All seven gates remain OPEN.


### Protected project-context evidence · 2026-12-14 22:02 UTC

[Run 49403484392](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49403484392) at 7bfd40865a44c76cccc7301ea632922fe58e8836 remains BLOCKED.

- [Writer and signing evidence](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49403484392/job/152059364460) returned HTTP 200 for all six permissions on each of the two contexts above. All twelve decisions were UNKNOWN_INFO for both allow and deny explanations. Zero verified. Neither default denial nor synthetic access is established.
- Project policy HTTP 200. One direct writer binding with the exact recorded synthetic CEL. No direct unconditional writer grant or public binding observed. Role definition, ancestry and project deny listing each returned 403. Inherited permissions and least privilege remain unverified.
- No project audit entries for iam.googleapis.com, iamcredentials.googleapis.com or allServices. Inherited and historical Data Access coverage unknown. Project permission inspection returned 200 with neither logging.logEntries.list nor logging.privateLogEntries.list. SignBlob entries.list returned 403 for 2026-09-15T22:02:25Z through 2026-12-14T22:02:25Z exclusive. Dependencies remain unknown. Preserve Token Creator grants.
- [Calendar evidence](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49403484392/job/152059364998) returned UNKNOWN_INFO for both Auth checks and four Firestore contexts. Six other Firestore requests returned 429. Subsequent calendar batches allow one 65-second cooldown and retain the first 429 in priorStatuses. Repeated failures remain unverified.
- Next use an existing authorised independent reviewer with hierarchy, custom role, deny and private Data Access visibility. Inspect inherited audit settings and retention before interpreting logs. Follow the Cloud Shell procedure on the reviewed SHA. Do not expand the writer or federation grants, enable logging or run write probes.


- [49370119252](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49370119252) passed writer reads. Google STS rejected the reviewer workflow identity with unauthorized_client at the provider attribute condition before issuing a token. All twelve checks and signing audit remain unverified. No missing GitHub secret was indicated. The exact failed expression is unknown. [48259583975](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/48259583975) authenticated the runtime workflow but ancestry was denied and policy answers were UNKNOWN_INFO.
- FEDERATION_NOT_SUCCESSFUL means inspect the protected auth step and compare actual claims against the existing provider condition read-only. MISSING_AUTH_OUTPUT means inspect the pinned action output. TOKEN_PRESENT alone proves no visibility. For incomplete decisions ask an existing authorised reviewer to inspect relevant hierarchy policies, deny policies, role definitions and group membership. For unavailable or empty logs confirm IAM Credentials Data Access recording, retention and log view scope including private entries. Use the Cloud Shell procedure above if needed. Do not relax federation conditions, add keys or change grants.

- [Historical read probe 48503455982](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/48503455982) and [owner review](../staging-backend/writer-iam-review-2026-12-10.md) document read isolation and unsupported HTTP 501 introspection. Neither establishes the six write decisions.
- 2026-12-14 19:11:53 UTC, local collector, base 6c7447c5b56e85e279168496bfcdc6eeb802758e. All twelve individual decisions including all six above were UNVERIFIED, NO_REVIEWER_CREDENTIAL. No API response. Audit window 2026-09-15 19:11:53 through 2026-12-14 19:11:53 UTC, end exclusive. No log visibility. Actual signing callers, targets and dependencies remain unknown. No policy change or propagation retest.
- [Existing dependency review](../staging-backend/firebase-token-creator-dependency-review.md) and [independent review checklist](staging-independent-iam-review.md) remain required. Do not populate physical preflight evidence from synthetic fixtures.

### Protected follow-up · 2026-12-14 UTC

[Run 49391217802](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49391217802) on cc4e1e8d4612eb17353c23129e481d034de6e93d authenticated the direct staging reviewer (TOKEN_PRESENT). Verification remains BLOCKED.

- [Writer evidence](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49391217802/job/152015672829) returned HTTP 400 for create, update, delete, get, list and databases.get on each database above. No effective decisions. The writer collector suppressed raw error bodies.
- [Independent calendar probe](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49391217802/job/152015672367) reported INVALID_ARGUMENT for both exact Firestore database names. Project ancestry was inaccessible and both Firebase Auth decisions returned UNKNOWN_INFO. Ask Firebase Support under case 10480510 for a supported v3 access tuple for both named and default databases. Confirm how to evaluate conditional database access before accepting any alternative. Project-level decisions alone cannot verify database isolation.
- Cloud Logging entries.list returned HTTP 403 for signBlob from 2026-09-15T20:59:43Z inclusive to 2026-12-14T20:59:43Z exclusive. Signing callers, targets and dependencies remain unknown. Have an existing authorised reviewer check the staging log scope, Data Access coverage and retention, and effective logging.logEntries.list and logging.privateLogEntries.list access or applicable log view access. Review the denial reason before proposing any access change. Preserve Token Creator bindings and all seven OPEN gates.

## Signing audit

```
protoPayload.serviceName="iamcredentials.googleapis.com"
(protoPayload.methodName="SignBlob" OR protoPayload.methodName="google.iam.credentials.v1.IAMCredentials.SignBlob")
```

Inspect iam.googleapis.com and allServices auditConfigs at project and ancestor levels for DATA_READ and exemptions. Check service-specific coverage, exclusions and historical retention. Logging permission results test effective logging.logEntries.list and logging.privateLogEntries.list, independent of the role name roles/logging.privateLogViewer. A 403, missing permission, hidden view, previously disabled logging or empty history leaves dependencies unverified. Have an existing authorised reviewer confirm visibility in the appropriate log view. Request a separate owner decision before any logging configuration or IAM change.

The collector reads project-scoped Cloud Logging entries for the preceding 90 days, using the method filter above and restricting results to the Data Access log for IAM Credentials SignBlob Data Access events. It follows even empty continuation pages, marks pagination failures incomplete and distinguishes caller, delegation chain, target and status. Review adminCaller events for firebase-adminsdk-fbsvc@boustio-staging.iam.gserviceaccount.com. Separately examine adminDelegate and adminTarget events. A target is not necessarily the caller. Resolve numeric account IDs against read-only inventory. Verify timestamps, successful versus failed calls, delegation and corresponding workload revisions in restricted logs. Check Data Access logging coverage, exclusions, retention, sinks, cross-project targets and workload cycles before drawing conclusions. No visible entries cannot establish non-use. Never inspect signed content. Local private-key signing may leave no IAM Credentials event.

Configured identities in staging-backend/index.cjs are boustio-staging-calendar, boustio-staging-booking-writer and boustio-staging-auth-verifier at boustio-staging.iam.gserviceaccount.com. Deployment and actual caller identities remain unverified. Source review of index, Google SDK dependencies and identity adapter, identity runtime, staging auth adapter and booking verifier found token verification and ID-token acquisition but no explicit createCustomToken, getSignedUrl or signBlob. Verify other environments, managed Firebase workloads, schedulers, jobs, default credentials and delegated chains independently. For custom tokens identify the configured signer, caller and token exchange consumers. For signed Storage URLs identify signer, expiry, methods and required object permissions. Separate ID token issuance, access token generation, signJwt and implicit delegation from signBlob. Review the full Token Creator permission set, including alternative paths to the writer.

## Proposed migration and rollback · no execution authority

1. Require complete inventory and independent IAM review. Record each observed caller → target, permitted operation, workload, owner, evidence timeframe and last successful use. Investigate unresolved identities and failed calls. Do not select a target by inference or grant access to the restricted writer.
2. Before any change obtain explicit owner approval for the specific bindings, test window, rollback and operator. Securely capture project and target account version-3 policies, conditions, etags and inherited grants. Establish baseline error rates and isolated synthetic authentication and short-lived Storage URL tests without logging tokens or URLs.
3. Only under separate authority, evaluate the smallest supported permission set on each proven target service account. If Token Creator is required, bind the exact caller on that account only. Avoid project-wide, group or wildcard replacements. Validate effective scope independently while the old grant still exists. Successful calls during overlap do not prove the narrower binding suffices.
4. Require explicit owner approval before retiring the exact broad binding. Use etag-protected edits, preserve unrelated grants, allow propagation, repeat signed URL, custom authentication, revoked-token, delegated token, booking and calendar regressions and all database checks. Monitor denied signing, auth and Storage failures over a representative workload cycle. Stop on any uncertainty.
5. On unexpected access, auth failures, signing errors or loss of service, halt rollout and notify the owner through the approved incident process. Only with explicit rollback authority, read fresh policies, compare etags and restore the exact prior binding and condition if removed. Reconcile concurrent changes before retrying. Never overwrite an entire older policy. Remove only newly introduced bindings under approved rollback scope. Reverify baseline, denial matrix and dependencies, retain before/after evidence, keep activation disabled.

## Owner monitoring window closed · 17 December 2026 · case 10480510

Firebase Support confirmed that IAM Credentials inherits IAM DATA_READ logging. The owner authorised temporary staging logging only. The owner’s Cloud Shell screenshots record the following UTC times.

| Check | Evidence |
| --- | --- |
| 15 December 07:40:33 | Start bound after private backup. The setting was present at 07:47:18. |
| 17 December 09:28:42 | The last query showed zero SignBlob events, failures, pairs and incomplete entries. |
| 17 December 09:30:20 | Restore reported preservation of other current settings. The follow-up status showed `CLOSED IAM_DATA_READ ABSENT`. |

Restoration occurred 49 hours 49 minutes 47 seconds after the start bound, after the 48-hour target and within the 72-hour limit. The query ended 98 seconds before restoration. The screenshots do not establish delivery, full workflow coverage, ingestion cost or absence of signing dependencies. Leave logging closed and Token Creator permissions unchanged.

### Owner review using existing records

1. Compare the timestamps above with the saved report and restoration screenshots. Retain the private backup outside the repository.
2. For each authentication, booking, calendar and scheduled signing workflow, record whether existing test results show it ran during the window. Mark missing evidence unknown.
3. Record any existing ingestion or billing evidence separately. Zero matching events cannot establish zero cost.
4. Keep signing attribution and runtime database isolation open for review. These checks require no new cloud operations and do not replace independent sign-off.

The protected collector now requires a successful Admin SDK caller or delegate event within the requested window. Failed calls remain visible for investigation. A successful observation cannot demonstrate complete coverage or authorise permission changes. The 90-day query does not imply 90 days of retention. The owner window and protected reviewer are separate evidence sources. No cloud probes, permission migration or activation authorised by these results.

### SignBlob evidence integrity

A malformed delegation chain, conflicting target references, unexpected log source or a non-empty status without a numeric code leaves signing unverified. Empty status objects and omitted statuses follow the API's default success code. A request name can supply a target when resourceName is absent. When identifiers differ, resolve the service account identity separately before drawing conclusions. Never infer equivalent email and numeric IDs from these strings alone. Retain the existing project-wide permissions until a separate reviewed migration is approved.

The offline collector applies the same rule to the caller and each delegate. If both principalEmail and principalSubject are present they must resolve to the same service account identifier. Missing mappings, malformed values and conflicting aliases remain UNVERIFIED. A matching serviceAccount prefix is accepted. This change does not establish delivery of any cloud audit events or authorise a Token Creator change.

### GitHub coverage review · 21 December 2026

GitHub Actions returned 840 of 840 repository runs created from 15 December 07:40:33 through 17 December 09:28:42 UTC, all push events. These included 13 successful staging booking writer verification workflows. A push success cannot be counted as a protected manual writer test. The [writer workflow](../.github/workflows/staging-booking-writer-verification.yml) gates the connected job on manual dispatch. The [historical calendar and writer checks](owner-verification.md#historical-read-isolation-review) predate this window.

Creation times exclude earlier runs continuing into the window. Event counts cannot establish job-level cloud calls, external scheduler activity, workload coverage or logging delivery. Authentication, booking, calendar and scheduled signing attribution remain unknown. Keep restored logging and Token Creator unchanged.
