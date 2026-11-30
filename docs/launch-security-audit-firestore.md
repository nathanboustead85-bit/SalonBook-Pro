# AI-assisted Firestore source review
Scope: root firestore.rules and firebase.json on final assessment branch; not deployed policy or independent approval.
Positive controls: verified UID owner checks, default deny, server-only appointment and chat writes, migration/booking mode guard, private client field validation, no public directory listing.
Findings requiring verification:
- High priority: publicBusinesses get exposes the entire published document. Verify trusted publisher uses an explicit public-field allowlist and no private contact/customer fields leak. No actual leak established.
- High priority: legacy backup latest permits verified owner arbitrary writes and deletion without schema validation; inspect restore validation, size limits and recovery behavior before tightening compatibility-sensitive rules.
- Medium: liveData JSON is opaque to rules and updatedAt accepts any timestamp; verify application/backend parsing, stale-write protection and malformed payload handling.
- Medium: client profile delete/list denied; verify trusted privacy deletion/export route and staff authorization implementation before launch.
- Verify actual deployed rules revision, Admin SDK authorization, storage policy, cross-tenant negative tests and owner/staff role matrix. Root firebase.json only configures Firestore, not storage or functions; do not infer their deployment status.
No rule edits or deployment made; preserve original DEV data. All launch gates remain open. Next: inspect publisher and restore code and add isolated regression tests before any remediation.
