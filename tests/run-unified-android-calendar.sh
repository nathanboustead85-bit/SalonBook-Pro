#!/usr/bin/env bash
set -euo pipefail
node tests/start-unified-emulator-server.cjs > "${RUNNER_TEMP:-/tmp}/unified-calendar.log" 2>&1 &
pid=$!
cleanup(){
  local code=$?
  trap - EXIT
  for child in "${watcher:-}" "${browser:-}" "${collector:-}" "$pid"; do
    if [[ -n "$child" ]]; then
      pkill -TERM -P "$child" 2>/dev/null || true
      kill "$child" 2>/dev/null || true
    fi
  done
  cat "${RUNNER_TEMP:-/tmp}/unified-calendar.log"
  exit "$code"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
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
    if timeout 5s adb logcat -d -s BoustioSync:I | grep -q ANDROID_READY_FOR_BROWSER; then
      touch "$BOUSTIO_ANDROID_READY"
      exit 0
    fi
    sleep 1
  done
  exit 1
) &
watcher=$!
node tests/signature-browser-booking.cjs &
browser=$!
(
  for i in $(seq 1 1200); do
    if timeout 5s adb logcat -d -s BoustioSync:I | grep -q BROWSER_BOOKING_VISIBLE; then
      timeout 15s adb shell -T run-as uk.co.boustio.staging base64 cache/signature-calendar.png > "$BOUSTIO_EVIDENCE_DIR/android-calendar.b64"
      timeout 15s adb shell -T run-as uk.co.boustio.staging rm cache/signature-calendar.png
      exit 0
    fi
    sleep 0.2
  done
  exit 1
) &
collector=$!
gradle --no-daemon :staging-android:connectedDebugAndroidTest -PfirebaseEmulatorInstrumentation -Pandroid.testInstrumentationRunnerArguments.class=uk.co.boustio.staging.UnifiedCalendarRefreshTest -Pandroid.testInstrumentationRunnerArguments.browserSync=true -Pandroid.testInstrumentationRunnerArguments.captureEvidence=true
wait "$browser"
test "$(grep -c '^ANDROID_CALENDAR_CONFLICT_INJECTED ' "${RUNNER_TEMP:-/tmp}/unified-calendar.log")" = 4
for attempt in 1 2 3 4; do
  grep -qx "ANDROID_CALENDAR_CONFLICT_INJECTED $attempt" "${RUNNER_TEMP:-/tmp}/unified-calendar.log"
done
python3 - "${RUNNER_TEMP:-/tmp}/unified-calendar.log" <<'PY'
import sys
first = {}
for line in open(sys.argv[1]):
    if line.startswith("ANDROID_CALENDAR_RESTART "):
        _, attempt, elapsed = line.split()
        first.setdefault(int(attempt), int(elapsed))
for attempt, minimum in enumerate((1000, 2000, 4000), 1):
    assert attempt in first, f"Missing restart {attempt}"
    assert minimum <= first[attempt] <= minimum + 10000, (attempt, first[attempt])
assert 4 in first, "No fresh refresh after retry exhaustion"
print("Verified calendar restart intervals (ms):", first)
PY
echo "Four forced Android calendar conflicts exercised"
wait "$watcher"
timeout 5s adb logcat -d -s BoustioSync:I | grep CALENDAR_RECOVERY_DISPLAY_VERIFIED
timeout 5s adb logcat -d -s BoustioSync:I | grep ANDROID_OFFLINE_FOR_BOOKING
timeout 5s adb logcat -d -s BoustioSync:I | grep OFFLINE_BOOKING_RECOVERED
for cycle in 1 2 3; do
  timeout 5s adb logcat -d -s BoustioSync:I | grep -E "NETWORK_RECOVERY_VERIFIED $cycle$"
