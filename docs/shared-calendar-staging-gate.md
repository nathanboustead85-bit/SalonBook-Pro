# Shared calendar staging gate

2026-12-01: Owner reported all seven Samsung offline calendar checks passed and both original DEV appointments intact. CI run 46677923701 passed native runtime, Android and signed APK jobs.

OPEN: physical Android to website connectivity. The isolated APK has no INTERNET permission; its calendar is a synthetic offline rehearsal. JVM emulator evidence does not close this gate.

Before any network-enabled staging build: approve an isolated staging project and HTTPS origin; verify server-side business claims, token expiry and revocation, tenant isolation, atomic conflicts, offline stale-data clearing, customer history updates, and no production credentials or local DEV migration. Keep live bookings, payments and messaging disabled. No deployment authorized by this record.

## 2026-12-01 — physical verification preparation

CI evidence: browser run 46719908862 passed Chromium, Firefox and WebKit concurrent amendments and automatic customer history recovery. Native run 46722381324 passed isolated runtime, Android regression and signed APK verification. These are emulator/JVM results, not physical connectivity evidence.

Candidate project: boustio-staging; candidate HTTPS origin: https://boustio-staging.web.app. Neither is approved for activation. Protected DEV project: salonbook-pro-ad5ff. No DEV data, credentials, migration or production endpoints may be used.

### Prerequisites (all pending)
- Independent S1–S7 review and scoped owner approval; confirm published deny-all client rules, effective IAM, Auth and App Check policy, staging-only credentials, billing alerts and stop controls.
- Separately authorize staging provisioning and deployment; verify actual HTTPS origin, server token verification, tenant scope, revocation and expiry before permitting a network-enabled staging-only APK.
- Design a separate staging application ID, storage namespace and signing configuration; retain offline TEST manifest unchanged. No production fallback or cleartext transport.
- Use synthetic business and customer accounts only, with a disposable appointment fixture and no real contact details. Keep real bookings, payments and messaging disabled.

### Physical acceptance sequence (not executed)
1. Confirm staging project, APK identity, HTTPS origin and synthetic account scope; record baseline fixture and revision.
2. Create a synthetic appointment on website; observe Android calendar without manual refresh; compare ID, time, status and revision.
3. Reschedule on Android; observe website customer history automatically; compare the same fields.
4. Race cancellation against rescheduling from separate clients at the same revision; require one successful change and one conflict; verify both clients converge.
5. Disconnect Samsung; require stale rows cleared and mutations disabled. Change fixture from website; reconnect Samsung and verify fresh state before enabling actions.
6. Verify expired/revoked sessions and wrong-business accounts cannot read or mutate; verify no cached private rows after logout.
7. Cancel fixture, confirm released availability and matching history; remove only synthetic fixtures under approved cleanup scope. Owner confirms original DEV appointments and customer records unchanged without exporting them.

Record timestamps, run IDs, anonymized fixture IDs, expected/actual outcomes and reviewer approval. Stop immediately on project mismatch, unexpected permission, stale private data, unexpected cost or any real notification. Do not mark physical verification passed until executed on actual Samsung and website against approved staging. All seven launch gates remain open.
