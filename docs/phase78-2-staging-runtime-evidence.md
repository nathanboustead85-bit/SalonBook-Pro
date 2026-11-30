# Phase 78.2 — staging evidence (2026-11-30)
Owner-supplied console screenshots identify separate boustio-staging project, Spark plan, one visible human Owner (Legacy), five Firebase service identities, and no listed user-managed keys for the Admin SDK account. Project-level Admin SDK Token Creator, Authentication Admin and App Check Admin require scope review. Screenshots are not a complete effective IAM policy audit.

Provider github-actions in boustio-github-staging is enabled; owner-supplied CEL condition restricts repository and owner numeric IDs, exact repository, branch, custom environment subject, workflow path and manual dispatch. No cloud configuration changed.

Reviewed actual GitHub job logs:
- https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/46311818531 : eight identity claims matched, environment matched, STS exchange and dedicated tester impersonation succeeded.
- https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/46314163746 : additionally no tested project-level permissions returned in staging or production.
- https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/46316990042 : additionally Firestore database metadata requests denied in both projects. This is not proof of document-level denial.

Outstanding: independent IAM review, negative federation runtime tests, synthetic document-level access denial, effective production isolation. No production document reads or writes authorized. No launch gate closed. Do not broaden provider conditions or grant additional privileges merely to pass tests.

## Additional runtime evidence — 2026-11-30
- Run 46442199647: actual STS attribute-condition rejection for combined unauthorized identity (not exhaustive individual negative cases).
- PR #6 merged by owner using temporary pull-request-only administrator bypass; owner reports bypass removed and rules restored. Cloudflare preview exclusions configured by owner.
- Run 46451298934, job 141962255471: actual logs confirm all previous positive identity and metadata checks plus explicit staging synthetic document GET denial. No production document requests or writes. Fixture existence not independently established; existing-document denial and independent IAM/security approval remain open. No launch gates closed.

## Existing synthetic fixture follow-up — 2026-11-30
Owner screenshot shows synthetic-denial-probe document and purpose field after creation; project identifier is not visible in screenshot, so staging placement is not independently verified. Run 46483917845 job 142078268498 completed successfully at 18:26 UTC; logs explicitly confirm staging synthetic document GET denied, no writes or production document requests. All previous identity and metadata probes passed. Independent approval and confirmation of fixture project remain outstanding; no launch gates closed.

Owner subsequently explicitly confirmed the synthetic fixture is in boustio-staging. This resolves the owner-confirmation item, not independent verification. Independent security approval remains outstanding; no launch gates closed.
