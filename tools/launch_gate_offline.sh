#!/usr/bin/env bash
# Selected local checks only. No emulator startup, load generators or cloud CLIs.
set -euo pipefail
cd "$(dirname "$0")/.."
export PYTHONDONTWRITEBYTECODE=1
suite() {
  local name=$1
  shift
  printf '\n%s\n' "$name"
  node --test --test-reporter=tap --test-isolation=none "$@" |
    awk '/^not ok / || /^# (tests|pass|fail|cancelled|skipped|todo) / {print}
         /^# pass / {passed=$3}
         /^# (fail|cancelled|skipped|todo) / && $3!=0 {bad=1}
         END {if (!passed || bad) exit 1}'
}
python3 -m unittest discover -s tools -p 'test_*.py'
python3 -m unittest discover -s tests -p staging_iam_review_test.py
suite G1 staging-backend/{access-candidate,access-candidate-integration,appointment-integrity,calendar-entry,gateway-response,gateway-transport,google-sdk-dependencies,internal-calendar,owner-approval-evidence,owner-evidence-composition,owner-review-history,owner-review-reader,physical-test-preflight,runtime-calendar,staging-config-check,staging-submission-recovery,synthetic-booking,workflow-evidence,workflow-evidence-reader}.test.cjs tests/phase76-2-staging-isolation.test.cjs tests/phase78-review-trust.test.cjs tools/g1-calendar-lookup.test.cjs
suite G2 tests/phase78-{account-action,preview-session}.test.cjs
suite G3 tests/phase78-firestore-evidence.test.cjs
suite G4 tests/phase78-app-check.test.cjs
suite G5 tests/phase78-{booking-clock,batched-locks,booking-integrity,slot-queue}.test.cjs
suite G6 tests/payment-architecture.test.cjs tests/phase59-{3-messaging-security,6-message-backend,15-chat-ui,17-chat-media,20-handover}.test.cjs
suite G7 tests/phase78-{1-launch-gates,3-billing,4-stop-deadline,5-recovery,5-recovery-objectives,5-recovery-sqlite,6-deployment,6-rollback-inventory,7-performance,9-pilot,10-final}.test.cjs
