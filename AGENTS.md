# Boustio standing instructions

The owner authorises continuous, non-destructive technical work on launch gates G1–G7 within the existing project boundaries. This standing directive applies across sessions until the owner changes or stops it. Prioritise verified closure over new features.

## Zero-cost owner verification · 21 December 2026

R1 was adopted on 21 December 2026 for internal human sign-off only. Use [R1 decisions](docs/r1-decisions.json) alongside the preserved Phase 51 register. Hold owner-only decisions for any required or uncertain external review. Keep all technical controls. Apply the [owner decision](docs/owner-verification.md) to G1–G7. The owner verifies each gate and records the decision. Use existing no-cost access and offline checks. Do not require a paid reviewer or incur charges. Preserve all security checks and mandatory approvals. Record owner evidence separately from independent controls and final launch approval.

## Working loop

1. Read [the progress record and single manual checklist](docs/launch-progress.md), the [seven decisions](security/phase51-consolidated-gates.json) and [review handover](docs/phase78-8-review-handover.md). Verify branch and revision. Keep existing edits and use the integration branch for gate work.
2. Pick the next eligible item. Inspect, implement, test, commit, run authorised workflows, check jobs and logs directly in GitHub, correct failures and repeat. Routine implementation, regression testing, documentation, evidence collection, reliability improvements, commits and safe workflow runs are pre-approved. Check workflow effects first. Use offline or isolated synthetic checks. Preserve the established release controls.
3. Record dated evidence, exact revision and run links, limitations, completed and remaining work, blockers and next actions. Keep secrets, customer data, raw logs and private backups out of commits. Distinguish owner observations, offline tests, actual staging results and independent decisions. A skipped job or missing telemetry proves nothing about live behaviour.
4. If blocked, record the dependency, consolidate non-urgent actions in the one checklist and move to the next available gate. Do not wait for routine confirmation or ask for screenshots where direct access suffices. Continue unattended while execution and usage allowance permit, until all seven gates are verified, no authorised work can advance, or the owner stops work. Leave a resumable record on interruption.

## Limits

- Preserve both original DEV appointments, all existing customer records, Boustio Signature Design 1.0, environment isolation and every security protection. Keep unauthorised live services disabled.
- Never bypass mandatory approvals, weaken tests or requirements, or award closure without documented verification. Respect independent review and separate production authorisation. An automated pass cannot grant either.
- Involve the owner only for genuine access restrictions or mandatory approvals, unavoidable physical Samsung tests, sensitive permission or production changes, destructive or irreversible actions, financial expenditure, live activation or final production launch. Existing approval for one specific IAM change does not extend to other changes.
- Before any load work, read the [performance hold](docs/phase78-7-performance.md). The 500- and 1,000-client stages are on hold, including local emulators and historical workflows that invoke them. Keep diagnostics at or below 100 synthetic clients on loopback while the hold applies. A successful integrity test cannot lift a latency hold. Never escalate on the basis of an exit code. Cloud load and spend require separate approval.
