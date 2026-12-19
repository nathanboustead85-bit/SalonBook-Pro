# G3 · Firestore client access evidence

**OPEN · NO-GO.** The [client test](../tests/firestore-owner-boundaries.test.cjs) exercises the repository's [Firestore rules](../firestore.rules) in a dedicated loopback emulator. It requires project `demo-boustio-g3` and host `127.0.0.1:8080`. The local rules file reviewed on 19 December 2026 had SHA-256 `73aad210d15288496165fe6f68721e50c4a6badacfbcbab9d6444274bd34429d`.

The local run passed four cases and the enclosing record comparison. Only fixture setup and snapshots use the test library's privileged context. All access assertions use ordinary simulated client identities. A denial counts only for the Firestore permission-denied result.

| Case | Expected and observed locally |
| --- | --- |
| Verified owner | Created, updated and read a synthetic profile. Read and listed own appointments, conversations and nested messages. |
| Other verified owner, unverified owner and guest | Each received denials for get, list, create, update and delete on the four private record types. |
| Direct owner restrictions | Profile listing and removal denied. Direct writes to appointments, conversations, messages, locks, request receipts and migration markers denied. Internal lock, receipt and migration marker reads denied. |
| Public directory | A guest could read a published entry. Draft reads, directory listing and direct publication were denied. |

After the permitted profile update, the test captured all nine documents in the relevant collections. The final comparison required identical IDs, field contents and counts. The two original DEV appointments and customer data were outside the test environment.

## Check on Samsung

1. Open the [workflow history](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/workflows/boustio-firestore-owner-boundaries.yml?query=branch%3Aboustio-release-integration). Choose the run matching the rules revision under review.
2. Open **client-rules** and expand **Verify client rules on the local demo database**. Match the rules checksum. Check the four cases, enclosing comparison and zero failures or skips.
3. Keep the run URL, revision, UTC date and observations in a private note. If a different revision or checksum appears, treat it as separate evidence.

This check does not establish published rules, named database coverage, server IAM or real authentication status. It covers the root rules only. The hosting backend uses a [separate rules file](../hosting-backend-emulator/firestore.rules). The [Phase 78.8 requirements](phase78-8-review-handover.md#seven-launch-gates) for deployed revision evidence and separately authorised, witnessed synthetic staging checks remain outstanding. No cloud tests, deployment or gate approval are included.
