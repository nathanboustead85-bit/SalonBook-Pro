# Phase 59.6 — Disabled-by-default secure messaging backend core

Implemented `chat/backend.cjs` with a dependency-injected transactional store interface. The core accepts only authenticated, verified identities, rejects forged message metadata, validates conversation membership against **store-loaded** conversation data, enforces message validation and per-minute quota, and supports request-ID idempotency. Synthetic tests cover replay, quotas, membership denial and closed conversations.

**Important limits:** The `enabled:true` switch is for isolated tests only. There is no deployed messaging adapter or live endpoint. The example in-memory store is only a test double; it does not prove concurrency safety or quota resistance across processes. An adapter must enforce transaction atomicity, verify server-side auth claims, and scope idempotency to the persisted conversation and sender. No media message can pass this backend yet: photo/voice metadata validation alone cannot authenticate actual file bytes or duration. Notification delivery is not implemented.

No Firestore rules changed or deployed, no customer chat UI was activated, and no Android data or appointments were touched. G1–G7 remain OPEN. Delivery and storage of media remain unavailable.

## Replay matching

The stored text record includes the business and conversation derived from verified membership. A successful result must match those fields, the verified sender and role, the request ID, type and normalized message text. The first write supplies the timestamp. An exact retry returns that original timestamp. The stored time must be a nonnegative safe integer in milliseconds, matching the backend clock contract. Missing or malformed timestamps cause a conflict. The handler never substitutes the retry time. This check cannot establish that a plausible timestamp is authentic. A conflicting result yields `REQUEST_CONFLICT` without a message body. The in-memory test deliberately returns a mismatched record to exercise this check. A transactional store must still scope its lookup by conversation and sender and check current membership before returning a replay.

## Local transaction checks

The [test adapter](../chat/isolated-message-store.cjs) requires the loopback Firestore emulator, project `demo-boustio-chat` and synthetic identifiers. The [transaction tests](../tests/message-transactions.emulator.cjs) and [local identity test](../tests/message-identity.emulator.cjs) share this adapter. It checks current membership before reading any previous message. A new message and the sender quota are committed in one transaction. The test uses one sliding window per synthetic sender across conversations and businesses. This fixture does not set a commercial messaging policy.

An interruption before commit leaves no message and no quota debit. The separate lost acknowledgement check discards the response after the tenth message commits. At 59,999 milliseconds the second client cannot send a new message or change the original text, but can recover the saved receipt. At 60,000 milliseconds a new message succeeds. Replaying the earlier request leaves only the new debit in the sliding window and preserves the original document update time.

Two Admin SDK clients use a fresh local database. The transaction suite supplies fictional verified identities directly. These results cover transaction behaviour only. They cannot establish client rule enforcement, authentication, moderation, retention, notification delivery or cloud behaviour. The legacy Functions smoke prerequisites remain missing. No live route or service is enabled.

## Local identity and replay

The identity test uses the existing integration verifier with the Admin SDK pointed at the local Auth emulator. It passes the verified identity into the isolated message backend. Missing authentication and an unverified email stop before any message transaction. A verified nonmember cannot create a message or consume quota. A verified member can retry the same request and recover the original acknowledgement. After the fixture disables that synthetic account, reusing the previous session fails before transaction entry. One stored message and one quota debit remain unchanged.

This test exercises the components together without a deployed endpoint. The legacy Functions smoke test still lacks its dependencies. Do not treat this as evidence of live delivery, deployed authentication, media checks or approval.

## Business replies after a conversation changes customers

The synthetic store records the customer ID from the verified conversation on business replies. A customer reply already identifies both parties through the sender ID and the business ID. The caller cannot specify a recipient in the message body.

For an owner retry, the stored customer ID must match the customer on the current thread. A missing or different ID returns `REQUEST_CONFLICT` without returning the old text, replacing the stored message or consuming another quota slot. The backend never fills in an unknown recipient from the current thread. No existing records are migrated.
