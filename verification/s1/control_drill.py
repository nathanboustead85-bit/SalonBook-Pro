"""B+D evidence collection only. No deployment, worker permit or automatic start.

The caller authenticates the independent observation and explicit owner event.
These functions cannot certify those sources, receipt, or provider termination.
"""
import json
import os
import re

import activation
import alarm
import startup
import supervisor
from expenditure import MICRO, number, pence
from temporary_host import METER, OBSERVER, IDENTITY
from watchdog import GCS, P, milliseconds, require

REFS = ('ownerDecision','iamReference','costReference','startupProtectionReference',
        'cleanupReference','observerReference')
FIELDS = set(REFS) | set('scope project region session controlsApproved cleanupApproved '
    'stopSha256 stopEmail recoveryEmail startMs endMs plan'.split())


def decision(raw, stop):
    require(activation.APPROVED_CONTROLS_SHA256 is not None and
            activation.digest(raw) == activation.APPROVED_CONTROLS_SHA256)
    d = json.loads(raw)
    require(set(d) == FIELDS and d['scope'] == 'S1-controls-only' and
            d['project'] == P and d['region'] == 'europe-west2' and
            d['controlsApproved'] is True and d['cleanupApproved'] is True)
    require(all(re.fullmatch('[A-Za-z0-9_-]{4,100}', d[k]) for k in REFS)
            and len({d[k].lower() for k in REFS}) == len(REFS))
    require(activation.digest(stop) == d['stopSha256'] == startup.APPROVED_STOP_SHA256)
    target = json.loads(stop)
    _, expected = startup.target(target)
    require(target.get('drill') is True and target['readbackTemplate'] == expected['template'])
    require(target['session'] == d['session'] and target['emptyBeforeSubmission'] is True)
    for email in (d['stopEmail'], d['recoveryEmail']):
        supervisor.controller_identity(email)
    require(len({METER, OBSERVER, IDENTITY, d['stopEmail'], d['recoveryEmail']}) == 5)
    return d


def write_once(client, d, name, body):
    bucket = P+'-s1-'+d['session']
    response = client.request('POST', GCS+'upload/storage/v1/b/'+bucket+'/o',
        params={'ifGenerationMatch':'0','uploadType':'media','name':name},
        json=dict(body, session=d['session']), timeout=2, allow_redirects=False)
    require(response.status_code in (200,201))
    item = response.json()
    require(item['bucket'] == bucket and item['name'] == name and
            re.fullmatch('[1-9][0-9]*', item['generation']))
    return item['generation']


def emergency_stop(raw, stop):
    """Independent of forward expiry, pricing, alarm and owner heartbeat."""
    d = decision(raw, stop)
    return write_once(supervisor.attached(d['stopEmail']), d, 'STOP',
                      dict(executionUid='session-stop'))


def recover(raw, stop, *, trigger):
    """Invoke separately even if STOP publication or alerting failed."""
    d = decision(raw, stop)
    return startup.recover(supervisor.attached(d['recoveryEmail']), stop, trigger=trigger)


def measure(d, sample, owner_ms, now):
    require(0 < number(d['startMs']) <= now < number(d['endMs']) <= d['startMs']+120000)
    require(d['startMs'] <= number(owner_ms) <= now and now-owner_ms < 30000)
    require(sample['session'] == d['session'] and sample['observerReference'] == d['observerReference']
            and sample['inventoryMatched'] is True and
            d['startMs'] <= number(sample['measuredMs']) <= now and now-sample['measuredMs'] < 10000)
    plan = d['plan']
    limits = plan['limits']
    require(all(limits[k] == 0 for k in ('databaseReads','databaseWrites','databaseDeletes','buildMinutes')))
    require(plan['microPence']['otherPence'] == MICRO and limits['runCpuSeconds'] >= 60 and limits['runMemoryGiBSeconds'] >= 30 and
            limits['storageOperations'] > 0 and limits['monitorOperations'] > 0)
    require(limits['imageScans'] > 0 or plan.get('noScanChargeVerified') is True)
    reserved = pence(plan, limits)
    total = number(plan['priorPence']) + reserved
    require(0 < reserved <= 50 and total <= 400 and
            100 <= number(plan['cleanupPence']) <= 500-total)
    return pence(plan, sample['totals'])


def signal(raw, stop, sample, owner_ms, read_key):
    """One stop drill from real usage, with no minimum spend or continuation."""
    d = decision(raw, stop)
    require(not os.getenv('SSLKEYLOGFILE') and all(os.getenv(k) == v for k,v in dict(
        S1_SESSION=d['session'], S1_ROLE='meter', CLOUD_RUN_JOB='s1-meter-'+d['session'],
        CLOUD_RUN_TASK_INDEX='0', CLOUD_RUN_TASK_COUNT='1', CLOUD_RUN_TASK_ATTEMPT='0').items()))
    amount = measure(d, sample, owner_ms, milliseconds())
    client = supervisor.attached(METER)
    ref = 's1-drill-'+d['session']
    generation = write_once(client, d, 'drill-used.json',
        dict(event=ref, measuredMs=sample['measuredMs'], usagePence=amount))
    measure(d, sample, owner_ms, milliseconds())
    key = read_key()
    require(isinstance(key,str) and re.fullmatch('[a-zA-Z0-9_-]{20,128}', key))
    measure(d, sample, owner_ms, milliseconds())
    try:
        queued = alarm._post(key, ref)
    except Exception:
        queued = False
    return dict(event=ref, generation=generation, triggerMs=sample['measuredMs'], queued=queued)
