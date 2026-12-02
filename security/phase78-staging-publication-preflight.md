# Controlled staging rules preparation — not publication approval

Target: boustio-staging, default Firestore database only. Never salonbook-pro-ad5ff or production.
Candidate: security/candidates/phase57-9-firestore.rules
Pinned tested commit: 9689e50ff89920a0fc0b2d9636d2295dbd890a48
Git blob: e0ad96e4059e127de572ca9716719871afb77a7c
Evidence: GitHub Actions run 46954175154, eight passing emulator tests.
Existing staging source fingerprint: cd1a4346fad67ab7af11456432a89a3732bda2bf (nine lines; exact semantics not independently established).

## Before any publication
- Confirm project ID and default database in Firebase console; stop on mismatch.
- Independently review candidate permissions, including public catalogue and legacy owner writes.
- Capture exact existing rules securely and verify fingerprint; stop if changed.
- Prepare emergency deny-all rollback below; understand this blocks all client access, not Admin SDK access.
- Obtain explicit owner approval for a separate staging-only publication action. No permission expansion for the read-only tester.
- Use synthetic accounts only; no DEV records, production data, live bookings, payments or messaging.

## After separately authorised publication
- Run staging identity workflow; require exact candidate fingerprint and all 62 IAM checks plus synthetic IAM denial.
- Verify actual staging client rules using synthetic authenticated and anonymous identities, including cross-tenant denial and allowed owner reads. IAM denial alone is not client rules evidence.
- If unexpected access, immediately stop testing and have authorised operator restore deny-all in staging only; verify rollback and investigate.
- Keep all seven launch gates open pending independent evidence. No deployment is authorised by this document.

Emergency deny-all rules:
```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /{document=**} {
      allow read, write: if false;
    }
  }
}
```
