# Manual staging security inspection — 2026-12-04

Owner-provided console screenshots reviewed in conversation; not independent attestation.
- GitHub environment boustio-hosting-release: owner is required reviewer; self-review allowed; administrator bypass disabled; exact branch boustio-release-integration, one branch and zero tags; no environment secrets visible.
- Staging project IAM: dedicated Hosting deployer visibly assigned Firebase Hosting Admin only.
- Hosting deployer Keys tab: no rows displayed.
- Principals with access: GitHub exact workload identity (Workload Identity User), owner (Owner Legacy), Firebase Admin SDK (Service Account Token Creator). Obsolete GitHub subject absent.
- Firebase Admin SDK project roles: Firebase Admin SDK Administrator Service Agent, Firebase App Check Admin, Firebase Authentication Admin, Service Account Token Creator. Project-level token creation is a residual impersonation risk; do not remove without dependency assessment.
- Effective inherited/cross-project permissions and provider negative probes remain unverified.
- Run 47316534196 passed pinned actions and eight claim checks before manual environment changes. New approval gate must be tested with a fresh manual read-only run.
- Owner approval was conditional on independent review. No explicit waiver recorded; deployment remains disabled. Any revised approval must be limited to static staging, with all seven production gates unchanged.
