"""Independent first-control recovery. No upload, submit, enable or delete path.

The caller supplies a previously authenticated, immutable approval and inventory
and an independent transport. No live authorization is installed.
"""
import json
import re
import time

from expenditure import number, full_reservation
from source_zip import digest
from spend import assess
from temporary_host import support_profiles
from watchdog import ROOT, RUN, require

# Only a reviewed release change can bind the exact pre-submission stop target.
APPROVED_STOP_SHA256 = None


def reserve(plan, billing, now):
    """Before upload reserve the whole exercise, including automatic charges."""
    report=assess(billing,now)
    require(report['decision']=='Within planning limits only' and billing['reviewedThroughPence']==0)
    full=full_reservation(plan)
    require(report['exposurePence']==number(plan['priorPence']) and
            billing['nextActionUpperPence']>=full and
            billing['cleanupUpperPence']>=number(plan['cleanupPence'])>=100)
    return report['projectedPence']+billing['cleanupUpperPence']


def target(record):
    require(record['scope']=='S1-controls-only' and record['cancelApproved'] is True and
            record['exclusiveSubmissionVerified'] is True)
    sid=record['session']
    key='s1-meter-'+sid
    expected=support_profiles(sid,record['imageDigest'])[key]
    if record.get('drill') is True:
        task=expected['template']['template']
        task['timeout']='15s'
        task['volumes']=[dict(name='alarm',secret=dict(secret='s1-ilert-'+sid,
            items=[dict(version='1',path='key')]))]
        task['containers'][0]['volumeMounts']=[dict(name='alarm',mountPath='/var/run/s1-alarm')]
    name=ROOT+'/jobs/'+key
    require(record['name']==name and record['jobUid'] and record['creator'])
    return name,expected


def match_job(record,row):
    name,spec=target(record)
    require(row['name']==name and row['uid']==record['jobUid'] and not row.get('deleteTime'))
    require(row['generation']==record['generation'] and row['labels']['s1']==record['session']
            and row['labels']['purpose']=='meter')
    require(row['template']==record['readbackTemplate'])
    template=row['template']
    require(template['taskCount']==template['parallelism']==1)
    task=template['template']
    desired=spec['template']['template']
    require(task['serviceAccount']==desired['serviceAccount'] and task['timeout']==desired['timeout']
            and task.get('maxRetries')==0 and not task.get('vpcAccess'))
    if record.get('drill') is True:
        require(template==spec['template'])
    else:
        require(not task.get('volumes'))
    container,=task['containers']
    require(container['image']==desired['containers'][0]['image'])
    return name


def check_empty(record,row):
    """Record a fresh exclusive job before the launcher is permitted to submit."""
    match_job(record,row)
    require(not row.get('executionCount') and not row.get('latestCreatedExecution')
            and not row.get('reconciling'))


def recover(client,raw,*,trigger,clock=time.monotonic,sleep=time.sleep):
    """Stop only. A missing submission reply never permits a second attempt."""
    require(0<=clock()-trigger)
    deadline=trigger+30
    require(APPROVED_STOP_SHA256 is not None and digest(raw)==APPROVED_STOP_SHA256)
    record=json.loads(raw)
    name,_=target(record)
    require(record['emptyBeforeSubmission'] is True)

    def read(path):
        response=client.request('GET',RUN+path,timeout=2,allow_redirects=False)
        require(response.status_code==200)
        return response.json()

    def locate():
        row=read(name)
        match_job(record,row)
        if not row.get('executionCount') and not row.get('latestCreatedExecution'):
            return None
        require(row['executionCount']==1)
        path=row['latestCreatedExecution']['name']
        require(re.fullmatch(re.escape(name+'/executions/'+name.split('/')[-1])+r'-[a-z0-9]+',path))
        return path

    path=None
    uid=None
    posted=False
    # Even when the deadline is missed, make one identity-checked rescue
    # attempt. Never convert a late action into timely shutdown evidence.
    first=True
    while first or clock()<deadline:
        first=False
        current=locate()
        if current is None and path is None:
            if clock()>=deadline:
                break
            sleep(min(1,deadline-clock()))
            continue
        require(current and (path is None or current==path))
        path=current
        row=read(path)
        require(row['name']==path and row['uid'] and (uid is None or row['uid']==uid)
                and row['creator']==record['creator'] and not row.get('deleteTime'))
        uid=row['uid']
        require(row['labels']['s1']==record['session'] and row['labels']['purpose']=='meter'
                and row['taskCount']==1 and row['template']==record['readbackTemplate']['template'])
        if row.get('completionTime'):
            require(not row.get('runningCount') and not row.get('reconciling')
                    and clock()<=deadline and locate()==path and clock()<=deadline)
            return dict(execution=path,uid=uid,terminal=True,cancelRequested=posted)
        if not posted:
            require(row['etag'] and locate()==path)
            posted=True
            try:
                reply=client.request('POST',RUN+path+':cancel',json={'etag':row['etag']},
                                     timeout=2,allow_redirects=False)
            except OSError:
                pass  # Ambiguous reply. Read back, never retry the mutation.
            else:
                require(200<=reply.status_code<300)
        if clock()>=deadline:
            break
        sleep(min(1,deadline-clock()))
    raise TimeoutError('Unresolved submission or drain. Freeze and reconcile.')


