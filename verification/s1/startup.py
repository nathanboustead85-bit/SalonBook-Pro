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
            and task.get('maxRetries')==0 and not task.get('volumes') and not task.get('vpcAccess'))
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
    require(0<=clock()-trigger<30)
    deadline=trigger+30
    require(APPROVED_STOP_SHA256 is not None and digest(raw)==APPROVED_STOP_SHA256)
    record=json.loads(raw)
    name,_=target(record)
    require(record['emptyBeforeSubmission'] is True)

    def read(path):
        require(clock()<deadline)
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
    while clock()<deadline:
        current=locate()
        if current is None and path is None:
            sleep(1)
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
                    and locate()==path and clock()<=deadline)
            return dict(execution=path,uid=uid,terminal=True,cancelRequested=posted)
        if not posted:
            require(row['etag'] and locate()==path and clock()<deadline)
            posted=True
            try:
                reply=client.request('POST',RUN+path+':cancel',json={'etag':row['etag']},
                                     timeout=2,allow_redirects=False)
            except OSError:
                pass  # Ambiguous reply. Read back, never retry the mutation.
            else:
                require(200<=reply.status_code<300)
        sleep(1)
    raise TimeoutError('Unresolved submission or drain. Freeze and reconcile.')
