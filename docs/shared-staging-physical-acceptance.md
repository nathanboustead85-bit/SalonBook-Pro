# Physical Samsung staging acceptance — 2026-12-02

Status: blocked pending independently verified staging configuration. On 2026-12-07 the owner gave conditional approval to prepare and activate isolated synthetic-only physical Samsung testing only after outstanding security checks pass. This is not evidence of completed independent review, permission verification, or deployment authorization flags. No cloud resources changed.

Candidate project: boustio-staging; candidate HTTPS origin: https://boustio-staging.web.app. Neither is an approved runtime endpoint. The December 1 console observations are not independent evidence.

## Before activation

Conditional approval does not override any preflight blocker. Keep activationApproved, deploymentEnabled and all live-service flags unchanged until evidence is verified. No production or DEV access is authorized.

1. Verify project identity, effective IAM, published deny-all client database rules, Auth configuration, App Check policy and separate synthetic data namespace.
2. Confirm billing requirements, budget alerts and owner approval before provisioning any paid resource.
3. Prepare a separately installed staging package uk.co.boustio.staging with HTTPS-only transport and no DEV storage or production Firebase configuration. Existing disabled package stays offline until approval.
4. Verify server token expiry/revocation, tenant isolation and synthetic-only enforcement in the actual staging environment. Do not reuse emulator bypasses or synthetic headers as authentication.
5. Record approved endpoint, rollback/disable mechanism and independent evidence before enabling network access.

## Physical acceptance sequence (after approval)
- Sign in with synthetic customer in staging website and synthetic employee in Samsung staging app.
- Book one available slot; verify identical appointment ID, date, time, status and revision on both surfaces.
- Reschedule, then cancel from website; verify revisions 1 and 2 on device and no duplicate records.
- Interrupt device connectivity, change employee grants, reconnect and verify denied data clears.
- Confirm other business and customer accounts cannot read the fixture.
- Stop staging access and verify app fails closed. Keep original DEV app and records untouched.

All seven launch gates remain open. Public bookings, payments, messaging, deployment and DEV migration remain disabled. Emulator browser and Android runtime results support the test design but are not cloud or physical-device evidence.
