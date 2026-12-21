"""One owner-run, timer-triggered ilert transport drill. No Google API calls.
A returned display code bounds the observed round trip only. No permit output.
"""
import datetime
import getpass
import http.client
import json
import os
import re
import resource
import secrets
import signal
import sys
import time
import warnings

HOST = 'api.ilert.com'


def send(key, event_id, code):
    # No automatic redirects, retries, response-body logging or status changes.
    conn = http.client.HTTPSConnection(HOST, timeout=5)
    try:
        body = json.dumps(dict(integrationKey=key, eventType='ALERT', priority='HIGH',
                               alertKey=event_id, summary=f'{code} - S1 TEST 002',
                               details=f'{event_id} | Timer drill only. No live spend signal.'))
        conn.request('POST', '/api/events', body=body.encode('ascii'),
                     headers={'Content-Type': 'application/json'})
        return conn.getresponse().status
    finally:
        conn.close()


def timeout(signum, frame):
    raise TimeoutError()


def drill():
    if not (sys.stdin.isatty() and sys.stderr.isatty()) or os.getenv('SSLKEYLOGFILE'):
        print('STOP: private interactive terminal required.')
        return 1
    resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
    warnings.simplefilter('error', getpass.GetPassWarning)
    print('One private HIGH push to your own test source. No retries.')
    key = getpass.getpass('ilert source integration key (hidden): ').strip()
    if not re.fullmatch('[a-zA-Z0-9_-]{20,128}', key):
        print('STOP: invalid key format, nothing sent.')
        return 1
    event_id = 's1-' + secrets.token_hex(8)
    code = str(1000 + secrets.randbelow(9000))
    print('Test ID', event_id)
    print('In 5 seconds watch the banner. Type its four digits here and press Enter.')
    print('Leave blank if unavailable. Accept in the app separately.', flush=True)
    signal.signal(signal.SIGALRM, timeout)
    target = time.monotonic_ns() + 5_000_000_000
    time.sleep(5)
    start = time.monotonic_ns()
    if not target <= start < target + 1_000_000_000:
        print('Timer missed. Nothing sent.')
        return 1
    utc = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='milliseconds')
    print('Triggered UTC', utc, flush=True)
    try:
        signal.alarm(9)
        status = send(key, event_id, code)
    finally:
        signal.alarm(0)
        del key
    if status != 202:
        print('HTTP', status, 'unconfirmed. Check timeline. Do not resend.')
        return 1
    print('HTTP 202 queued. Delivery unverified.')
    answer = getpass.getpass('Banner digits only (hidden, Enter to skip): ')
    elapsed = time.monotonic_ns() - start
    if not secrets.compare_digest(answer, code) or elapsed < 0:
        print('No timed return verified. Inspect timeline. No resend.')
        return 1
    ms = (elapsed + 999999) // 1000000
    print('Code returned in', ms, 'ms.', 'Under 10s.' if ms < 10000 else 'Timing inconclusive.')
    print('Verify owner acceptance separately. No operational clearance.')
    return 0


if __name__ == '__main__':
    try:
        result = drill()
    except (Exception, KeyboardInterrupt):
        print('Interrupted or uncertain. Check ilert before any other action. Do not resend.')
        result = 1
    sys.exit(result)
