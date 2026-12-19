# G3 · Firestore client access evidence

**OPEN · NO-GO.** The [client test](../tests/firestore-owner-boundaries.test.cjs) exercises the repository's [Firestore rules](../firestore.rules) in a dedicated loopback emulator. It requires project `demo-boustio-g3` and host `127.0.0.1:8080`. The local rules file reviewed on 19 December 2026 had SHA-256 `73aad210d15288496165fe6f68721e50c4a6badacfbcbab9d6444274bd34429d`.

The local run passed eight cases and the enclosing record comparison. Only fixture setup and snapshots use the test library's privileged context. All access assertions use ordinary simulated client identities. A denial counts only for the Firestore permission-denied result.

| Case | Expected and observed locally |
| --- | --- |
| Verified owner | Created, updated and read a synthetic profile. Read and listed own appointments, conversations and nested messages. |
| Other verified owner, unverified owner and guest | Each received denials for get, list, create, update and delete on the four private record types. |
| Direct owner restrictions | Profile listing and removal denied. Direct writes to appointments, conversations, messages, locks, request receipts and migration markers denied. Internal lock, receipt and migration marker reads denied. |
| Same document IDs | Both owners read and listed their own appointment, conversation and message under the same IDs. Each received only the expected owner marker and document path. |
| Concurrent edits | Both owners updated their own profile concurrently with distinct notes. The two profile timestamps came from the server. Every other field and all eleven other documents matched the saved snapshot. |
| Mixed batch | Each owner tried updating their own profile and the other owner's profile together. Both write orders were denied for both owners. |
| Permitted retry | Each owner retried only their own edit. The other profile stayed unchanged after each successful commit. |
| Public directory | A guest could read a published entry. Draft reads, directory listing and direct publication were denied. |

The two owners use matching profile, appointment, conversation and message IDs under separate paths. After fixture setup, the test captured thirteen documents. It compared paths and field contents after the paired reads, after each of four rejected batches and before permitted retries. The comparison after concurrent edits uses a new snapshot taken after the permitted retries. Each comparison covers the fixture collections only. The two original DEV appointments and customer data were outside the test environment.

## Check on Samsung

1. Open the [workflow history](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/workflows/boustio-firestore-owner-boundaries.yml?query=branch%3Aboustio-release-integration). Choose the run matching the rules revision under review.
2. The [offline comparison](../tests/firestore-rule-evidence.cjs) checks each emulator configuration against its expected rules path and compares that file with the checksum in its own section of this guide. A missing or mismatched checksum stops the corresponding client suite. Treat any mismatch as a reason to review the change before updating this record. A matching local file says nothing about which revision Firebase currently serves.
3. Open **client-rules** and expand **Verify client rules on the local demo database**. Match the rules checksum. Check the eight cases, enclosing comparison and zero failures or skips.
4. Keep the run URL, revision, UTC date and observations in a private note. If a different revision or checksum appears, treat it as separate evidence.

This check does not establish published rules, named database coverage, server IAM or real authentication status. The first test covers the root rules only. The hosting backend uses a [separate rules file](../hosting-backend-emulator/firestore.rules). The [Phase 78.8 requirements](phase78-8-review-handover.md#seven-launch-gates) for deployed revision evidence and separately authorised, witnessed synthetic staging checks remain outstanding. No cloud tests, deployment or gate approval are included.

## Website emulator rules

The [website test](../tests/firestore-hosting-boundaries.test.cjs) runs in a fresh loopback emulator with project `demo-boustio-g3-hosting` and [the website configuration](../firebase.backend-emulator.json). The reviewed hosting rules SHA-256 is `f3c89c2262f26ae917a01afbaf5d6186cb3f9f0bc31d9ff9efc740552a2a14d3`. In the same workflow open **Verify separate hosting rules on a fresh local demo database**. Check the checksum, three client cases and enclosing record comparison.

The verified owner, another customer and a guest each received explicit permission denials for get, list, create, update and delete on five synthetic paths. These cover a preview business, a nested appointment, business setup, an owner appointment and a published directory entry. The latter two distinguish the website configuration from the root rules. Five documents matched the expected IDs, counts and contents before and after all 75 denied operations.

The fixture contexts are local. This verifies direct client access restrictions only. Backend authorisation, cloud permissions and deployed rules still require separate evidence.

## Backend calendar session checks

The same owner must remain verified when a calendar read finishes, including when the store returns no snapshot. The service repeats identity verification and checks the current time before reporting absence. A valid owner receives 404 for a missing calendar. Expired, unverified or changed identities receive 401 without any appointment fields. The runtime response uses `Cache-Control: no-store`.

The [service tests](../hosting-backend-emulator/staging-calendar-service.test.cjs) use synthetic claims and a fake store. The [runtime tests](../staging-backend/runtime-calendar.test.cjs) also advance the clock during the final verification. These checks do not establish live IAM, deployed database rules or actual revocation behaviour.
