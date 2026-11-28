# Server-side entitlement guard

Verified identity, owner lookup and persisted subscription evaluation precede a trusted operation in one Firestore transaction. Operation callbacks must be server-defined, retry-safe and limited to transaction operations; no external side effects. Tests use synthetic ownership and appointment fixtures. No existing production routes are wired to this guard yet. Read-only/export/cancellation continuity and production ownership mapping remain open. No deployment or live billing.
