# Phase 78 — staging appointment security evidence

Environment: boustio-staging, default Firestore database. No deployment or DEV document access.

## Verified runtime evidence

- Run 47068405019: 50 selected IAM checks, six client read probes, three synthetic authentication accounts created and removed.
- Run 47071077855: 50 IAM checks, seven read probes and eight write-denial probes against absent synthetic appointment; document remained absent.
- Run 47075877218, job 144146868789, workflow commit 228d83770ea115b13391db67c6a997a75be1157c: 50 IAM checks, seven baseline read probes, eight baseline write denials, populated fixture owner read, three populated read denials, eight populated write denials, unchanged snapshot. 77 counted permission/access checks plus snapshot and authentication lifecycle assertions. All passed.
- Fixture businesses/phase78-fixture-47071077855-a8c41e9b/appointments/phase78-synthetic contained only synthetic=true. Operator screenshots on 2026-12-03 confirmed appointment collection empty after deletion and businesses collection empty after parent deletion. Three authentication account deletions confirmed by runtime logs. Existing security canary retained.

Evidence links: https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/47075877218

## Limits and launch decision

These checks establish selected staging IAM and Firestore client boundaries, not exhaustive IAM, production readiness, trusted backend authorisation, App Check enforcement or independent approval. No gate is closed. G1–G7 remain OPEN under security/phase51-consolidated-gates.json. No changes to gate flags.

## Next integration prerequisites

Review actual gate definitions and backend staging deployment requirements before connecting a staging website or Android build. Use a separate staging-only package and explicit project binding, no DEV fallback, synthetic identities and records only, fail closed on unavailable authentication, and keep live booking/payment/messaging disabled. Test browser-to-Android read parity, cross-business isolation, access withdrawal, offline recovery and unchanged records. Any cloud publication requires separate explicit approval. Retire temporary Auth IAM access and obsolete secrets when no longer required; do not broaden tester permissions.