class StartupWindow:
    """Local forward-operation limit for an already authenticated control session.

    No authority, transport, automatic renewal or retry. An independent source
    must authenticate inputs, retain a durable one-use latch and verify drain.
    Never guard cancellation, stop evidence or cleanup with this window.
    """
    def __init__(self,session,role,start_ms,end_ms,*,now=None):
        import asyncio
        from watchdog import milliseconds
        limits={'upload':None,'meter':4500000,'observer':3600000}
        require(re.fullmatch('[a-f0-9]{12}',session) and session!='0'*12)
        require(role in limits and type(start_ms) is int and type(end_ms) is int)
        require(0<start_ms<end_ms and (limits[role] is None or end_ms-start_ms<=limits[role]))
        self.now=now or milliseconds
        self.session,self.role=session,role
        self.start,self.end=start_ms,end_ms
        self.stop_event=asyncio.Event()
        self.busy=False
        self.last=None
        self.expiry=end_ms
        self.used=set()
        self.anchor=time.monotonic()
        self.base=self.now()
        require(start_ms<=self.base<end_ms)

    def stop(self):
        self.stop_event.set()

    def remaining(self,signal):
        require(not self.stop_event.is_set())
        require(signal['session']==self.session and signal['role']==self.role)
        require(all(signal[k] is True for k in ('continue','alarmHealthy','inventoryMatched','cancelReady')))
        now=self.now()
        owner,usage,until=(signal[k] for k in ('ownerAtMs','measuredMs','expiresMs'))
        require(all(type(v) is int for v in (owner,usage,until,now)))
        require(self.start<=owner<=now and self.start<=usage<=now)
        if self.last:
            require(all(a>=b for a,b in zip((now,owner,usage),self.last)))
        self.last=(now,owner,usage)
        effective=max(now,self.base+(time.monotonic()-self.anchor)*1000)
        # A fresh signal cannot bridge a lapse in this component's authority.
        require(effective<self.expiry)
        self.expiry=min(self.end,until,owner+30000,usage+10000)
        left=self.expiry-effective
        require(left>0)
        return left/1000

    async def once(self,key,signal,operation):
        """Cancel cooperative I/O on STOP or expiry. Reject even a late success."""
        import asyncio
        task=interrupt=None
        try:
            require(not self.busy and isinstance(key,str) and key and key not in self.used)
            self.busy=True
            self.used.add(key)
            snapshot=dict(signal)
            timeout=self.remaining(snapshot)

            async def perform():
                self.remaining(snapshot)
                return await operation()

            interrupt=asyncio.create_task(self.stop_event.wait())
            task=asyncio.create_task(perform())
            done,_=await asyncio.wait((task,interrupt),timeout=timeout,
                                      return_when=asyncio.FIRST_COMPLETED)
            require(task in done and interrupt not in done)
            value=task.result()
            self.remaining(snapshot)
            return value
        except BaseException:
            self.stop()
            raise
        finally:
            tasks=[t for t in (task,interrupt) if t is not None]
            for t in tasks:
                t.cancel()
            if tasks:
                await asyncio.gather(*tasks,return_exceptions=True)
            self.busy=False
