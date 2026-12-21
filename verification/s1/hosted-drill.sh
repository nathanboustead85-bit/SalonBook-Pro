#!/usr/bin/env bash
# Public synthetic drill. Never used to authorise work or contact Google.
set -euo pipefail
cd "$(dirname "$0")"
case "$1" in
  subject) peer=observer ;;
  observer) peer=subject ;;
  *) exit 2 ;;
esac
base="repos/$GITHUB_REPOSITORY/actions"
deadline=$((SECONDS+110))
id=
while (( SECONDS < deadline )); do
  runs=$(gh api "$base/workflows/s1-drill-$peer.yml/runs?head_sha=$GITHUB_SHA&event=push&branch=boustio-release-integration")
  count=$(jq '.total_count' <<<"$runs")
  if [[ $count == 0 ]]; then sleep 3; continue; fi
  [[ $count == 1 ]]
  row=$(jq -e '.workflow_runs[0] | select(.run_attempt==1 and .head_repository.id==1438383994)' <<<"$runs")
  match=$(jq -r '.id' <<<"$row")
  [[ $match =~ ^[1-9][0-9]*$ && $match != "$GITHUB_RUN_ID" && ${id:-$match} == "$match" ]]
  id=$match
  state=$(jq -r '.status' <<<"$row")
  echo "Peer $id $state"
  if [[ $1 == subject ]]; then
    [[ $state != completed ]]
    if [[ $state == in_progress ]]; then
      # The marker in the other job must show its polling step is running.
      if gh api "$base/runs/$id/jobs" | jq -e 'any(.jobs[].steps[]?; .name=="Observe synthetic subject" and .status=="in_progress")' >/dev/null; then
        sleep 10
        exit 0
      fi
    fi
  elif [[ $state == completed ]]; then
    [[ $(jq -r '.conclusion' <<<"$row") == success ]]
    gh api "$base/runs/$id/jobs" | jq -e 'any(.jobs[].steps[]?; .name=="Confirm simulated submitter loss" and .conclusion=="success")' >/dev/null
    echo 'Subject finished. Independent observer still running. All cancellation targets are mocks.'
    unset GH_TOKEN
    python3 -B -m unittest -v test_supervisor test_controls.Controls.test_phone_lost_with_healthy_telemetry test_expenditure.Exposure.test_registered_build_feed_before_worker
    exit 0
  fi
  sleep 3
done
echo 'Peer evidence unavailable' >&2
exit 1
