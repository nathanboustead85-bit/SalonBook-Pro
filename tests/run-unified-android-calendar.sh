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
adb logcat -c
export BOUSTIO_EVIDENCE_DIR="${RUNNER_TEMP:-/tmp}/boustio-signature-evidence"
mkdir -p "$BOUSTIO_EVIDENCE_DIR"
export BOUSTIO_WAIT_FOR_ANDROID=1
export BOUSTIO_ANDROID_READY="$(mktemp -d)/ready"
(
  for i in $(seq 1 180); do
    if adb logcat -d -s BoustioSync:I | grep -q ANDROID_READY_FOR_BROWSER; then
      touch "$BOUSTIO_ANDROID_READY"
      break
    fi
    sleep 1
  done
) &
watcher=$!
node tests/signature-browser-booking.cjs &
browser=$!
gradle --no-daemon :staging-android:connectedDebugAndroidTest -PfirebaseEmulatorInstrumentation -Pandroid.testInstrumentationRunnerArguments.class=uk.co.boustio.staging.UnifiedCalendarRefreshTest -Pandroid.testInstrumentationRunnerArguments.browserSync=true -Pandroid.testInstrumentationRunnerArguments.captureEvidence=true
wait "$browser"
wait "$watcher"
adb logcat -d -s BoustioSync:I | grep BROWSER_BOOKING_VISIBLE
adb exec-out run-as uk.co.boustio.staging cat cache/signature-calendar.png > "$BOUSTIO_EVIDENCE_DIR/android-calendar.png"
test -s "$BOUSTIO_EVIDENCE_DIR/android-calendar.png"
test -s "$BOUSTIO_EVIDENCE_DIR/website-confirmation.png"
echo "Browser-to-open-Android calendar verification passed"
