"""Independent, keyless S1 operator. No build submission or job creation.
Run only from an approved host with a dedicated attached controller identity.
"""
import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
import re
import time
from urllib.parse import urlsplit

from controller import operate, private_root, read_record
from watchdog import P, ROOT, require, milliseconds

ENDPOINT='https://cloudbuild.googleapis.com/v1/'
BUILDER=f'projects/{P}/serviceAccounts/{P}-s1-builder@{P}.iam.gserviceaccount.com'
TERMINAL={'SUCCESS','FAILURE','INTERNAL_ERROR','TIMEOUT','CANCELLED','EXPIRED'}


class Restricted:
    def __init__(self,session):
        self.session=session

    def request(self,method,url,**kw):
        parsed=urlsplit(url)
        require(parsed.scheme=='https' and parsed.netloc in
                ('cloudbuild.googleapis.com','run.googleapis.com','storage.googleapis.com','secretmanager.googleapis.com'))
        require(not parsed.query and not parsed.fragment and '..' not in parsed.path and
                method in ('GET','POST','DELETE') and kw['allow_redirects'] is False and kw['timeout']==2)
        return self.session.request(method,url,max_allowed_time=4,**kw)


def controller_identity(email):
    require(re.fullmatch(r'[a-z][a-z0-9-]{4,28}[a-z0-9]@boustio-staging\.iam\.gserviceaccount\.com',email))
    require(email.split('@')[0] not in {P+'-'+s for s in
            ('calendar','booking-writer','auth-verifier','s1-builder','s1-caller')})


def attached(email):
    from google.auth import compute_engine
    from google.auth.transport.requests import AuthorizedSession, Request
    controller_identity(email)
    credentials=compute_engine.Credentials(scopes=['https://www.googleapis.com/auth/cloud-platform'])
    credentials.refresh(Request())
    require(credentials.service_account_email==email)
    return Restricted(AuthorizedSession(credentials,max_refresh_attempts=0))


def notification(proof):
    require(proof['project']==P and proof['currency']=='GBP' and proof['budgetPence']==1000)
    require(type(proof['thresholdPence']) is int and
            (proof['kind'],proof['thresholdPence']) in
            {('actual',500),('actual',900),('actual',1000),('forecast',800)})
    require(proof['channelMatched'] is True and proof['scopeMatched'] is True)
    for key in ('eventRef','receiptRef'):
        require(re.fullmatch('[a-zA-Z0-9_-]{4,100}',proof[key]))
    require(proof['eventRef'].lower()!=proof['receiptRef'].lower())
    require(all(type(proof[k]) is int for k in ('eventMs','receivedMs')))
    require(0<proof['eventMs']<=proof['receivedMs']<=milliseconds())


def build_state(client,name,created):
    reply=client.request('GET',ENDPOINT+name,timeout=2,allow_redirects=False)
    require(reply.status_code==200)
    row=reply.json()
    require(row['name']==name and row['id']==name.rsplit('/',1)[1] and row['projectId']==P and
            row['serviceAccount']==BUILDER and row['createTime']==created)
    return row['status']


def cancel_build(client,receipt,clock=time.monotonic,sleep=time.sleep,*,trigger):
    # The receipt must come from the approved submission operation, never a
    # broad build list. Re-read identity before any cancellation.
    require(receipt['cancelApproved'] is True)
    name=receipt['name']
    require(re.fullmatch(ROOT+r'/builds/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}',name))
    created=receipt['created']
    created_at=datetime.fromisoformat(created.replace('Z','+00:00'))
    require(created_at.tzinfo is not None and created_at<=datetime.now(timezone.utc))
    entered=clock()
    # Invalid or late timing must not prevent a safety cancellation.
    deadline=trigger+30 if type(trigger) in (int,float) and trigger<=entered else float('-inf')
    state=build_state(client,name,created)
    if state in TERMINAL:
        if not entered<=clock()<=deadline:
            raise TimeoutError('Build drain unverified')
        return state
    require(state in {'PENDING','QUEUED','WORKING'})
    # A lost reply can follow a successful cancel. Never repeat the POST or
    # infer success from a timeout. Read back only the same validated build.
    try:
        response=client.request('POST',ENDPOINT+name+':cancel',json={},timeout=2,allow_redirects=False)
    except OSError:
        pass
    else:
        require(200<=response.status_code<300)
    while entered<=(tick:=clock())<deadline:
        sleep(min(1,deadline-tick))
        if not entered<=clock()<=deadline:
            break
        try:
            state=build_state(client,name,created)
        except OSError:
            continue
        if state in TERMINAL and entered<=clock()<=deadline:
            return state
    raise TimeoutError('Build drain unverified')


