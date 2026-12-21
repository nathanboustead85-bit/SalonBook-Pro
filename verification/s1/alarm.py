"""S1-B1 operator bridge. No automatic start, credentials or release authority."""
import http.client
import json
import os
import re
import secrets
import threading

import operations
import supervisor
from temporary_host import METER, OBSERVER, IDENTITY
from watchdog import milliseconds, require


def _hosted(raw):
    decision = json.loads(raw)
    operations.approved(raw, decision)
    require(decision['billingSequence'] == 'S1-B1' and
            decision['controllerHost'] == 'temporary-job' and
            decision['meterEmail'] == METER and decision['observerEmail'] == OBSERVER and
            decision['controllerEmail'] == IDENTITY)
    return decision


def emergency_stop(raw):
    """Separate attached operator. A write receipt never proves cancellation."""
    d = _hosted(raw)
    email = d['stopPublisherEmail']
    supervisor.controller_identity(email)
    require(email not in (METER, OBSERVER, IDENTITY))
    client = supervisor.attached(email)
    # STOP is global to this one session, including all registered build feeds.
    publisher = operations.Publisher(client, raw, d, 'session-stop', 'STOP')
    publisher.send('STOP')
    return publisher.generation


def _post(key, ref):
    conn = http.client.HTTPSConnection('api.ilert.com', timeout=4)
    try:
        body = json.dumps(dict(integrationKey=key, eventType='ALERT', priority='HIGH',
            alertKey=ref, summary='S1 safety stop requested',
            details=ref+' | Verify cancellation and exposure independently.'))
        conn.request('POST', '/api/events', body=body.encode('ascii'),
                     headers={'Content-Type':'application/json'})
        return conn.getresponse().status == 202
    finally:
        conn.close()


class Meter:
    """One serial, trusted acquisition path per registered target.
    read must be bounded and independently authenticated. Never use worker data.
    """
    def __init__(self, raw, uid, key, *, build_receipt=None):
        d = _hosted(raw)
        require(not os.getenv('SSLKEYLOGFILE') and isinstance(key, str)
                and re.fullmatch('[a-zA-Z0-9_-]{20,128}', key))
        require(os.getenv('S1_SESSION') == d['session'] and os.getenv('S1_ROLE') == 'meter'
                and os.getenv('CLOUD_RUN_JOB') == 's1-meter-'+d['session']
                and os.getenv('CLOUD_RUN_TASK_INDEX') == '0'
                and os.getenv('CLOUD_RUN_TASK_COUNT') == '1'
                and os.getenv('CLOUD_RUN_TASK_ATTEMPT') == '0')
        self.link = operations.Publisher(supervisor.attached(METER), raw, d, uid,
                                         'telemetry', build_receipt=build_receipt)
        self._key = key
        self._lock = threading.Lock()
        self.stopped = False
        self.stop_written = False
        self.queued = None
        self.sender = None
        self.event_ms = self.ref = None

    def _notify(self):
        try:
            self.queued = _post(self._key, self.ref)
        except Exception:
            # Ambiguous acceptance. No retries, response bodies or secret logging.
            self.queued = False
        finally:
            self._key = None

    def poll(self, read):
        with self._lock:
            require(not self.stopped)
            try:
                # Never initiate even a measurement outside this target's window.
                require(self.link.start <= milliseconds() < self.link.end-20000)
                self.link.send(read())
            except BaseException:
                self._trip()
                raise

    def _trip(self):
        self.stopped = True
        link = self.link
        try:
            self.event_ms = milliseconds()
            self.ref = 's1-'+secrets.token_hex(16)
            self.sender = threading.Thread(target=self._notify, daemon=False)
            self.sender.start()
        finally:
            # Even if the alert path fails, invalidate only this publisher's
            # own telemetry. The supervisor independently owns cancellation.
            # Never replace an unknown generation or refresh a stale sample.
            link._write(link.prefix+'telemetry.json',
                        {'session':link.decision['session'], 'executionUid':link.uid,
                         'continue':False})
            self.stop_written = True
