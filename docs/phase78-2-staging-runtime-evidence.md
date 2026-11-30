# Phase 78.2 — staging evidence (2026-11-30)
Owner-supplied console screenshots identify separate boustio-staging project, Spark plan, one visible human Owner (Legacy), five Firebase service identities, and no listed user-managed keys for the Admin SDK account. Project-level Admin SDK Token Creator, Authentication Admin and App Check Admin require scope review. Screenshots are not a complete effective IAM policy audit.

Provider github-actions in boustio-github-staging is enabled; owner-supplied CEL condition restricts repository and owner numeric IDs, exact repository, branch, custom environment subject, workflow path and manual dispatch. No cloud configuration changed.

Reviewed actual GitHub job logs:
- https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/46311818531 : eight identity claims matched, environment matched, STS exchange and dedicated tester impersonation succeeded.
- https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/46314163746 : additionally no tested project-level permissions returned in staging or production.
- https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/46316990042 : additionally Firestore database metadata requests denied in both projects. This is not proof of document-level denial.

Outstanding: independent IAM review, negative federation runtime tests, synthetic document-level access denial, effective production isolation. No production document reads or writes authorized. No launch gate closed. Do not broaden provider conditions or grant additional privileges merely to pass tests.
