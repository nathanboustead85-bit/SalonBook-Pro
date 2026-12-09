# AI-assisted security audit — stage 1

Date: 2026-12-09. Scope: staging booking backend only. Reviewer assisted development; this is not independent certification. No activation or deployment approval.

## Source inspection

- service-identity.cjs: exact project, role email, audience, issuer, verified email and token time checks; cryptographic verification delegated to Google SDK.
- booking-verifier-transport.cjs: fixed HTTPS destination, no redirects, five-second fetch timeout, bounded input tokens, exact response keys. Improvement: bound response body size before parsing; currently response.json() has no explicit size limit. Private trusted endpoint reduces exposure. Low priority before activation.
- booking-http-entry.cjs: disabled by default, method/path/origin and body size checks. Improvement: require Buffer raw body and parse it directly, as verifier entry does, to make input validation consistent. Origin is not authentication. Low priority hardening.
- synthetic-booking.cjs: fixed synthetic owner and named database, validated date/IDs, allowlisted slots, transactional idempotency receipts and five-minute conflict locks. Existing appointment protection relies on consistent lock creation by all writers; verify fixture invariants before activation.
- booking-verifier-entry.cjs and staging-auth-adapter.cjs: service token gate, revocation-aware Firebase token verification, fixed owner, verified email, provider and project checks.
- google-sdk-dependencies.cjs: lazy SDK initialization, project and emulator guards, fixed audience. Actual cloud identity and token acquisition remain unverified.
- writer-permission-plan.json: restricted proposed permissions, database scope warning, disabled activation and deployment.

## Outstanding release blockers

Effective database-level IAM, inherited permissions, actual runtime identity, verifier invocation permission, default/DEV/production denial, published client rules, independent review and separate owner approval. Prior workflow 48282025646 passed both jobs, but emulator results do not establish cloud IAM. No high-severity code defect established in this limited inspection; this is not a finding that the system is vulnerability-free.

Next: harden request and response boundaries with regression tests; extend audit to website, Android, employee authorization, data protection and operational recovery. Keep all seven launch gates open.
