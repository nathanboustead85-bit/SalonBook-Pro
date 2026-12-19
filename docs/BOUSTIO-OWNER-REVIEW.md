# Boustio owner review on Samsung

**Launch decision — NO-GO. All seven gates are OPEN.** This is a read-only review you can do yourself. No installation, Cloud Shell, spending or outside contact is needed. Leave the original app, both DEV appointments and all customer records untouched.

## Find your evidence

1. Open [Boustio integration readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/workflows/boustio-integration-readiness.yml?query=branch%3Aboustio-release-integration) in your phone browser. Use your existing GitHub access.
2. Select the run for the exact revision you are reviewing. Some Android changes run separate workflows. If readiness did not run for your revision, mark readiness unavailable and record any Android results separately. Check the branch is `boustio-release-integration`. Copy the commit ID and run link into a private note. A different revision needs its own evidence.
3. Open **Summary** and scroll to **Boustio owner review**. Match the full commit ID to your note. Open **offline** and expand **Verify offline safeguards and independent evidence requirements** for individual test results. Each gate lists exact result numbers. In the expanded step use **Find on page** for a label such as `ok 12 -` including the dash. Under G5, G6 and G7, tap a topic link for the instructions at that revision. Use the numbers from the selected run because they can change between revisions. Older summaries may omit topic links. Check the full job log before recording a result. The phrases below describe what to check.
4. Record **Observed** only when the run succeeded, the revision matches and the expected check passed. Record **Failed** for a contradiction. Use **Unavailable** for missing, skipped, expired or inaccessible evidence. Leave that item outstanding. No reruns or setting changes are needed.

## Seven checks

