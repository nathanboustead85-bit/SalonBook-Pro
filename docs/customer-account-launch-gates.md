# Customer account launch gates

Public launch remains blocked. No deployment or live feature activation is authorised.

| Gate | Status | Closure evidence |
|---|---|---|
| Actual time-based recovery link expiry | OPEN | Supported isolated staging test demonstrates expired unused link rejection and unchanged account. |
| Explicit session revocation | OPEN | Supported isolated staging test demonstrates revoked session rejection and private history clearance. |

Previously passed emulator runs: 46644812081 (branded recovery and single-use links), 46646028441 (branded email verification). These are not production approval.

Preserve existing DEV appointments and customer records. Use synthetic accounts only. Both open gates require documented evidence before public launch.

## Recovery page lifecycle

The [isolated account page](../website/account-action/index.html) closes pending and ready forms on pagehide. It discards late link checks and submission outcomes. A previously submitted change may still complete on the server. Check the account through sign-in before requesting another link.

[Offline regressions](../tests/phase78-account-action.test.cjs) cover delayed validation, navigation after validation, delayed action results, simulated invalid or expired links, and a successful single submission. A synthetic rejection cannot establish actual unused-link expiry. No staging revocation evidence is implied.

## Access checks while a customer preview is open

The [customer page](../website/manage/index.html) keeps the five-second history check active during preview. A valid response leaves the open form in place only when the selected appointment still matches exactly once. A current access denial clears the session and private content. An unavailable check hides history and the preview, then retries the read. Late outcomes from an old session cannot change the next customer's view.

[Offline tests](../tests/phase78-preview-session.test.cjs) simulate rejection, account changes, temporary loss of service and sign-out. The browser check used an intercepted 401. Actual revocation and expiry still require the evidence listed above.

## Interrupted recovery checks and submissions

On the local account action page, an interrupted reset link check keeps the form closed and advises reopening the original link. After submission the change may have completed even if no usable reply arrived. The page clears the password, closes the form and advises signing in before requesting another link. It does not retry automatically. Explicit invalid or expired code rejections still direct the user to request a fresh link.

The [synthetic checks](../tests/phase78-account-action.test.cjs) cover connection loss, transient errors and malformed replies. Intercepted Chromium runs covered link check, password change and email verification failures at 360, 390, 768 and 1440 pixels. Real unused link expiry and session revocation remain outstanding.

## Review automatic clearance after emulator revocation on Samsung

1. Open [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/workflows/hosting-backend-emulator.yml?query=branch%3Aboustio-release-integration) for the revision under review. Open **Summary** and match the full commit ID under **Boustio browser review**. Check the Chromium, Firefox and WebKit columns for G2, G3 and G5. If the table is absent, use the individual job results below. Select **browser**. Check that **Verify preview clearance after revocation in Chromium, Firefox and WebKit** passed. It requires a result from every browser. Expand **Browser backend verification** for individual observations.
2. Find “revoked session cleared the open preview and history before fresh sign-in” for Chromium, Firefox and WebKit. Record the revision, job link and each result privately. If the log is unavailable, use the matching summary and the successful **Verify four browser checks** step. Mark a missing result unavailable.
3. Check the ordering. A synthetic customer opens the cancellation preview without submitting it. The Auth emulator revokes the session. The next automatic history poll returns 401. The page removes the preview and history, disables renewal, refresh and sign-out, and stores no browser data in local or session storage. Fresh sign-in restores the history without opening the old preview.
4. Keep this evidence separate from staging revocation, physical handset behaviour and expiry of an unused recovery link. Those require separate observations. Do not revoke a real account or change staging settings for this log review.

### Review incomplete account replies on Samsung

1. Open the account test job for the revision under review. Search for `incomplete account replies cannot unlock a reset or claim a successful change`. Record the revision and job link with the result. Mark missing results unavailable.
2. In the isolated screenshots check that an incomplete link check keeps the password field hidden. After an ambiguous submission the page should suggest checking sign-in without claiming a password change or verified email.
3. Keep synthetic responses separate from successful Auth emulator flows, real elapsed expiry of an unused link and authorised staging revocation. No account action or change to Firebase is needed for this review.

## Check an open appointment on Samsung

1. In the readiness job for the reviewed revision, find “a valid poll clears a changed or missing appointment” and “a change to another visit leaves the selected appointment preview in place”. Record each result and the job link privately.
2. In the isolated screenshots, compare the selected rescheduling time with the view after the visit changed. The old confirmation must disappear and refresh must remain available. The next history read can show the new details. No change is submitted by this check.
3. A removed or duplicated visit, a new revision, a status change or changed schedule, staff or service details invalidate the preview. Cancellation, rescheduling and practice payment panels share this check. It does not prove staging revocation or confirm the outcome of an already submitted request.
