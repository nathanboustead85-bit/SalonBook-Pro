# Phase 78.9 — pilot business readiness
Proposed commercial offer: £24.99 monthly, 30-day free trial, transparent package pricing. No subscription activation or real pilot authorized.
Before pilot: independent security approval, approved billing and monitoring, restore/rollback proof, runtime and load verification, explicit owner consent. Agree pilot scope, support hours, escalation contacts, exit criteria and privacy/retention terms before inviting businesses.
Synthetic acceptance checklist: business registration and onboarding; services and staff schedules including holidays; least-privilege employee access; Android and iPhone browser access; booking link and QR; create/reschedule/cancel with conflict protection; customer communication consent and delivery; reporting and tipping; export and deletion requests; offline recovery; accessibility; clear pricing and cancellation terms. Verify each on actual supported runtime before marking passed.
Proposed initial pilot: one consenting business, expand only after review; not an approved business count or launch date. Stop on data loss, duplicate booking, isolation failure, unauthorized messaging or payment, or unavailable support. Provide safe manual fallback and communicate incidents. No real customer records in rehearsal. Pilot owner approval remains open.

## Review the pilot safeguards on Samsung

1. Open **Boustio integration readiness** for the reviewed revision. In **offline** find “pilot checklist cannot infer scope”. The older checklist could report completion with all twelve earlier fields supplied. The [offline checker](../security/phase78-pilot.cjs) must now report the following three items separately when absent.
2. Record each decision privately as pending until its own evidence exists. A passed automated test establishes only how the checklist works.

| Item | Evidence needed before recording completion |
| --- | --- |
| `pilotScope` | The owner has agreed which businesses, supported devices, features and dates are in scope and what stays disabled. Consent from each participant remains a separate check. |
| `stopCriteria` | Named responsibility for stopping the exercise, agreed stop conditions, escalation and restart authority. Include data loss, duplicate appointments, isolation failure, unauthorised sends or charges and unavailable support. |
| `manualFallback` | A rehearsed way to record changes during an interruption, prevent double entry, reconcile outstanding visits and confirm safe handback. Use fictional appointments only for preparation. |

3. Find “completed checklist never authorizes pilot”. Even a complete set of recorded flags must leave both authorisations false. No invitation, data entry in a real calendar, purchase or launch is needed for this review.
