#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
export PYTHONDONTWRITEBYTECODE=1
python3 -m unittest test_controls test_spend test_retire test_operator test_policy_check test_supervisor test_host test_operations test_expenditure test_session_source test_startup test_control_drill
node --test job.test.cjs fixture.test.cjs
python3 infra.py >/dev/null
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
python3 source_zip.py "$tmp/review.zip"
unzip -qq "$tmp/review.zip" -d "$tmp/disabled"
(cd "$tmp/disabled" && npm ci --ignore-scripts --no-audit --no-fund)
node check.cjs "$tmp/disabled"
node check-identity.cjs "$tmp/disabled"
(cd job && npm ci --ignore-scripts --no-audit --no-fund)
node check-identity.cjs job
bash check-job.sh
