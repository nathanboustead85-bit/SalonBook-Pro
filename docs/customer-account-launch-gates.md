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

The [customer page](../website/manage/index.html) keeps the five-second history check active during preview. A valid response leaves the open form in place. A current access denial clears the session and private content. An unavailable check hides history and the preview, then retries the read. Late outcomes from an old session cannot change the next customer's view.

[Offline tests](../tests/phase78-preview-session.test.cjs) simulate rejection, account changes, temporary loss of service and sign-out. The browser check used an intercepted 401. Actual revocation and expiry still require the evidence listed above.
