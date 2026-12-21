"""Proposed single-session controller job. No deployment or automatic approval."""
import os
import re
import tempfile

from controller import operate
from watchdog import GCS, P, require, milliseconds
from infra import account

IDENTITY=account('s1-controller')
OBSERVER=account('s1-observer')
METER=account('s1-meter')


def job(session,image):
    require(re.fullmatch('[0-9a-f]{12}',session) and session!='0'*12)
    require(re.fullmatch('[0-9a-f]{64}',image) and image!='0'*64)
    label={'s1':session,'purpose':'controller'}
    uri=f'europe-west2-docker.pkg.dev/{P}/s1-{session}/controller@sha256:{image}'
    # Separate control path. No Direct VPC dependency, public endpoint,
    # caller credential, session secret mount or automatic retry.
    task=dict(serviceAccount=IDENTITY,timeout='1200s',maxRetries=0,
              containers=[dict(image=uri,resources={'limits':{'cpu':'1','memory':'512Mi'}},
                               env=[dict(name='S1_SESSION',value=session)])])
    return dict(labels=label,template=dict(labels=label,taskCount=1,parallelism=1,template=task))


def support_profiles(session,image):
    """Offline review only. No operator entry points or submission authority."""
    result={}
    for role,email,seconds in (('observer',OBSERVER,3600),('meter',METER,4500)):
        spec=job(session,image)
        for labels in (spec['labels'],spec['template']['labels']):
            labels['purpose']=role
        task=spec['template']['template']
        task.update(serviceAccount=email,timeout=f'{seconds}s')
        task['containers'][0]['env'].append(dict(name='S1_ROLE',value=role))
        result['s1-'+role+'-'+session]=spec
    return result


class Feed:
    def __init__(self,client,receipt,decision=None):
        from expenditure import Stream
        self.meter=Stream()
        self.decision=decision
        self.client=client
        self.session=receipt['session']
        self.uid=receipt['executionUid']
        require(re.fullmatch('[0-9a-f]{12}',self.session) and self.session!='0'*12)
        self.bucket=P+'-s1-'+self.session
        self.last=-1

    def claim(self):
        # Never delete this marker from the controller. A duplicate must not
        # publish leases, cancel the first execution or issue cleanup calls.
        url=GCS+'upload/storage/v1/b/'+self.bucket+'/o'
        reply=self.client.request('POST',url,params={'uploadType':'media','name':'controller-used.json',
            'ifGenerationMatch':'0'},json=dict(executionUid=self.uid,session=self.session),
            timeout=2,allow_redirects=False)
        require(reply.status_code in (200,201))
        info=reply.json()
        require(info['name']=='controller-used.json' and info['bucket']==self.bucket and
                re.fullmatch('[1-9][0-9]*',info['generation']))

    def read(self,name,*,build=False):
        require(name in ('presence.json','telemetry.json','STOP'))
        if name!='STOP' and build:
            from operations import build_prefix
            name=build_prefix(self.uid)+name
        url=GCS+'storage/v1/b/'+self.bucket+'/o/'+name
        response=self.client.request('GET',url,params={'alt':'media'},
              headers={'Cache-Control':'no-cache'},timeout=2,allow_redirects=False)
        if name=='STOP':
            require(response.status_code==404)
            return
        require(response.status_code==200 and 0<len(response.content)<=16384)
        item=response.json()
        require(item['session']==self.session and item['executionUid']==self.uid and item['continue'] is True)
        return item

    def __call__(self):
        sample=self.read('telemetry.json')
        owner=self.read('presence.json')
        self.read('STOP')
        if self.decision is not None:
            from operations import check_sample
            check_sample(sample,self.decision,self.uid,milliseconds(),self.meter)
        stamp=owner['ownerAtMs']
        require(type(stamp) is int and stamp>=self.last)
        self.last=stamp
        return dict(sample,ownerAtMs=stamp)


def supervise(decision,receipt,client):
    # Called only after the same pinned approval and receipt verification
    # as the independent supervisor. No alternative decision source.
    session=decision['session']
    require(decision['controllerEmail']==IDENTITY and os.environ.get('S1_SESSION')==session)
    require(os.environ.get('CLOUD_RUN_JOB')=='s1-control-'+session and
            os.environ.get('CLOUD_RUN_TASK_INDEX')=='0' and
            os.environ.get('CLOUD_RUN_TASK_COUNT')=='1' and
            os.environ.get('CLOUD_RUN_TASK_ATTEMPT')=='0')
    require(receipt['session']==session and decision['startMs']<=milliseconds()<decision['endMs'])
    feed=Feed(client,receipt,decision)
    with tempfile.TemporaryDirectory() as root:
        feed.claim()
        return operate(receipt,client,root,None,observer=feed)


def main():
    # Controller image built from the pinned checkout. Decision and execution
    # receipt are private, operator-published records, never baked into an image.
    import activation
    from supervisor import attached, run
    from pathlib import Path
    require(activation.APPROVED_RECORD_SHA256 is not None)
    sid=os.environ['S1_SESSION']
    require(re.fullmatch('[0-9a-f]{12}',sid) and sid!='0'*12)
    client=attached(IDENTITY)
    with tempfile.TemporaryDirectory() as root:
        for name in ('decision.json','execution.json'):
            url=GCS+'storage/v1/b/'+P+'-s1-'+sid+'/o/'+name
            result=client.request('GET',url,params={'alt':'media'},headers={'Cache-Control':'no-cache'},
                                  timeout=2,allow_redirects=False)
            require(result.status_code==200 and 0<len(result.content)<=16384)
            if name=='decision.json':
                require(activation.digest(result.content)==activation.APPROVED_RECORD_SHA256)
                decision=result.json()
                require(decision['session']==sid and decision['controllerHost']=='temporary-job'
                        and decision['controllerEmail']==IDENTITY)
            path=Path(root)/name
            path.touch(mode=0o600,exist_ok=False)
            path.write_bytes(result.content)
        return run(root)


if __name__=='__main__':
    try:
        require(main() is True)
    except Exception:
        raise SystemExit('Controller HOLD. Check execution and reconcile remaining resources.')
