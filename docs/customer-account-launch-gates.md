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
