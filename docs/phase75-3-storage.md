# Subscription storage foundation

Server-only Firestore transaction adapter with one subscription document per business. Owner field schema must be verified against actual business records before integration. Current tests use a serial transaction double, not a real Firestore emulator for this adapter. Trusted authentication, server clock, client-deny rules, actual emulator contention tests and production integration remain mandatory. No deployment, live payments or customer record changes.
