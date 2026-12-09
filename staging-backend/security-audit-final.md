# Boustio staging security audit — final development report
Date: 2026-12-09
Status: AI-assisted development review completed; independent review and connected staging authorization outstanding. This report is not certification, a penetration test or permission to deploy.

## Evidence register
All runs below refer to this repository's GitHub Actions. Passing isolated tests demonstrate the tested behavior, not live cloud enforcement.

| Stage | Evidence | Development disposition |
| --- | --- | --- |
| 1 Backend review | security-audit-stage1.md; run 48282025646 | Source review recorded; cloud findings open |
| 2 Request validation | run 48292495526 | Raw body size, JSON parsing and conflicting parsed body tested |
| 3 Verifier transport | run 48295832651 | Bounded response, invalid UTF-8 and malformed response rejection tested |
| 4 Website | run 48300296918 | Identity changes, input validation, confirmation and replay protection tested |
| 5 Android | run 48308317090 | Disabled transport, backup exclusions and diagnostic redaction tested |
| 6 Employee access | runs 48310965431 and 48317344301 | Authorization, grant withdrawal, business isolation and browser concurrency tested |
| 7 Recovery | runs 48323743087 and 48327165343 | Receipt replay, damaged records and synthetic fixture lock consistency tested |
| 8 Final report | this document | Independent reviewer sign-off pending |

Latest verified recovery workflow: https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/48327165343 (both jobs successful, 35 recorded steps).

## Findings and residual risks
- Request and response validation findings from stage 1 addressed and regression tested.
- Booking recovery now refuses confirmation when the associated appointment or required locks are inconsistent. Emulator audit verifies complete fixture lock/receipt correspondence and absence of overlaps. Existing cloud records and all possible writers have not been audited; missing locks on unrelated appointments remain a residual risk. Verify clean synthetic fixture state and exclusive authorized writer paths before activation.
- Android backup rules inspected in built APK; physical device transfer behavior remains unverified.
- Employee authorization tested in isolated preview and emulator paths; deployed enforcement remains unverified.
- Privacy review limited to tested staging data minimization, access controls and credential handling. Production retention, deletion, lawful processing, incident response, backup restoration and external penetration testing are not certified by this report.

## Independent review acceptance checklist
Use database-access-review.md and physical-test-preflight.cjs as controlling requirements. Record actual scoped evidence and timestamps for each of the following; unknown is not a pass:
1. Effective inherited grants, conditions, groups and denies.
2. Actual reader, writer and separate verifier identities.
3. Calendar reader synthetic database access and write denial.
4. Restricted writer named database get/create/update and transaction behavior; forbidden permissions denied.
5. Default database read and mutation denial.
6. Revocation lookup and restricted verifier invocation.
7. Keys, impersonation, token creation and deployment identity scope.
8. Exact federation scope and negative cases.
9. Effective DEV and production isolation.
10. Published synthetic database rules and direct client denial.

The manual project-level IAM review is partial evidence only. Database resource evaluation was rejected and effective database access remains unverified. Do not expand permissions or attempt prohibited writes to obtain evidence. Use separately authorized synthetic fixtures and cleanup; forbidden writes require non-mutating evaluation.

## Release decision
NO GO for connected staging activation or commercial launch at this checkpoint. Isolated emulator development may continue. Independent reviewer must supply genuine scoped evidence and review reference; owner must separately approve the synthetic physical demo and deployment. Preserve all seven launch gates, existing tests, DEV appointments and customer records. Live bookings, payments, messaging and DEV migration remain disabled. No approval flags or permissions changed by this report.
