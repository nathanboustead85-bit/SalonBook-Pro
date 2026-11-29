# Phase 77.6 — controlled staging preparation

Status: planning only; execution blocked.

Target project: boustio-staging (1035453677284). Protected project: salonbook-pro-ad5ff. Never copy production or DEV data. Use a dedicated synthetic namespace with generated fictional customers, staff, services and appointments; no real contact details, outbound messages or payment credentials. Prefer emulator rehearsal before cloud access.

## Access gates
Independently verify provider condition and resource-level effective permissions, including document operations and negative federation cases. Confirm exact staging resource identifiers, IAM inheritance, and no production access before granting any data role. Separate identity-only account from any future data writer; grant only approved staging resource permissions and revoke after tests. Do not grant project-wide Editor or Owner. Keep current identity workflow protected and unchanged.

## Execution gates
Require verified synthetic dataset, isolated endpoints, explicit approval of permissions and paid execution, budget and quota telemetry, cleanup plan, and tested stop controls. Maximum 1000 concurrent simulated users; ramp 100/500/1000 only if preceding stage passes. Proposed p95 threshold 1000 ms remains unresolved from emulator tests; do not treat emulator results as cloud capacity evidence. Stop on duplicate booking, isolation failure, missing telemetry, cost limit or performance breach. Billing alerts are not hard caps. No cloud load execution authorized.

## Integrated verification
Exercise customer booking, Android and business web synchronization, conflicts, cancellation, recovery and cross-tenant denial with fictional records. Verify original DEV appointments remain untouched. Record actual results and limitations; independent review and explicit launch approval remain mandatory. No live bookings, payments, messaging or deployment.
