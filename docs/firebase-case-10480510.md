# Firebase Support case 10480510 · staging evidence and change plan

**BLOCKED.** Owner-relayed Firebase Support guidance replaces unsupported database-level permission introspection with IAM Policy Troubleshooter and recommends target-account scoping for Token Creator. This is supporting guidance only. No change to IAM, API enablement, workload activation, production, payments, data or the seven OPEN launch gates is approved.

## Writer verification

Principal under review is `boustio-staging-booking-writer@boustio-staging.iam.gserviceaccount.com`. Each cell is a separate Troubleshooter v3 query. Expected decisions come from the disabled writer plan and the existing writer verification contract.

| Full Firestore resource | datastore.entities.create | datastore.entities.update | datastore.entities.delete |
| --- | --- | --- | --- |
| //firestore.googleapis.com/projects/boustio-staging/databases/boustio-synthetic | CAN_ACCESS | CAN_ACCESS | CANNOT_ACCESS |
| //firestore.googleapis.com/projects/boustio-staging/databases/(default) | CANNOT_ACCESS | CANNOT_ACCESS | CANNOT_ACCESS |

Also require datastore.entities.get and datastore.databases.get only on the synthetic database and datastore.entities.list on neither. The resource name in the condition context omits the service prefix, the type is firestore.googleapis.com/Database and the service is firestore.googleapis.com. Keep timestamps in UTC. Each result records the principal, exact tuple, expected and observed state, HTTP status, allow and deny explanations at decision level, attempt and time. Only a complete consistent response for the requested tuple can match. A request failure including a 403, incomplete policy visibility, unknown condition, malformed response or missing evidence cannot prove denial. An unexpected grant or denial is a mismatch. Assess inherited roles, group membership, impersonation, principal access boundaries and conditions independently. Troubleshooter does not prove deployed identity or transaction behaviour.

Push runs offline tests only. The protected manual staging-booking-writer-verification workflow separates direct reviewer federation from the existing short-lived, datastore-scoped writer read probe. The latter checks writer identity, a masked synthetic missing-document read and default read denial. No writer write or signing test is performed. Neither the successful prerequisite job nor a read denial proves write isolation. Keep blocked if either protected job is skipped, fails or lacks sufficient visibility.

An independently authorised reviewer can run the same Python 3.10+ collector on the verified revision from a trusted Cloud Shell with existing access. Use a private directory outside the checkout, no debug logging and no impersonation. Do not enable missing services or expand access.

```sh
umask 077
evidence_dir=$(mktemp -d)
GITHUB_SHA=$(git rev-parse HEAD) python3 -I security/staging_iam_review.py > "$evidence_dir/review.json"
```

After a separately approved conditional policy change use `--recent-condition-change` to retain both attempts and wait five minutes before a single retest if the first matrix is incomplete or mismatched. For Actions wait the same interval before a new protected dispatch. No change was requested here. Keep both attempts and investigate any unexpected access. Retain sanitized output, revision, run ID, operator, reviewer, scope, UTC times, logging visibility and decision in the restricted evidence record. Never commit raw policies, logs, keys, credentials, signed payloads, customer data or URLs. Exit zero only indicates matching decisions and visible audit entries. Independent review remains mandatory.

## Evidence register

- [Historical read probe 48503455982](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/48503455982) and [owner review](../staging-backend/writer-iam-review-2026-12-10.md) document read isolation and unsupported HTTP 501 introspection. Neither establishes the six write decisions.
- 2026-12-14 19:11:53 UTC, local collector, base 6c7447c5b56e85e279168496bfcdc6eeb802758e. All twelve individual decisions including all six above were UNVERIFIED, NO_REVIEWER_CREDENTIAL. No API response. Audit window 2026-09-15 19:11:53 through 2026-12-14 19:11:53 UTC, end exclusive. No log visibility. Actual signing callers, targets and dependencies remain unknown. No policy change or propagation retest.
- [Existing dependency review](../staging-backend/firebase-token-creator-dependency-review.md) and [independent review checklist](staging-independent-iam-review.md) remain required. Do not populate physical preflight evidence from synthetic fixtures.

## Signing audit

The collector reads project-scoped Cloud Logging entries for the preceding 90 days, including IAM Credentials and IAM SignBlob methods and iam.serviceAccounts.signBlob authorization checks. It follows even empty continuation pages, marks pagination failures incomplete and distinguishes caller, delegation chain, target and status. Review adminCaller events for firebase-adminsdk-fbsvc@boustio-staging.iam.gserviceaccount.com. Separately examine adminDelegate and adminTarget events. A target is not necessarily the caller. Resolve numeric account IDs against read-only inventory. Verify timestamps, successful versus failed calls, delegation and corresponding workload revisions in restricted logs. Check Data Access logging coverage, exclusions, retention, sinks, cross-project targets and workload cycles before drawing conclusions. No visible entries cannot establish non-use. Never inspect signed content. Local private-key signing may leave no IAM Credentials event.

Configured identities in staging-backend/index.cjs are boustio-staging-calendar, boustio-staging-booking-writer and boustio-staging-auth-verifier at boustio-staging.iam.gserviceaccount.com. Deployment and actual caller identities remain unverified. Source review of index, Google SDK dependencies and identity adapter, identity runtime, staging auth adapter and booking verifier found token verification and ID-token acquisition but no explicit createCustomToken, getSignedUrl or signBlob. Verify other environments, managed Firebase workloads, schedulers, jobs, default credentials and delegated chains independently. For custom tokens identify the configured signer, caller and token exchange consumers. For signed Storage URLs identify signer, expiry, methods and required object permissions. Separate ID token issuance, access token generation, signJwt and implicit delegation from signBlob. Review the full Token Creator permission set, including alternative paths to the writer.

## Proposed migration and rollback · no execution authority

1. Require complete inventory and independent IAM review. Record each observed caller → target, permitted operation, workload, owner, evidence timeframe and last successful use. Investigate unresolved identities and failed calls. Do not select a target by inference or grant access to the restricted writer.
2. Before any change obtain explicit owner approval for the specific bindings, test window, rollback and operator. Securely capture project and target account version-3 policies, conditions, etags and inherited grants. Establish baseline error rates and isolated synthetic authentication and short-lived Storage URL tests without logging tokens or URLs.
3. Only under separate authority, evaluate the smallest supported permission set on each proven target service account. If Token Creator is required, bind the exact caller on that account only. Avoid project-wide, group or wildcard replacements. Validate effective scope independently while the old grant still exists. Successful calls during overlap do not prove the narrower binding suffices.
4. Require explicit owner approval before retiring the exact broad binding. Use etag-protected edits, preserve unrelated grants, allow propagation, repeat signed URL, custom authentication, revoked-token, delegated token, booking and calendar regressions and all database checks. Monitor denied signing, auth and Storage failures over a representative workload cycle. Stop on any uncertainty.
5. On unexpected access, auth failures, signing errors or loss of service, halt rollout and notify the owner through the approved incident process. Only with explicit rollback authority, read fresh policies, compare etags and restore the exact prior binding and condition if removed. Reconcile concurrent changes before retrying. Never overwrite an entire older policy. Remove only newly introduced bindings under approved rollback scope. Reverify baseline, denial matrix and dependencies, retain before/after evidence, keep activation disabled.
