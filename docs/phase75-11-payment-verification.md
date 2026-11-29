# Sandbox payment verification

Internal HMAC simulation, five-minute timestamp window and transactional event-ID receipts. No provider-specific signature verification, external webhook route or paid entitlement. Tests use a serialized transaction double; real Firestore contention and provider event semantics remain outstanding. Duplicate event IDs are not equivalent to duplicate real charges. No deployment.
