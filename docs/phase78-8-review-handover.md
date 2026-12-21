# Phase 78.8 — independent review handover

**21 December 2026 · [Owner verification applies across G1–G7](owner-verification.md).** Use this scope for the zero-cost owner review. Keep any separately required independent decisions distinct. No paid engagement is required.

## Seven launch gates

**NO-GO · Target 24 January 2027.** The [Phase 51 register](../security/phase51-consolidated-gates.json) keeps G1–G7 OPEN. Use the [original criteria](security/phase-51-consolidated-verification.md) for decisions. The fourteen [audit checks](../security/phase77-final-audit.cjs) below provide supporting evidence across gates. They do not replace the seven decisions.

### 21 December · controls evidence reuse

[499c0fc offline checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50916440215/job/157173957269) cover controls-only denial of worker authority, replay and expired forward signals with separate rescue. Preserve the existing [owner checklist](launch-progress.md#one-checklist-for-the-next-available-session). No application, client rules, provider or signing change. G2/G3 can reuse the same signed candidate and synthetic identity manifest for account-switch and owner-isolation evidence. Keep positive reads separate from the deny-all baseline. G4 still needs real device/provider evidence. G5 and G7 can share original trigger, last submitted request, commit outcome, independent readback and drain evidence for previously submitted writes. The inert drill permits zero such writes and cannot certify transaction recovery. Keep the load hold. G6 reuses the disabled-route evidence without payment or messaging activation. G7 can reuse redacted alarm, STOP and reconciliation receipts once available. Keep genuine billing delivery separate. No new device or cloud exercise was performed.

### GitHub checks already reviewed on 20 December 2026

Use the [single owner checklist](launch-progress.md#one-checklist-for-the-next-available-session). The Samsung sections below include instructions for reading logs from a phone. Those steps are reproducible references for reviewers. The owner can skip repeating the following GitHub checks for these revisions. Keep physical device observations and independent decisions separate.

- **G1, G3, G4** · The [approved staging read](launch-progress.md#first-protected-staging-read) recorded the direct binding, zero returned functions, the synthetic rules checksum and both services unenforced. At [263564d](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/263564dff7a17ff51227172d13596422daed7313) the [offline job](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50684246941/job/156396554252) passed 18 reviewer tests and 349 integration tests. The reader tests used simulated responses. A successful reader run alone cannot establish a zero function count or an expected checksum. Compare the printed values each time.
- **G3** · At [3bb6c75](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/3bb6c75cbaa9abbb15dd51f8d377c1551eef405d) the [client rules job](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50683439235/job/156394014821) passed the matching-ID reads, mixed-owner rollback in both orders, separate retries and concurrent profile edits. The historical default rules still need a current release comparison.
- **G4–G6** · At [5e62bee](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/5e62beeb564c9f507a17cf8b52eefd4b33a0d735) the [six Android reports](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50668367903/job/156346538704) showed neither debug nor Play Integrity providers. The [isolated APK](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50668367919/job/156350046116) lacked both network permissions. The [Android emulator](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50668367919/job/156346539086) passed concurrent booking reads. The [native checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50668367919/job/156346539173) confirmed cancellation during response loss and receipt recovery after a move. The [SDK emulator](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50668367883/job/156346539047) passed overlap and adjacent booking. The [messaging emulator](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50668367857/job/156346538628) passed concurrent retry, quota recovery and recipient reassignment checks.
- **G2, G6, G7** · The same [263564d](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/263564dff7a17ff51227172d13596422daed7313) offline job passed delayed history after account switching, empty message rejection, transaction identifier validation, quota recovery, media limits, the first missed confirmation deadline and rejection of reused stop reports. The last two checks use synthetic reports. No additional load was generated.

### Evidence baseline

Application revision [4d23fd6](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/4d23fd60b51db3242e8d3cb31d804f0aff26eab2) on `boustio-release-integration`. Reconfirm the exact proposed release revision and rerun affected checks before sign-off. All local checks used synthetic fixtures.

- [Booking verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50386787819/job/155453898266) covers expiry during reads, automatic transaction retry and recovery after commit. [Writer preparation](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50386787822) checks the offline permission contract. The [SDK emulator job](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50386787819/job/155453898762) passed. No deployed writer or live bookings were exercised.
- Initial local results covered 50 booking and calendar tests, 101 [offline readiness checks](../.github/workflows/boustio-integration-readiness.yml) and 27 checks of authentication, owner scope, staging observations and messaging. See [reproduction steps](#offline-reproduction) below. Keep local test output separate from independently witnessed results.
- Original DEV appointments and all customer records are outside test scope. Keep deployment, payments, messaging, live booking and App Check enforcement disabled. No spending, IAM edits, production access or external messages.

### G1 · IAM and environment isolation · OPEN

- [ ] Owner supplies dated, redacted project and identity inventory, inherited memberships, service accounts, key metadata and federation configuration. Retain the [closed monitoring record](firebase-case-10480510.md). Zero visible SignBlob events leave delivery and signing dependencies unverified.
- [ ] Independent cloud reviewer verifies effective project and resource grants, service account policies, each federation restriction separately and production denial without customer data access. Reconcile the [scope gaps](phase78-2-security-review-findings.md) and document residual risk. Keep Token Creator unchanged.

#### G1 evidence on Samsung

1. Open the [closed monitoring record](firebase-case-10480510.md). The saved status showed `CLOSED IAM_DATA_READ ABSENT` after the 17 December 2026 restore. The final query found zero SignBlob events. Record the closure as observed and signing dependencies as unverified. Leave monitoring closed.
2. Compare the [historical staging evidence](phase78-2-staging-runtime-evidence.md) with the [review findings](phase78-2-security-review-findings.md). The [combined identity check](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/46442199647) and [single fixture result](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/46483917845) have limited scope. A combined rejection cannot show which condition caused it. A single document result cannot establish production isolation.
3. In a private note record the date, revision and source for each observation. Mark unavailable results separately. Leave effective inherited access, individual identity restrictions and production isolation outstanding until the required verification is documented. Do not upload identity lists, policy exports or key material. No changes or new cloud tests are needed for this review.

### G2 · Authentication and sessions · OPEN

- [ ] Independent reviewer checks verified owner, unverified email rejection, account switching, sign-out, expiry, revocation and rate limits. Include the booking expiry cases above.
- [ ] On separately approved isolated staging, demonstrate an expired unused recovery link leaves the synthetic account unchanged and a revoked session loses access and clears private history. Attach redacted expected and actual outcomes to the [account checks](customer-account-launch-gates.md).

### G3 · Firestore isolation · OPEN

- [ ] Owner records published rules revision, database identity and deployment date for each relevant database. Keep client rules evidence separate from server IAM.
- [ ] Independent reviewer verifies own-record controls and cross-owner read and write denials using only approved staging fixtures. Compare before and after counts, privileged paths and tenant boundaries. The [single canary denial](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/46483917845) covers one read. Any additional cloud test requires separate authorisation. No default-database writes.

#### G3 batch check on Samsung

1. Open the [client rules workflow](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/workflows/boustio-firestore-owner-boundaries.yml?query=branch%3Aboustio-release-integration) at the revision under review. Select **client-rules** and expand **Verify client rules on the local demo database**.
2. Find “a mixed owner batch rolls back both profile edits” and “each owner can retry their own profile edit alone”. Check both passed and compare the [root rules checksum](BOUSTIO-FIRESTORE-OWNER-CHECKS.md).
3. Find “both owners read distinct appointments and messages” and “concurrent permitted edits”. The two owners should see their own records with matching document IDs. Only the two profile edits should change the final snapshot.
4. Record the job link privately. These are simulated client checks. Leave published rules, real records and IAM untouched.

### G4 · App Check · OPEN

- [ ] Owner inventories web and Android registrations, providers and test-key restrictions without copying keys. Capture current enforcement state.
- [ ] Independent reviewer checks test and release separation and documents production attestation, unsupported-device handling, failure monitoring and rollback. Record enforcement OFF in this review. Any activation requires a separate decision.

#### G4 owner observations from staging

The owner supplied read-only console views for Boustio Staging. The capture time in UTC is unknown. Keep the original screenshots private. These observations describe the displayed configuration only.

| Console view | Observation | Evidence limit |
| --- | --- | --- |
| Cloud Firestore | **Unenforced**. Verified requests showed **0 / 0 total** for “Last 7 days”, labelled Dec 12 – Dec 20. | There is no sample from which to calculate a verification rate. This does not establish successful attestation, rejection behaviour or Firestore rules coverage. |
| Authentication (Preview) | **Unenforced**. Metrics pending requests. | No authentication traffic count was visible. |
| Staging Web | **Registered** with the label **Fraud Defense**. | Runtime initialization and test-key restrictions remain unverified. |
| Staging Android | **Register** with no provider shown. | No App Check registration shown for the staging app. Device attestation remains unverified. |

No repeat screenshot is needed for this observation. For a future release decision, retain the capture time and project privately and check the proposed build against the device support plan. Leave enforcement unchanged. Do not generate traffic to populate this panel. G4 remains OPEN.

#### G4 owner check on Samsung

1. Open [Android App Check inventory](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/workflows/boustio-app-check-inventory.yml?query=branch%3Aboustio-release-integration) for the revision under review. Open **inventory** and expand **Inventory resolved Firebase providers**. Check for five `:app` results. Match `isolatedDebug` to the offline TEST build, `networkEmulatorDebug` to emulator booking checks and `stagingPreviewDebug` to the staging preview. Keep `stagingAuthDebug` and `standardRelease` separate. Each name ends in `RuntimeClasspath`. Check the sixth `:staging-android stagingSdkPreparation` result separately. The latter checks the SDK preparation build for `uk.co.boustio.staging`. A result for `:app` alone cannot establish which providers are included in this package. Missing or failed reports mean unknown. If the inventory reports an ambiguous graph, discard that result. Check that the workflow produced one uninterrupted dependency tree per configuration. A second tree after a blank line can conceal a provider from a partial reading. A release debug provider blocks the review. If Play Integrity is absent, identify the intended provider before proposing enforcement.
2. In the official Firebase console, select **boustio-staging** and open **App Check**. View the Apps tab. If Android shows **Register** with a dash for the provider, record that no provider is shown. Do not tap **Register**. For Web, record the provider label exactly as displayed. Record whether the staging web and Android apps are registered and which providers are shown. Mark unknowns explicitly. Leave registration, keys and debug tokens untouched. Never share keys, tokens or account details.
3. View the APIs tab. Record the UTC time and the state shown for each relevant service, including Firestore and Authentication where listed. Authentication and Cloud Firestore have separate statuses. If Cloud Firestore is missing from the visible area, scroll through the Firebase APIs section. Record an unseen row as unknown. A prompt to start using a service is not an enforcement result. If there are metrics, note the period and whether verified requests appear. The [November observation](security/phase-51-staging-observations-2026-11-22.md) covered Firestore only. No traffic cannot establish attestation.
4. Keep the notes private. A dependency report cannot prove provider initialization or device behaviour. Keep enforcement unchanged. Unsupported devices, failure monitoring, rollback, test-key restrictions, release attestation and the required separate review remain outstanding.

#### G4 device support and recovery plan

**Owner distribution choice — Google Play only. Provider, signing and rollout decisions pending. Keep enforcement unchanged.** The [six dependency reports](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50516657974/job/155872572289) at [168f347](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/168f3478be0d5d6dfe6ae5789f55ab3f8402c275) show no Firebase debug provider or Play Integrity provider in any of the five app configurations or the staging SDK preparation build. The network emulator and staging preview are included. The [four earlier dependency reports](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50485200364/job/155775609827) at [6fe26c3](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/6fe26c333318d261b9392ad52c14a9fcaab85091) show neither the Firebase debug provider nor Play Integrity in any inspected configuration. The fourth report covers the staging SDK preparation package. These reports establish dependency presence only. They cannot establish console registration, runtime initialization, token acceptance or the behaviour of an installed build.

1. **Decide the supported paths.** Before any future rollout, confirm the intended Android provider, Play-only distribution, signing identity, supported devices and web provider separately for each environment. Record how customers on an unsupported device can reach a supported channel. Verify test credentials are restricted to disposable testing. Do not include credential values in the record.
2. **Rehearse failures offline.** Open **Shared staging readiness verification** for the revision under review. Check **disabled-android** and its debug unit test step. The [calendar tests](../staging-android/src/test/java/uk/co/boustio/staging/CalendarTransportTest.java) simulate 401, 403, 429 and 503 replies with an otherwise valid appointment. The old visit must clear, no automatic fallback request may occur, and a late success must not override a newer denial. A subsequent explicit successful refresh may restore the calendar. HTTP status alone cannot identify an attestation failure. For a separate response integrity check see [interrupted calendar responses](#g5-interrupted-calendar-responses-on-samsung).
3. **Collect evidence only in an approved exercise.** Record the app version, distribution channel, device class, API, UTC interval and aggregate verified, invalid and missing request counts where available. Track authentication failures and service outages separately. Compare successful access, denial and recovery for supported devices, unsupported devices and a temporary provider outage. Keep tokens, customer details and device identifiers out of evidence. Empty metrics leave coverage unknown.
4. **Plan the stop and rollback.** Before any change, record the previous build, per-API settings, test baseline, responsible owner and agreed failure thresholds. Pause the exercise if a supported client is locked out, private content reappears, monitoring fails or a threshold is exceeded. Preserve redacted results. Any restoration of a build or setting needs its own approval. Recheck the recorded baseline, service health, denial behaviour and data consistency before resuming. No automatic provider substitution, debug fallback or enforcement change is authorised.

### G5 · Booking consistency and recovery · OPEN

#### Check UK spring appointments on Samsung

1. Open the readiness job for the reviewed revision. In **offline**, search for both tests beginning with **London spring gap**. Record each result and the job link privately.
2. Check the [synthetic times](../tests/phase78-booking-clock.test.cjs). A 01:15 appointment and a 00:45 appointment lasting 30 minutes must be rejected on 28 March 2027. A 30-minute appointment at 00:30 ends exactly at the jump and a 02:00 start is valid.
3. In the same job find “synthetic booking rejects the London spring gap” and “synthetic booking preserves adjacent London slots”. The separate disabled writer must reject even a listed slot in the gap. In **Disabled staging backend package** check “real emulator transaction concurrency and replay”. The 00:45 rejection should leave zero visits, receipts and locks before ordinary bookings begin.
4. Keep device display, repeated autumn hours and staging concurrency separate. Do not create appointments for this log review.

#### Check recovery at both appointment boundaries

1. In the readiness job for this revision find **recovery rejects a visit holding either adjacent lock**. Keep the job link and result in the owner record.
2. For a synthetic visit from 10:00 to 10:30 the 09:55 and 10:30 locks may belong to another visit. If this visit owns either lock, recovery must withhold confirmation and leave the records unchanged. Check both current and older receipts.
3. Record the full inventory audit separately. A retry checks only the booked interval and its immediate neighbours on the same date. It cannot rule out unrelated or distant orphaned locks.

#### Remaining booking evidence

- [ ] Review the three expiry results above and [Android recovery](#check-one-android-revision-on-samsung). Record a separate physical handset result on an approved disposable build. Preserve both DEV appointments and the original installation.
- [ ] Independently witness isolated staging races for the same slot, overlapping times, duplicate IDs, changed payloads, lost replies, cancellation and retry. Require one winner per contested slot, consistent locks and receipts, no duplicate visits and agreement between website and Android after reconnect. Record all unexpected outcomes and repeat after fixes.

#### G5 overlap check on Samsung

1. Open [Disabled staging backend package](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/workflows/staging-backend-package.yml?query=branch%3Aboustio-release-integration) for the exact revision. Select **sdk-emulator**.
2. Expand **Verify competing bookings and rescheduling on fresh local emulators**. Find “overlapping starts on separate handlers”. Verify the test passed and record the job link privately. If the step or result is missing, mark it unavailable.
3. This [synthetic test](../tests/phase73-5-rescheduling.test.cjs) uses two separate customers, two handlers and one shared 15-minute slot. It checks that only the winner holds both required locks, replay leaves counts unchanged, and the other customer can book at the winner's end time. It cannot establish physical handset behaviour, reconnect recovery or staging isolation.

#### G5 lost response check on Samsung

1. In the same **sdk-emulator** job expand **Verify customer booking transaction to Android calendar**.
2. Find “Browser recovered a lost booking response”. The test interrupts the reply after a synthetic booking commits, reloads the page and signs in again. It verifies the retry carries the same selection and request ID, clears the pending state and leaves exactly one customer booking alongside the original fixture.
3. Check that “customer booking transaction to Android calendar over isolated HTTP” also passed. The browser line alone cannot confirm subsequent Android refreshes, rescheduling or cancellation. Keep physical handset and staging observations separate.

#### G5 recovery checks when verification or the request key is lost

1. In **sdk-emulator**, open **Verify competing bookings and rescheduling on fresh local emulators**. Find “queued verification interruption leaves no partial booking”. This covers an interrupted recheck, a verified retry and an unchanged replay in disposable storage. In the same job find “a failed timeout recheck”. The synthetic clock and test doubles simulate a second request timing out while the first remains active. Check that the third request also verifies identity again. Only the first request may enter a transaction in this case.
2. Open **Boustio integration readiness** for the revision under review. In **offline**, search for “fresh submission after a lost confirmation”. The isolated staging submission test creates a new instance without the original key. The same time and an overlapping time must both return conflicts. The saved visit, receipt and locks must stay unchanged.
3. Record each result and revision separately. The emulator browser test above retains the original request key. A fresh staging instance prevents duplicates but cannot retrieve the original confirmation with a new key. Leave physical restart and receipt recovery pending. No installation or live booking is needed for this log review.

#### G5 duplicate submission check on Samsung

1. Open the **Disabled staging backend package** run for the revision under review. In **sdk-emulator**, expand **Verify competing bookings and rescheduling on fresh local emulators**.
2. Find “two clients reconcile duplicate submissions, changed slots and reused appointment IDs”. Identical requests should receive the same acknowledgement. A different time under the same request key or a different key for the same appointment should produce one acceptance and one rejection.
3. Check the [fixture](../tests/phase73-5-rescheduling.test.cjs) for the stored result. Each pair adds one visit, one request record and two 15-minute locks. Repeating the requests through the opposite clients leaves the inventory unchanged. This uses two Firestore clients on one host. Physical handset and staging evidence remain outstanding.

#### G5 original receipt after a move

1. Open **Disabled staging backend package**, then **sdk-emulator**. Expand **Verify competing bookings and rescheduling on fresh local emulators**. Find “a retry reconciles the original receipt even after the visit moves”.
2. Check that the original create acknowledgement still identifies revision 1 after the visit moves to revision 2. The acknowledgement confirms the historical operation. Use the refreshed calendar for the current time and status.
3. The test changes one synthetic receipt field at a time and checks that each inconsistent replay is refused without updating the visit or receipt. After the fixture restores the original receipt, both original and move acknowledgements must replay correctly. Record the result and revision privately. Do not edit Firebase documents to reproduce this test.

#### G5 interrupted calendar responses on Samsung

1. Open **Shared staging readiness verification** at the reviewed commit. Check **disabled-android** and the debug unit test step. If only a task result is available, record the task result separately from individual test evidence.
2. In [CalendarPayloadTest](../staging-android/src/test/java/uk/co/boustio/staging/CalendarPayloadTest.java) check `rawControlsCannotHideTrailingCalendarData`. The fixture rejects a literal zero byte separating two JSON objects and accepts ordinary JSON whitespace. Also check [CalendarPageAccumulatorTest](../staging-android/src/test/java/uk/co/boustio/staging/CalendarPageAccumulatorTest.java) `interruptedLastPageNeverCompletesAnEarlierCalendar`. A damaged final page must invalidate the sequence, and beginning a fresh sequence must recover both synthetic appointments.
3. In [CalendarTransportTest](../staging-android/src/test/java/uk/co/boustio/staging/CalendarTransportTest.java) check `interruptedJsonCannotDisplayTheFirstCalendar`. The stale visit clears, the malformed response stays off screen and a clean explicit refresh can render again. This is an offline renderer test. Physical device behaviour remains unverified.

#### G5 calendar completeness on Samsung

1. Open **Boustio integration readiness**, then **offline**. Find “reported calendar size” and “an incomplete appointment snapshot”. A simulated response with one reported appointment and zero documents must return unavailable. A complete, empty response still returns an empty calendar.
2. At the same revision, open **Disabled staging backend package** and **sdk-emulator**. Find “real SDK read-only synthetic calendar and foreign owner rejection”. The [fixture](../staging-backend/sdk-emulator.test.cjs) reads 500 distinct synthetic visits, then checks that a 501st causes the read to fail with all 501 still present.
3. Record the two job links separately. This checks the existing calendar limit and error handling. It does not measure concurrent users, verify a physical device or require changes to any database.

#### G5 calendar labels on Samsung

1. For the revision under review open **Boustio integration readiness**, then **offline**. Find “confirmation requires service and staff labels” and “lost confirmation waits for a readable catalogue”. A missing or unreadable name stops confirmation. An ordinary name change is allowed. Find “ambiguous service or staff IDs” for duplicate entries in either order. A second ID with the same display name remains valid.
2. In **Disabled staging backend package** open **sdk-emulator**. Find “real emulator transaction concurrency and replay”. The synthetic test blanks a staff name after booking, checks that recovery is unavailable, then restores the name and recovers the original acknowledgement. The two visits, two receipts and twelve locks must match the saved inventory. The same test checks that conflicting staff entries stop the calendar read and retry until the ID is unique again.
3. Check “customer booking transaction to Android calendar” separately. Record the job link and revision privately. No real catalogue edit is needed. This does not establish physical device behaviour or guarantee that every other calendar record is valid.

#### G5 duration check on Samsung

1. In **Boustio integration readiness**, open **offline**. Search for “shortened appointment” and “trailing locks”. Both checks must pass. Confirm the adjacent visit test also passed.
2. In **Disabled staging backend package**, open **verify** and find “shortened lock set”. In **sdk-emulator**, find “real emulator transaction concurrency and replay”. Use the same revision for both jobs.
3. In **sdk-emulator**, find “owner changes reject a shortened appointment”. Check that both cancellation and rescheduling rejected the inconsistent interval, leaving all visits, locks and request records unchanged. After repair of the synthetic fixture, the move must release both old slots and cancellation must release both new slots. No owner data changes are needed.
4. Check “a recovered visit must have a revision” in **offline** and “complete inventory requires a calendar-compatible revision” in **verify**. Missing or malformed revisions must stop confirmation without changing the stored visit. Revision zero remains readable.
5. Record the results privately. New synthetic receipts preserve the reserved duration. An earlier receipt without that field can only be checked against the remaining records. If the end and every trailing lock were lost together, the original duration cannot be inferred reliably from the current catalogue. Do not change existing bookings to fill this gap.

### G6 · Payments and messaging · OPEN

- [ ] Confirm disabled states, tenant boundaries, replay behaviour, quotas, attachment and voice limits, media validation, retention and abuse handling. [Static chat checks](../security/phase59-3-messaging-security.json) disclose missing smoke prerequisites. Obtain executable evidence or record the remaining gap.
- [ ] Independent reviewer checks [payment policy](BOUSTIO-PAYMENT-ARCHITECTURE.md), provider choice, billing separation and disabled transaction routes. Before offering payments, separately authorise provider test-mode verification of signed deliveries, failure recovery, refunds and reconciliation. No live charges, subscriptions or sends.

#### G6 owner check on Samsung

1. Open the [client rules job](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50470469265/job/155730156583). Expand “Verify client rules on the local demo database”. Check that the owner read, foreign access and direct write cases passed. The [fixture list](https://github.com/nathanboustead85-bit/SalonBook-Pro/blob/27bb9d3e16aef383cabe666c403aff6433efd55c/tests/firestore-owner-boundaries.test.cjs) includes both conversations and nested messages.
2. Open the [integration readiness runs](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/workflows/boustio-integration-readiness.yml?query=branch%3Aboustio-release-integration). Select the commit under review, then **offline** and the verification step. Find “disabled messaging declines empty input”, “transaction identifiers”, “quota recovers” and “image and voice limits”. Record each result and the commit privately. Mark any missing result unavailable.
3. Open [isolated messaging transactions](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/workflows/boustio-chat-transactions.yml?query=branch%3Aboustio-release-integration). Select the revision under review, then **transactions**. Expand **Verify concurrent message transactions in the local demo database**. Record the outcomes for duplicate sends, membership changes, the final quota slot, interruption before commit and a damaged message timestamp. For the last case, confirm the retry was rejected until the synthetic record was restored, then returned its original time without a second quota debit.
4. In that step find “changing the recipient blocks owner replay across clients without a second debit”. Check that a retry from a second client is rejected after customer reassignment. Restoring the original synthetic customer allows the original acknowledgement. The message count and quota debit both remain one.
5. In the same step find “local Auth checks identity before a message write or replay”. Check the result at the same revision. The synthetic account is disabled only inside the Auth emulator. Do not change any Firebase account or settings.
6. Find “invalid quota timestamps” in the offline job and “a damaged sender quota” in the transactions job. The first checks the shared validator. The second checks that the original message and quota remain unchanged when a second client encounters damaged timestamps. After fixture correction, a new send and its retry must leave exactly two messages and two quota entries. Do not send messages or edit any data for this review.
7. Find “incomplete emoji” in the offline job and “a split emoji” in the transactions job. Check that damaged text never reaches storage, then confirm the corrected message and its replay from another client leave one message and one quota entry.
8. In **transactions**, find “a lost acknowledgement on the last quota slot”. Check the [two interruption cases](../security/phase59-6-message-backend.md#local-transaction-checks) separately. Before commit there must be no message or debit. After commit a retry must return the original receipt even when new messages are rate limited.
9. Keep the evidence separate. The first job exercises Firestore client rules. The second uses an in-memory store. The third uses two Admin SDK clients for transaction checks and a separate local Auth test for identity checks in a [local emulator](../security/phase59-6-message-backend.md#local-transaction-checks). None verifies deployed rules, actual media scanning, retention, moderation or delivery. The legacy Functions smoke test still lacks its prerequisites. Keep G6 open.

#### G6 refund check on Samsung

1. Open [Boustio payment contracts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/workflows/boustio-payment-contracts.yml?query=branch%3Aboustio-release-integration) at the revision under review. Select **payment-fixtures** and expand **Verify billing and direct charge fixtures offline**.
2. Find “Expanded charge adjustments cannot silently become a fully refundable Shop payment”. Check the [offline fixture](../tests/payment-architecture.test.cjs) uses a £24.99 charge with a £5 pending refund. The simulator must reject that inconsistent payment snapshot without changing the report or consuming the event ID. A corrected fixture can use that ID once and then replay as a duplicate.
3. In the same job find “Connect reconciles customer references”. When both customer fields are supplied, conflicting references must leave the report unchanged. Matching IDs and guest checkouts must each settle once, even after replay. The separate subscription total must stay at zero.
4. Record the commit and job result privately. No funds move. Provider test-mode verification, settlement and approval remain separate.

### G7 · Operations and release authority · OPEN

- [ ] Independent reviewer verifies credential scan and remediation, key retirement, audit delivery, branch protections, release authority and disabled legacy deployment routes. Record restricted evidence references only.
- [ ] Verify [budget configuration](launch-staging-budget-approval.md), delivered alerts, [telemetry and stop](phase78-4-cloud-stop-verification.md), worker exits and zero in-flight work. The recorded £10 planning ceiling gives no permission to spend. Stop controls and approval precede cloud testing.
- [ ] Witness [restore](phase78-5-recovery.md), [runtime independence](phase78-6-runtime-independence.md) and rollback with matched revisions, integrity counts and health checks. Agree limits before [100, 500 and 1,000 concurrent users](phase78-7-performance.md). Retain p50/p95/p99, errors, cost, duration and recovery. Historical 500-user emulator p95 of 3,755 ms remains unresolved against the proposed 1,000 ms target.
- [ ] Owner defines [pilot](phase78-9-pilot-readiness.md) scope, consenting participants, support, privacy, acceptance, fallback and stop criteria. Use the [pilot checklist instructions](phase78-9-pilot-readiness.md#review-the-pilot-safeguards-on-samsung) to check the three separate decisions. Record separate pilot and release decisions after qualified review.

#### G7 stop deadline check on Samsung

1. Open **Boustio integration readiness** for the revision under review. In **offline**, find “timed ramp stops at the first late or missing confirmation”.
2. Check the [synthetic example](../tests/phase78-7-performance.test.cjs). The 500-user observation is one microsecond late. Only the 100-user stage should remain in the result. Also find “one stop report cannot verify two different load stages”. A copy of the 100-user report at 1,000 users must leave only 100 and 500 in the result.
3. Record the job link as a test of the [deadline evaluator](phase78-7-performance.md#check-the-stop-deadline-at-each-stage). Actual load, confirmed shutdown, the agreed limit and spending approval require separate evidence. Do not start a cloud test.

### Private review record

For each item keep the gate ID, candidate SHA, workflow URL or restricted evidence reference, environment and database, UTC time, expected and observed result, reviewer identity and independence, severity, corrective commit, retest, residual risk and signed decision. Record missing or expired evidence as unavailable. Keep owner observations, independent findings and explicit approvals separate. Record no secrets, personal data or appointment details. A passing check cannot change the register.

Correction for the original local baseline. Eight website form tests were missing from the 50-test count because a local dependency was absent. The hosted job ran all 58. The owner workflow adds one combined recovery case and validates named results before producing its summary. Its current groups contain 59 booking and calendar, 103 readiness and 27 additional tests.

### Offline reproduction

From the repository root at the owner checklist revision, use Bash and Node 22 or later. No credentials or services are required.

```sh
node --test staging-backend/{synthetic-booking,staging-submission-recovery,calendar-entry,runtime-calendar,internal-calendar,staging-config-check}.test.cjs
node --test tests/phase51_consolidated_security.test.cjs tests/phase77-9-launch-readiness.test.cjs tests/phase77-10-final-signoff.test.cjs tests/phase78*.test.cjs
node --test hosting-backend-emulator/staging-{auth-adapter,firestore-adapter,calendar-service}.test.cjs tests/phase51_staging_observations.test.cjs tests/phase59-{3-messaging-security,6-message-backend}.test.cjs
```

### Fourteen supporting audit checks

| Supporting audit check | Evidence / remaining action |
|---|---|
| independentSecurityReview | External reviewer must inspect exact release revision, findings and remediation. |
| realStagingIAMReview | Owner IAM screenshots and policy analyzer; independently inspect effective and inherited grants. |
| negativeFederationTests | Run 46442199647 combined rejection; independently verify individual restrictions. |
| documentLevelAccessDenial | Run 46483917845 existing synthetic canary denial; independently verify fixture and scope. |
| productionAccessDenial | Sampled permission and metadata denial only; effective production policy review outstanding. |
| billingBudgetApproval | Planning ceiling recorded. Configuration, delivery and approval for any spend remain outstanding. |
| budgetAlertDelivery | No actual delivery evidence. |
| realMonitoringAndStop | Phase 78.4 plan; actual independent telemetry and stop proof outstanding. |
| cloudWorkerCancellation | Local rehearsal only; platform cancellation proof outstanding. |
| syntheticBackupRestore | Run 46502847670 local serialization only; isolated cloud restore outstanding. |
| deploymentRollback | Actual rollback rehearsal outstanding. |
| githubIndependentRuntime | Run 46503184064 static checks; actual serving independence outstanding; other branch deployment audit needed. |
| realStagingLoadGate | Run 46503461309 evidence checks only; previous emulator p95 3755ms unresolved. |
| pilotOwnerApproval | No release approval; pilot criteria and explicit consent outstanding. |

Reviewer must verify evidence provenance, exact revisions, actual cloud policies and scope; record identity, date, findings, severity, remediation and residual risks. Do not grant production access or use real customer records for testing. No billing activation or deployment. All fourteen audit checks remain open. Node20 checkout warning requires workflow maintenance before release.

## Samsung owner review

Start with the [seven numbered owner checks](BOUSTIO-OWNER-REVIEW.md) for one revision. The historical links below are supplementary.

Use your phone browser and existing GitHub access. These steps only read saved evidence. No installation, paid review, new cloud test or change to settings is needed. Leave the [seven launch gates](../security/phase51-consolidated-gates.json) OPEN. The [fourteen audit checks](../security/phase77-final-audit.cjs) above are tracked separately. The steps below are numbered for convenience and do not assign names to G1–G7.

For each job, expand the test step and use **Find on page**. Record the commit, date and what you saw in a private note. Mark expired or inaccessible evidence **unavailable**. The jobs cover different commits. A release candidate still needs evidence for its exact revision.

1. **Firebase.** Compare the [monitoring record](firebase-case-10480510.md) against the saved screenshot showing `CLOSED IAM_DATA_READ ABSENT`. Leave logging closed. Zero visible events leave signing dependencies unknown.
2. **Bookings.** Open [Android recovery](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50293518303/job/155129359483) at [d1841d6](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/d1841d6b3b2a4da3ad9029efbdc69b4413916fff). Find “Lost Android create receipt”. Check that the customer’s move and the replacement booking both survived reconnection.
3. **Smart Import.** Open [Import recovery](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50295810970/job/155137129235) at [25e77a9](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/25e77a9d7a6a3c62d14a99d9268339cd046f3c6f). Find “Verified isolated website import”. Review the original approval and undo checks in the linked commit. Record physical Samsung testing separately.
4. **Shop.** Open [Order recovery](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50298461699/job/155146121740) at [868c864](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/868c864c041bb7ad88eec459abbdfdf511729f7b). Find “Buyer recovered competing Shop decisions”. Check that reading the result preserved the order and stock records.
5. **Payments.** Open [Payment contracts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50289664798/job/155116339935) at [ca0251a](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/ca0251a18a21e6094a326797788c3b7a9f6a442e). Find “Interrupted partial refund”. The simulated £5 refund leaves £19.99 before fees on a £24.99 sale. Provider sandbox delivery is still unverified.
6. **Returns.** Open [Stock reconciliation](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50306339411/job/155172961514) at [e4bcc7d](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/e4bcc7da6a9c5263a47ce9e44e483a4c1ec9baf4). Find “Shop stock and financial reports agree”. Check the partial return and invalid dates. No real stock movements were made.
7. **Capacity.** Read the scope and limits in the [Shop measurements](BOUSTIO-SHOP-CAPACITY-2026-12-15.md). Record the simultaneous request count separately from the number of users in a test. Production capacity for 1,000 concurrent users remains unverified.

### Check one Android revision on Samsung

#### G5 Samsung build evidence

Open [e38610f](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/e38610fcba5117678946332d1b64a6d865d8c1e0) in the phone browser. All four checks below use that revision. No installation, download or account change is needed. Keep the existing DEV app and its data intact.

1. Open the [signed offline build](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50501136462/job/155827672443). Expand “Verify isolated package and signature”. Check the green result and “Verified isolated package without INTERNET or ACCESS_NETWORK_STATE”. This is **Boustio TEST** (`com.salonbook.pro.isolated`). It cannot demonstrate online booking or reconnect.
2. Open the [Android read check](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50501136462/job/155824526642). Find “Concurrent backend booking and Android read verification passed”. **Boustio Emulator ONLY** (`com.salonbook.pro.networkemulator`) talks to the isolated test backend. Leave it off your phone.
3. Open the [recovery log](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50501136462/job/155824526541). Find “Website cancellation during Android response loss and single replacement verified” and “Lost Android create receipt reconciled after website move and slot reuse”. These are synthetic transaction results.
4. Open the [lifecycle log](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50501136365/job/155824526707). Find “Platform lifecycle checks passed: background, resume, close and reopen.” This used the separate `uk.co.boustio.staging` application on an emulator.
5. Record the revision, job link and Observed, Failed or Unavailable privately for each check. A missing log is Unavailable. Physical Samsung restart, sign-in and reconnect still need separate evidence. Leave G5 open.

#### Earlier Android evidence

Open [ba046a3](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/ba046a3982d0ed64ac87bab07f384e833d7cc9ac) in your phone browser. All links below use this revision. No APK download, installation or payment is needed.

1. Open the [booking recovery log](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50360712407/job/155361741380). Find “Website cancellation during Android response loss and single replacement verified” and “Lost Android create receipt reconciled after website move and slot reuse”. These are two different synthetic recovery scenarios.
2. Open the [Android emulator log](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50360712407/job/155361741491). Find “Concurrent backend booking and Android read verification passed”. This emulator uses a separate network-enabled package.
3. Open the [signed Samsung build](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50360712407/job/155369239078). Expand “Verify isolated package and signature”. Confirm the step succeeded and find “Verified isolated package without INTERNET or ACCESS_NETWORK_STATE”.
4. Open the [disposable test build](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50360712366/job/155361738827). Expand “Verify APK package and permissions” and find the same permission result. Keep the signature result from step 3 specific to the signed build.
5. Use the private note below for each job. Record **unavailable** if a log or result is missing. Leave physical handset testing outstanding until tested separately. Keep the original app and its data intact. Owner observations do not grant independent approval.

### What remains outside this review

- **Security.** Independent review of the release, effective IAM, federation restrictions and database and production access denials still requires evidence. Keep owner observations separate.
- **Operational controls.** Budget approval, delivered alerts, monitoring, emergency stop and worker cancellation need evidence before any paid staging work.
- **Recovery and scale.** Isolated restore, rollback, runtime independence and representative staging load need separate verification. The application recovery tests above cover individual operations.
- **Pilot.** The owner must separately approve the pilot scope and acceptance criteria. Recording observations here grants no launch authority.

Private note template

```text
Review date and time (UTC)
Commit and job link
Observed result or unavailable
Discrepancy and next check
Physical handset tested separately (yes or no)
```

Keep account details, credentials and customer information out of screenshots and notes shared for review.
