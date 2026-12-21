"""Check the overlap in two authenticated, time-aligned traces offline.

Inputs are private normalized observations, never credentials. This cannot
authenticate the sources, issue leases, prove IAM or permit a launch.
"""
import re


def check(ok):
    if not ok:
        raise ValueError('HOLD: incomplete or inconsistent supervision evidence')


def stamp(value):
    check(type(value) is int and value >= 0)
    return value


def overlap(session, first_charge_ms, transfer_ms, startup, cloud):
    """Each sample covers only the unexpired part of its original inputs.
    Times are UTC milliseconds. Clock uncertainty must be deducted upstream.
    """
    check(re.fullmatch('[a-f0-9]{12}',session) and session!='0'*12)
    first, transfer=stamp(first_charge_ms),stamp(transfer_ms)
    check(first < transfer)

    def coverage(trace):
        check(isinstance(trace,list) and len(trace)>=2)
        last=end=None
        for row in trace:
            at=stamp(row['at'])
            owner=stamp(row['ownerAtMs'])
            measured=stamp(row['measuredMs'])
            check(row['session']==session and row['source']==trace[0]['source'])
            check(row['stop'] is False and row['inventoryMatched'] is True
                  and row['alarmHealthy'] is True and row['cancelReady'] is True)
            check(owner<=at and measured<=at)
            if last is not None:
                check(last['at']<at<end and at-last['at']<=5000
                      and measured>=last['measuredMs'] and owner>=last['ownerAtMs'])
            end=min(owner+30000,measured+10000,stamp(row['expiresMs']))
            check(at<end)
            last=row
        return trace[0]['at'],last['at']

    a,b=coverage(startup)
    c,d=coverage(cloud)
    check(all(isinstance(t[0]['source'],str) and t[0]['source'].strip() for t in (startup,cloud)))
    check(startup[0]['source'].strip().casefold()!=cloud[0]['source'].strip().casefold())
    # Require observations bracketing the handover, not predicted future coverage.
    check(a<first and c<transfer<min(b,d))
    agreed=[]
    for trace in (startup,cloud):
        before=max(i for i,r in enumerate(trace) if r['at']<=transfer)
        pair=trace[before:before+2]
        check(len(pair)==2 and all(r['uploadSettled'] is True for r in pair))
        for r in pair:
            check(re.fullmatch('[a-f0-9]{64}',r['inventorySha256']) and r['inventorySha256']!='0'*64)
            agreed.append(r['inventorySha256'])
    check(len(set(agreed))==1)
    return dict(observedOverlapMs=min(b,d)-max(a,c),deploymentAuthorized=False)
