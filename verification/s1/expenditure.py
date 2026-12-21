"""First S1 only. Recompute exposure from independent cumulative usage.

No cloud actions. Inputs must come from a trusted observer, not the worker.
The pinned decision covers the tariff, verified delivery and recovery evidence.
This module cannot authenticate evidence or issue a deployment permit.
"""
from datetime import datetime, timezone
import re

from spend import assess
from watchdog import P, require

# Integer micro-pence per stated unit, including currency and tax margin.
UNITS = ('buildMinutes','imageScans','registryGiBHours','runCpuSeconds',
         'runMemoryGiBSeconds','requests','networkMiB','logMiB','storageGiBHours',
         'storageOperations','secretOperations','databaseReads','databaseWrites',
         'databaseDeletes','monitorOperations','observerSeconds','otherPence')
MICRO = 1_000_000


def number(n):
    require(type(n) is int and 0 <= n <= 10**15)
    return n


def pence(plan, counts):
    require(set(counts) == set(UNITS))
    total = 0
    for unit in UNITS:
        rate = number(plan['microPence'][unit])
        require(rate > 0 and number(counts[unit]) <= number(plan['limits'][unit]))
        total += counts[unit] * rate
    return (total + MICRO - 1) // MICRO


def full_reservation(plan):
    """Same pre-upload commitments for initial controls and the B1 decision."""
    require(set(plan['microPence'])==set(UNITS) and plan['microPence']['otherPence']==MICRO)
    reserve = pence(plan,plan['limits'])
    require(all(plan['limits'][k]>0 for k in ('buildMinutes','registryGiBHours','runCpuSeconds',
            'runMemoryGiBSeconds','storageOperations','requests','monitorOperations','observerSeconds')))
    require(reserve>0 and 0 < number(plan['alarmPence']) <= reserve)
    require(number(plan['cleanupPence']) >= 100)
    require(plan['limits']['imageScans']>0 or plan.get('noScanChargeVerified') is True)
    return reserve


def validate(d, now):
    proof = d['operationalProof']
    require('notificationProof' not in d and d['scope']=='S1-private' and d['project']==P)
    require(proof['kind']=='independent-usage-alarm' and proof['session']==d['session']
            and proof['sourceSha256']==d['sourceSha256'] and proof['g7BillingReceiptPending'] is True)
    require(proof['receiptRef']==d['notificationReference'])
    refs = [proof[k] for k in ('eventRef','receiptRef','observerRef','meterRef',
                               'feedLossStopRef','recoveryRef','prearmedBuildRef')]
    require(all(re.fullmatch('[A-Za-z0-9_-]{4,100}',r) for r in refs))
    require(len(set(r.lower() for r in refs))==len(refs))
    require(all(proof[k] is True for k in ('ownerAcknowledged','independentOrigin',
            'channelMatched','budgetSettingsUnchanged','singleUseVerified','liveDrillVerified',
            'releaseSpecificApproval','tariffAndLimitsVerified','independentCostSource')))
    event, received, armed = (number(proof[k]) for k in ('eventMs','receivedMs','armedMs'))
    require(0 < event <= received <= armed <= now and received-event < 10000)
    require(armed-event <= 900000 and armed <= d['startMs'] <= armed+3600000)
    plan = proof['plan']
    reserve = full_reservation(plan)
    require(number(plan['priorPence'])+reserve <= d['routineUpperPence'] <= 400)
    require(d['routineUpperPence']+plan['cleanupPence'] <= d['totalUpperPence'] <= 500)
    return reserve


def read_sample(d, sample, now, previous=None):
    reserve = validate(d,now)
    proof = d['operationalProof']
    plan = proof['plan']
    meter = sample['usage']
    require(meter['observerRef']==proof['observerRef'] and meter['meterRef']==proof['meterRef'])
    stamp = number(meter['measuredMs'])
    require(proof['armedMs'] <= stamp <= sample['observedMs'] <= now < d['endMs']
            and now-stamp < 10000)
    counts = meter['totals']
    used = pence(plan,counts)
    require(used < plan['alarmPence'])
    if previous is not None:
        require(stamp >= previous[0] and all(counts[k]>=previous[1][k] for k in UNITS))
        require(stamp > previous[0] or counts==previous[1])
    b = sample['billing']
    report = assess(b,datetime.fromtimestamp(now/1000,timezone.utc))
    require(report['decision']=='Within planning limits only' and b['reviewedThroughPence']==0)
    # Never release a reservation on delayed billing, even between builds.
    require(report['exposurePence'] >= plan['priorPence']+used and
            b['nextActionUpperPence'] >= reserve-used and
            b['cleanupUpperPence'] >= plan['cleanupPence'])
    require(report['projectedPence'] <= d['routineUpperPence'] and
            report['projectedPence']+b['cleanupUpperPence'] <= d['totalUpperPence'])
    return stamp, dict(counts)


class Stream:
    """One per supervised stream. Keep the failure latched across later samples."""
    def __init__(self):
        self.previous = None
        self.stopped = False

    def check(self, decision, sample, now):
        require(not self.stopped)
        self.stopped = True
        self.previous = read_sample(decision,sample,now,self.previous)
        self.stopped = False