def run(folder,stop_build=False,monitor_build=False):
    import activation
    root=private_root(folder)
    decision=read_record(root,'decision.json')
    raw=(root/'decision.json').read_bytes()
    require(activation.APPROVED_RECORD_SHA256 is not None and
            activation.digest(raw)==activation.APPROVED_RECORD_SHA256 and decision==json.loads(raw))
    # Assembler checked the pre-start constraint. Stop authority must
    # remain available after expiry.
    activation.validate(decision,decision['startMs'])
    if stop_build or monitor_build:
        receipt=read_record(root,'build.json')
        require(receipt['decisionSha256']==activation.digest(raw) and
                receipt['session']==decision['session'] and receipt['cancelApproved'] is True)
        require(receipt['component'] in ('caller','controller','stagingCalendar','stagingBookingWriter','stagingBookingVerifier'))
        hosted=decision.get('billingSequence')=='S1-B1' and decision.get('controllerHost')=='temporary-job'
        client=attached(decision['observerEmail' if hosted else 'controllerEmail'])
        if monitor_build:
            from operations import guard_build
            import os
            import signal
            halt=False
            def interrupt(*_):
                nonlocal halt
                halt=True
            def pair():
                feed=private_root(root/'feed')
                require(not halt and not os.path.lexists(feed/'STOP'))
                if hosted:
                    from temporary_host import Feed
                    remote=Feed(client,dict(session=decision['session'],executionUid=receipt['name']))
                    result=remote.read('presence.json',build=True),remote.read('telemetry.json',build=True)
                    remote.read('STOP')
                else:
                    result=read_record(feed,'presence.json'),read_record(feed,'telemetry.json')
                require(not halt and not os.path.lexists(feed/'STOP'))
                return result
            handlers={sig:signal.signal(sig,interrupt) for sig in (signal.SIGTERM,signal.SIGINT,signal.SIGHUP)}
            try:
                return guard_build(client,receipt,pair,decision,raw)
            finally:
                for sig,handler in handlers.items():
                    signal.signal(sig,handler)
        # Manual rescue uses the original trusted event in UTC milliseconds.
        # Unknown timing still attempts cancellation but cannot certify a pass.
        tick=time.monotonic()
        now=milliseconds()
        stamp=receipt.get('stopTriggerMs')
        trigger=tick-(now-stamp)/1000 if type(stamp) is int and 0<=stamp<=now else None
        return cancel_build(client,receipt,trigger=trigger)
    receipt=read_record(root,'execution.json')
    for k in ('session','project','region','database','deploymentApproved','cleanupApproved'):
        require(receipt[k]==decision[k])
    require(receipt['write']==decision['syntheticWritesApproved'] and
            receipt['start']==decision['startMs'] and receipt['end']==decision['endMs'])
    client=attached(decision['controllerEmail'])
    if decision.get('controllerHost')=='temporary-job':
        from temporary_host import supervise
        return supervise(decision,receipt,client)
    require('controllerHost' not in decision)
    from expenditure import Stream
    from operations import check_sample
    meter=Stream()
    def validate_local(sample):
        check_sample(sample,decision,receipt['executionUid'],milliseconds(),meter)
    return operate(receipt,client,root/'state',root/'feed',validate_sample=validate_local)


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('private_dir',type=Path)
    group=parser.add_mutually_exclusive_group()
    group.add_argument('--stop-build',action='store_true')
    group.add_argument('--monitor-build',action='store_true')
    args=parser.parse_args()
    try:
        ok=run(args.private_dir,args.stop_build,args.monitor_build)
        if args.monitor_build:
            require(ok=="SUCCESS")
        if args.stop_build:
            print('Build terminal state',ok,'Do not resume. Reconcile costs and outputs.')
            raise SystemExit(0)
    except Exception:
        raise SystemExit('S1 HOLD. Independently reconcile execution, cleanup and costs.')
    if not ok:
        raise SystemExit('S1 execution unsuccessful. Reconcile before any further work.')
    print('Execution drained. Reconcile service, fixture, network and billing evidence.')
