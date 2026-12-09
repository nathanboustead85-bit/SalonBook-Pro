# Database access review — 2026-12-09

Manual Google Cloud Policy Troubleshooter screenshots supplied by owner, reviewed with AI; not independent certification or machine-verifiable evidence.

Calendar: project-level datastore get/list and Firebase users get granted; datastore create/update/delete and Firebase users update not granted.

Booking writer: project-level datastore get/create/update conditionally granted; datastore delete and Firebase users update not granted. Custom role contains datastore.databases.get and datastore.entities.get/create/update. Observed binding condition SyntheticBookingWriterOnly:

```cel
resource.type == "firestore.googleapis.com/Database" && resource.name == "projects/boustio-staging/databases/boustio-synthetic"
```

Database resource input was rejected by console Policy Troubleshooter. Database-level effective access remains UNVERIFIED, not passed. No cloud permissions changed.

## Outstanding acceptance criteria

Separate authorised staging verification must establish actual writer identity, named database access for get/create/update and transaction completion using disposable synthetic fixtures, denial of delete and access to other databases, and no Firebase user mutation authority. Use non-mutating permission evaluation for forbidden writes; never attempt a mutation against non-synthetic data. Fixture cleanup must use separately authorised procedures, not expanded writer permissions. Record exact resource, identity, permission, result and timestamp; unknown or unsupported evaluations remain unresolved. No impersonation grants or permission expansion to obtain evidence. Independent review and explicit owner approval remain required. All seven launch gates remain open; deployment and activation remain disabled. This document is evidence tracking only and does not execute a cloud test.

## Owner console follow-up — 2026-12-09, 15:36–16:48 UTC

Screenshots inspected in conversation (not independently authenticated evidence): project ID boustio-staging and number 1035453677284 match federation configuration. Manage Resources shows project directly under No organization, with no parent folder shown. Owner saved a new SyntheticCalendarReaderOnly condition on Cloud Datastore Viewer; reopened editor showed resource.type == "firestore.googleapis.com/Database" && resource.name == "projects/boustio-staging/databases/boustio-synthetic". Firebase Authentication Viewer remains unchanged. No explicit linter success captured. Prior unrestricted reader binding finding is addressed at configuration level only; effective permissions must be re-evaluated after this change.

Firestore inventory shows active (default) and boustio-synthetic databases. Existing boustio-iam-probe document shows state updated and synthetic true; actor and execution provenance not established. Firebase rules editor for boustio-synthetic shows version 2 recursive deny-all rule (allow read, write: if false;). Published release identity and direct client denial remain unverified. No rules or records changed during inspection.

These observations do not satisfy independent review, runtime identity or effective access gates. No activation flags changed.

## Historical writer probe log verification — reviewed 2026-12-09

Run 48006201637, job 147272906825, 2026-12-08 06:55 UTC: https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/48006201637/job/147272906825. Job logs inspected: authentication configured for boustio-staging-booking-writer@boustio-staging.iam.gserviceaccount.com; named database probe GET returned expected 404, default GET returned 403 PERMISSION_DENIED. Named database disposable probe POST, conditional PATCH and GET returned 200; DELETE returned 403; subsequent GET returned 200 and script asserted state updated. Default database non-creating conditional update returned 403 PERMISSION_DENIED. The script generates probe- plus random UUID in boustio-iam-probe, matching the observed document shape, but logs do not establish the exact screenshot document ID. These are historical federated writer REST operations, not evidence of a deployed Functions identity or a multi-document Firestore transaction. Default create/delete denial, current effective reader permissions after condition change, verifier and impersonation scope, published client rules and independent review remain outstanding. No new cloud probe, deployment, permission change or activation authorised by this entry.

## Database-specific probe outcome — 2026-12-09 16:57 UTC

Run 48355286191, job 148486671241: https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/48355286191/job/148486671241. Direct IAM inspection confirmed roles/datastore.viewer with SyntheticCalendarReaderOnly. Federation and inventory steps succeeded. Ancestry command failed permission checks despite the continue-on-error step conclusion. Both Firebase Auth policy decisions returned UNKNOWN_INFO. All ten database-level evaluations returned INVALID_ARGUMENT for the supplied Firestore resource names. Final completeness enforcement correctly failed. No effective access decision established by these errors.

Do not repeat this probe unchanged or expand CI permissions to obtain a pass. Independent reviewer should determine supported resource evaluation methods with existing authorized access, reconcile historical writer REST evidence and current reader binding, and report unsupported checks explicitly. Published rules release and runtime enforcement evidence remain open. No activation or deployment authorized.
