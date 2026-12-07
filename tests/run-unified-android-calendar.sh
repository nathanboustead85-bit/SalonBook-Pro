#!/usr/bin/env bash
set -euo pipefail
node tests/start-unified-emulator-server.cjs > "${RUNNER_TEMP:-/tmp}/unified-calendar.log" 2>&1 &
pid=$!
trap 'kill "$pid" 2>/dev/null || true; cat "${RUNNER_TEMP:-/tmp}/unified-calendar.log"' EXIT
ready=0
for i in $(seq 1 60); do
  kill -0 "$pid"
  if curl --silent --max-time 2 http://127.0.0.1:8766/ >/dev/null; then ready=1; break; fi
  sleep 1
done
test "$ready" = 1
gradle --no-daemon :staging-android:connectedDebugAndroidTest -PfirebaseEmulatorInstrumentation -Pandroid.testInstrumentationRunnerArguments.class=uk.co.boustio.staging.UnifiedCalendarRefreshTest

node tests/signature-browser-booking.cjs
