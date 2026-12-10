# Booking writer federation review — disabled candidate

No federation provider or IAM binding is created by this document. No deployment or booking activation is authorised.

## Required independent identity
- Project: boustio-staging (1035453677284).
- Service account: boustio-staging-booking-writer@boustio-staging.iam.gserviceaccount.com.
- Dedicated provider and pool identifiers must be confirmed by the owner before use. Never reuse the calendar reader provider.
- Proposed dedicated workflow: .github/workflows/staging-booking-writer-verification.yml (not yet enabled).
- Protected environment: boustio-staging.
- Manual workflow dispatch only, branch refs/heads/boustio-release-integration.

## Proposed provider attribute condition (review only)
```
assertion.repository_id == '1438383994' &&
assertion.repository_owner_id == '346351662' &&
assertion.repository == 'nathanboustead85-bit/SalonBook-Pro' &&
assertion.event_name == 'workflow_dispatch' &&
assertion.ref == 'refs/heads/boustio-release-integration' &&
assertion.workflow_ref == 'nathanboustead85-bit/SalonBook-Pro/.github/workflows/staging-booking-writer-verification.yml@refs/heads/boustio-release-integration'
```
Also require the exact environment-bound subject after confirming the actual claim format. The condition above is incomplete until that requirement is verified. Do not apply it as-is.

## Approval and evidence sequence
1. Independently review effective and inherited writer permissions, including default database denial and synthetic database transaction requirements. Unknown results block progression.
2. Confirm separate provider and service account binding with owner approval. No broad project grants or reader changes.
3. Review a dedicated manual verification workflow before enabling authentication. Use short-lived tokens, no credential files, no token logging.
4. Verify token identity and non-mutating IAM evidence. Never test default database write denial by attempting a write.
5. Exercise transactions in isolated emulators before any separately authorised synthetic cloud transaction.
6. Keep activation and deployment disabled and all seven launch gates OPEN. Preserve DEV appointments and customer records.

This is a review checklist, not evidence that any live permission or federation configuration exists.