done
timeout 5s adb logcat -d -s BoustioSync:I | grep BROWSER_BOOKING_VISIBLE
wait "$collector"
base64 --decode "$BOUSTIO_EVIDENCE_DIR/android-calendar.b64" > "$BOUSTIO_EVIDENCE_DIR/android-calendar.png"
rm "$BOUSTIO_EVIDENCE_DIR/android-calendar.b64"
test -s "$BOUSTIO_EVIDENCE_DIR/android-calendar.png"
test -s "$BOUSTIO_EVIDENCE_DIR/website-confirmation.png"
python3 - <<'PY'
import os, pathlib, struct, zlib
root = pathlib.Path(os.environ["BOUSTIO_EVIDENCE_DIR"])
for name in ("android-calendar.png", "website-confirmation.png"):
    data = (root / name).read_bytes()
    assert data[:8] == b"\x89PNG\r\n\x1a\n", name + ": invalid PNG signature"
    pos = 8
    chunks = []
    pixels = bytearray()
    while pos + 12 <= len(data):
        size = struct.unpack_from(">I", data, pos)[0]
        end = pos + 12 + size
        assert end <= len(data), name + ": truncated chunk"
        kind = data[pos+4:pos+8]
        body = data[pos+8:pos+8+size]
        assert zlib.crc32(kind + body) == struct.unpack_from(">I", data, pos+8+size)[0], name + ": CRC mismatch"
        chunks.append(kind)
        if kind == b"IHDR":
            width, height = struct.unpack_from(">II", body)
            assert width > 0 and height > 0
        if kind == b"IDAT":
            pixels.extend(body)
        pos = end
        if kind == b"IEND":
            break
    assert chunks[0] == b"IHDR" and chunks[-1] == b"IEND" and pos == len(data)
    assert zlib.decompress(pixels), name + ": empty image data"
    print(f"Validated PNG: {name} ({width}x{height}, {len(data)} bytes)")
PY
echo "Browser-to-open-Android calendar verification passed"

# The first instrumentation session has exited; force-stop from the host.
adb shell am force-stop uk.co.boustio.staging
if adb shell pidof uk.co.boustio.staging | grep -q '[0-9]'; then
  echo "Android process still running after force-stop" >&2
  exit 1
fi
node tests/force-stop-owner-changes.cjs
gradle --no-daemon :staging-android:connectedDebugAndroidTest -PfirebaseEmulatorInstrumentation -Pandroid.testInstrumentationRunnerArguments.class=uk.co.boustio.staging.UnifiedCalendarRefreshTest -Pandroid.testInstrumentationRunnerArguments.forceStopRecovery=true
timeout 5s adb logcat -d -s BoustioSync:I | grep FORCE_STOP_CALENDAR_RECOVERED
echo "Force-stop calendar recovery verification passed"

# Use the installed APKs directly so Gradle cannot reinstall or clear app data between sessions.
# Gradle may uninstall test APKs after connected tests; explicitly install both before seeding.
gradle --no-daemon :staging-android:installDebug :staging-android:installDebugAndroidTest -PfirebaseEmulatorInstrumentation
adb shell pm list instrumentation
runner=$(adb shell pm list instrumentation | tr -d '\r' | awk '/target=uk.co.boustio.staging[)]/ {sub(/^instrumentation:/,"",$1); print $1}')
test -n "$runner" || { echo "Staging instrumentation runner not installed" >&2; exit 1; }
for mode in persistSessionSeed persistSessionRestore; do
  adb shell am force-stop uk.co.boustio.staging
  if adb shell pidof uk.co.boustio.staging | grep -q '[0-9]'; then exit 1; fi
  adb shell am instrument -w -r -e class uk.co.boustio.staging.UnifiedCalendarRefreshTest -e "$mode" true "$runner" | tee "${RUNNER_TEMP:-/tmp}/$mode.log"
  grep -F 'OK (1 test)' "${RUNNER_TEMP:-/tmp}/$mode.log"
done
timeout 5s adb logcat -d -s BoustioSync:I | grep PERSISTENT_SESSION_SEEDED
timeout 5s adb logcat -d -s BoustioSync:I | grep PERSISTENT_SESSION_RESTORED

# Withdraw the synthetic account only after all other session regressions finish.
adb shell am force-stop uk.co.boustio.staging
adb shell am instrument -w -r -e class uk.co.boustio.staging.UnifiedCalendarRefreshTest -e forceStopRecovery true -e withdrawAccess true "$runner" | tee "${RUNNER_TEMP:-/tmp}/withdraw-access.log"
grep -F 'OK (1 test)' "${RUNNER_TEMP:-/tmp}/withdraw-access.log"
grep -qx SYNTHETIC_ACCESS_WITHDRAWN "${RUNNER_TEMP:-/tmp}/unified-calendar.log"
timeout 5s adb logcat -d -s BoustioSync:I | grep WITHDRAWN_ACCESS_CALENDAR_CLEARED
