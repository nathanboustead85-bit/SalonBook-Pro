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

## Android backup candidate

The [Phase 57.9 candidate](../security/candidates/phase57-9-firestore.rules) has SHA-256 `42186658fd7169acf7066d03f5779b6a4f2cbe9037b6a3ef081aee89d8dc3071`.

Use the **Check owner isolation and migration recovery on the Android candidate** step. The root reference permits missing booking mode and has a different backup policy. The candidate requires explicit legacy mode and constrains the backup envelope. Run the same owner cases against each on separate demo instances. Only the candidate suite also rehearses a queued backup and bookings batch crossing migration. Verify rollback of both writes, a standalone backup retry and preservation of the last bookings and migration marker. No deployed revision is inferred from editor text or timestamps.

## Compare the two staging sources on Samsung

Only the owner runs this read-only check in [browser Cloud Shell](https://shell.cloud.google.com/). No Firestore documents are accessed. Keep shell tracing off. Paste one line at a time into the same tab. Stop on any error or permission prompt to enable an API. Never share a token or rules source.

1. Define a GET helper limited to the staging Rules API. The shell function keeps the bearer header out of curl's argument list.

```bash
rules_get() { local t; t=$(gcloud auth print-access-token) || return 1; printf 'Authorization: Bearer %s\n' "$t" | curl -fsS -H @- -H 'x-goog-user-project: boustio-staging' "https://firebaserules.googleapis.com/v1/projects/boustio-staging/$1"; }
```

2. Capture the two active release identities and dates, stopping on missing or ambiguous entries. A paginated response needs separate review.

```bash
revisions() { (set -o pipefail; rules_get releases | jq -er '[select(.nextPageToken == null) | .releases[] | select(.name | test("/releases/cloud[.]firestore(/boustio-synthetic)?$"))] | sort_by(.name) | select(length==2 and .[0].name != .[1].name) | .[] | [.name,.updateTime,.rulesetName] | @tsv'); }
```

```bash
before=$(revisions) && printf '%s\n' "$before"
```

3. Confirm two rows for the expected staging project. Compute the exact UTF-8 source checksum for each single-file ruleset. The output follows the same order as the release rows.

```bash
digest() { local id=${1#projects/boustio-staging/rulesets/}; [[ $id =~ ^[0-9a-fA-F-]{36}$ ]] || return 1; (set -o pipefail; rules_get "rulesets/$id" | jq -ej --arg n "$1" 'select(.name==$n) | .source.files | select(length==1) | .[0].content | strings | select(length>0)' | sha256sum | cut -d' ' -f1); }
```

```bash
while read -r name date ref; do hash=$(digest "$ref") || { echo STOP; break; }; echo "$name $hash"; done <<< "$before"
```

4. Verify neither release changed during the check. Discard both results on any error, missing digest, STOP or change.

```bash
after=$(revisions) && [ -n "$before" ] && [ "$before" = "$after" ] && echo STABLE || echo STOP
```

Record the UTC observation time and keep the IDs private. Compare the default digest to **both** root and candidate references above. Compare the named database separately to the website reference only as a byte comparison. No automatic mapping exists. A mismatch including formatting needs source review. Do not publish a reference file to resolve a mismatch. Matching bytes do not verify live permissions or grant approval.