1. **G1 · Project isolation**  
   Find “wrong project and scope rejected before reads”. Confirm the simulated store received no reads. Keep the [Firebase monitoring record](firebase-case-10480510.md) closed. Use the [G1 evidence steps](phase78-8-review-handover.md#g1-evidence-on-samsung) to separate monitoring closure from unresolved permissions and signing dependencies.
2. **G2 · Session protection**  
   Find “revocation during read clears result” and “session loss during token refresh prevents booking submission”. Both must pass. Check all three booking expiry cases covering a read, an automatic retry and a committed booking awaiting a fresh sign-in. Review [automatic clearance after emulator revocation](customer-account-launch-gates.md#review-automatic-clearance-after-emulator-revocation-on-samsung) separately. Find “lost account action replies” and “customer preview retains valid edits”. Verify the page advises signing in after an uncertain change and clears private content on rejected access. Check [incomplete replies](customer-account-launch-gates.md#review-incomplete-account-replies-on-samsung) before recording account recovery. Actual staged revocation, recovery-link expiry and private history clearance still need evidence.
3. **G3 · Customer separation**  
   Find “foreign business prevents appointment reads”. Confirm access stops before the appointment query. Find “calendar entry rejects default” to check the simulated database selection. Find “each emulator rules file matches” and compare the [local rules checksums](BOUSTIO-FIRESTORE-OWNER-CHECKS.md#check-on-samsung). Use the [two-owner batch check](phase78-8-review-handover.md#g3-batch-check-on-samsung) to verify rollback and a clean retry in the emulator. Published rules, witnessed staging writes and server permissions remain outstanding.
4. **G4 · App Check**  
   Find “No live activation or Android appointment mutation”. Compare [the register](../security/phase51-consolidated-gates.json) with the expected `appCheckEnforcement` value of `false`. Check “provider evidence belongs to one module” for the report parser. The blank line and second configuration tests must reject interrupted or mixed reports. For resolved dependencies, use the [separate Android inventory steps](phase78-8-review-handover.md#g4-owner-check-on-samsung). The [owner’s staging observations](phase78-8-review-handover.md#g4-owner-observations-from-staging) already cover both API rows. Firestore showed zero total requests, so no verification rate can be calculated. Leave settings unchanged. Device attestation and test-key restrictions remain unverified.
5. **G5 · Booking recovery**  
   Find “reauthentication after committed response expiry retains one booking”. The same open page retries the original request after sign-in. The changed slot is blocked and only one appointment remains. Use the [overlap and lost response steps](phase78-8-review-handover.md#g5-overlap-check-on-samsung) to check emulator outcomes separately. Use the [duration checks](phase78-8-review-handover.md#g5-duration-check-on-samsung) to verify a shortened appointment cannot be confirmed. Check “a recovered visit must have a revision” and “stored duration protects partial slots”. Use the [two-client retry check](phase78-8-review-handover.md#g5-duplicate-submission-check-on-samsung) for repeated IDs. Check the [service and staff results](phase78-8-review-handover.md#g5-calendar-labels-on-samsung) for missing labels, duplicate IDs and recovery. Find both shared “London spring gap” results, both synthetic booking clock results and “recovery rejects a visit holding either adjacent lock”. Use the [Samsung build guide](phase78-8-review-handover.md#g5-samsung-build-evidence) to distinguish the offline APK from network and lifecycle tests. For “Same-slot timeouts”, check both completion orders and the separate identity recheck in the emulator job. Browser reload in the emulator, a physical Samsung restart and staged booking races are separate observations.
6. **G6 · Messaging and payments**  
   Find “media cannot be sent without verified upload backend” and “release gates remain open”. Check “quota recovers” and “image and voice limits” as well. Check “a replay needs a valid stored timestamp” and “business message replay requires the original customer”. Review [identity and quota checks](phase78-8-review-handover.md#g6-owner-check-on-samsung) and [refund evidence](phase78-8-review-handover.md#g6-refund-check-on-samsung) in their own jobs. For “Incomplete message text”, check the offline rejection and the separate emulator retry. Keep messaging and payments disabled. Provider test-mode evidence and attachment controls remain outstanding.
7. **G7 · Operational recovery**  
   Find “emergency stop needs every worker exit”. Check “interrupted synthetic recovery”, “matching rollback inventory” and “post-burst booking adds” too. Find both [writer exit cases](phase78-5-recovery.md#check-writer-exit-before-and-after-commit-on-samsung) and the [recovery objectives](phase78-5-recovery.md#compare-recovery-time-and-recovery-point-on-samsung). Check the [stop deadline result](phase78-8-review-handover.md#g7-stop-deadline-check-on-samsung) for missing, late or reused confirmations. The report cannot choose its own deadline. Check the [historical duration and storage identity cases](phase78-5-recovery.md#check-appointment-duration-and-storage-identity-on-samsung). Check the [two backup images](phase78-5-recovery.md#check-separate-sqlite-backups-on-samsung) against the later booking. Check [backup preview counts](phase78-5-recovery.md#check-backup-preview-counts-on-samsung) for missing local collections and malformed backup lists. Use the four G7 topic links to check the recovery run ID, saved reschedule, worker inventory and paired dispatch. A dispatch test checks request order only. It cannot establish capacity. A rollback must match the planned run and the inventory must exist by the observed start. These exercise local storage and report comparisons. The checklist does not run a cloud workload. Cloud cancellation, alert delivery, restore, rollback, runtime independence and representative capacity remain outstanding.

## Private decision record

Copy this into Samsung Notes. Keep one record per revision. For checks in a separate workflow, save the job link and its own commit ID. If that revision differs, keep it as historical evidence only. Do not include personal records, credentials, account identifiers or raw logs.

```text
Review date and time UTC
Application commit ID
Workflow link
Other job links and commit IDs
Evidence source   Offline / Emulator / Device / Staging
G1   Observed / Failed / Unavailable
G2   Observed / Failed / Unavailable
G3   Observed / Failed / Unavailable
G4   Observed / Failed / Unavailable
G5   Observed / Failed / Unavailable
G6   Observed / Failed / Unavailable
G7   Observed / Failed / Unavailable
Expected and actual results for discrepancies
Outstanding evidence and retest date
Physical device tested separately   Yes / No
Owner accepts the recorded observations   Yes / No
Pilot decision   Pending
Production decision   NO-GO
```

## Before any approval

- [ ] Confirm the exact proposed revision and record unresolved findings, corrective commits and retests.
- [ ] Compare each item with the [Phase 51 requirements](security/phase-51-consolidated-verification.md) and [Phase 78.8 evidence checklist](phase78-8-review-handover.md#seven-launch-gates).
- [ ] Record the evidence still missing. The owner has chosen self-review. Independent review remains outstanding wherever the existing requirements call for it. No reviewer has been engaged through this process.
- [ ] Keep pilot consent, production approval and any spending decision separate. If a requirement remains unmet, retain NO-GO. This checklist grants no authority to close gates or enable services.
