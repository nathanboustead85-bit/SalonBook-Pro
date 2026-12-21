"""Supervised external control plane. No CLI, credential loading or automatic start.

The operator supplies a separately authenticated, time-bounded HTTPS session,
approved execution receipt and independent observations. No job-side stop rights.
"""
from datetime import datetime, timezone
from pathlib import Path
import re
import time
from spend import assess

P = 'boustio-staging'
ROOT = f'projects/{P}/locations/europe-west2'
RUN = 'https://run.googleapis.com/v2/'
GCS = 'https://storage.googleapis.com/'
SECRET = 'https://secretmanager.googleapis.com/v1/'


def require(ok):
    if not ok:
        raise ValueError('S1 control mismatch')


def milliseconds():
    return time.time_ns() // 1_000_000


class Watch:
    def __init__(self, receipt, client, state_dir, now=milliseconds, sleep=time.sleep):
        r = dict(receipt)
        sid = r['session']
        require(re.fullmatch('[a-f0-9]{12}', sid) and sid != '0'*12)
        require(r['project'] == P and r['database'] == 'boustio-synthetic')
        require(r['region'] == 'europe-west2' and type(r['write']) is bool)
        require(all(type(r[k]) is int for k in ('start','end')) and 0 < r['end']-r['start'] <= 900000)
        require(re.fullmatch('s1-'+sid+'-[a-z0-9]+', r['execution']))
        require(all(isinstance(r[k], str) and r[k].strip() for k in ('jobUid','executionUid','secretEtag')))
        require(r['deploymentApproved'] is True and r['cleanupApproved'] is True)
        self.job = ROOT+'/jobs/s1-'+sid
        self.execution = self.job+'/executions/'+r['execution']
        self.object = 'b/'+P+'-s1-'+sid+'/o'
        self.secret = f'projects/{P}/secrets/s1-{sid}'
        self.latch = Path(state_dir)/('consumed-'+sid)
        self.r, self.client, self.now, self.sleep = r, client, now, sleep
        self.generation = '0'
        self.confirmed = False

    def call(self, method, url, **kw):
        out = self.client.request(method, url, timeout=2, allow_redirects=False, **kw)
        require(200 <= out.status_code < 300)
        return out.json() if out.content else {}

    def inventory(self):
        job = self.call('GET', RUN+self.job)
        require(job['uid'] == self.r['jobUid'] and job['labels']['s1'] == self.r['session'])
        require(job['executionCount'] == 1 and job['latestCreatedExecution']['name'] == self.execution)
        return job

    def status(self):
        x = self.call('GET', RUN+self.execution)
        require(x['uid'] == self.r['executionUid'] and x['name'] == self.execution)
        return x

    def publish(self, state, sample=None):
        doc = {k:self.r[k] for k in ('session','execution','start','end','project','database','write')}
        doc.update(state=state, at=self.now())
        if state == 'running':
            # A controller failure must not let the last lease extend its inputs.
            stamp=sample['observedMs']
            if 'usage' in sample:
                # S1-B1 delivery time must never renew an older meter reading.
                measured=sample['usage']['measuredMs']
                require(type(measured) is int and measured<=stamp)
                stamp=measured
            doc.update(ownerAtMs=sample['ownerAtMs'], observedMs=stamp)
            require(0 <= doc['at']-doc['ownerAtMs'] < 30000 and
                    0 <= doc['at']-doc['observedMs'] < 10000)
        blob = self.call('POST', GCS+'upload/storage/v1/'+self.object,
            params=dict(uploadType='media', name='lease.json', ifGenerationMatch=self.generation),
            json=doc)
        require(blob['name'] == 'lease.json' and re.fullmatch('[1-9][0-9]*',blob['generation']))
        self.generation = blob['generation']

    def check(self, sample):
        now = self.now()
        require(self.r['start'] <= now < self.r['end']-20000)
        require(sample['session'] == self.r['session'])
        # The independent observer must forward the owner's last actual signal.
        # Refreshing telemetry must never extend stale owner consent.
        require(type(sample['ownerAtMs']) is int and
                self.r['start'] <= sample['ownerAtMs'] <= now and
                now-sample['ownerAtMs'] < 30000)
        require(sample['executionUid'] == self.r['executionUid'] and sample['continue'] is True)
        require(type(sample['observedMs']) is int and 0 <= now-sample['observedMs'] < 10000)
        require(sample['alertDeliveryVerified'] is True and sample['inventoryMatched'] is True)
        require(sample['billing']['reviewedThroughPence'] == 0)
        result = assess(sample['billing'], datetime.fromtimestamp(now/1000, timezone.utc))
        require(result['decision'] == 'Within planning limits only')

    def supervise(self, observe):
        # Exclusive on durable operator storage. Restart cannot renew this session.
        with self.latch.open('x') as f:
            f.write(self.r['executionUid'])
        # The stop could have occurred just after the last clear poll.
        # Use its beginning as a conservative lower bound, never detection time.
        trigger_ms = self.r['start']
        trigger_tick = time.monotonic() - max(0,self.now()-trigger_ms)/1000
        try:
            while True:
                poll_tick = time.monotonic()
                tick = self.now()
                require(trigger_ms <= tick)
                self.inventory()
                x = self.status()
                require(x['taskCount'] == 1 and not x.get('retriedCount'))
                if x.get('completionTime'):
                    require(self.generation != '0' and not x.get('runningCount') and
                            not x.get('failedCount') and not x.get('cancelledCount') and
                            self.r['start'] <= self.now() < self.r['end'])
                    self.check(observe())
                    return x.get('succeededCount') == 1
                sample = observe()
                self.check(sample)
                require(0 <= self.now()-tick < 5000)
                trigger_ms,trigger_tick = tick,poll_tick
                self.publish('running',sample)
                self.sleep(max(0, (tick+5000-self.now())/1000))
        finally:
            self.stop(trigger_ms=trigger_ms,trigger_tick=trigger_tick)

    def stop(self, *, trigger_ms, trigger_tick=None):
        # Attempt cancellation even if the independent storage channel fails.
        self.confirmed=False
        entered=self.now()
        valid=type(trigger_ms) is int and 0<=trigger_ms<=entered
        if trigger_tick is None:
            trigger_tick=time.monotonic()-(entered-trigger_ms)/1000 if valid else 0
        def remaining():
            stamp=self.now()
            elapsed=time.monotonic()-trigger_tick
            if not valid or stamp<entered or elapsed<0:
                return -1
            return min((trigger_ms+30000-stamp)/1000,30-elapsed)
        try:
            self.publish('stopped')
        finally:
            x = self.status()
            if not x.get('completionTime'):
                try:
                    self.call('POST', RUN+self.execution+':cancel', json={'etag':x['etag']})
                except OSError:
                    pass  # A lost response is ambiguous. Never repeat the mutation.
                while (left:=remaining())>0:
                    self.sleep(min(1,left))
                    if remaining()<0:
                        break
                    try:
                        x = self.status()
                    except OSError:
                        continue
                    if x.get('completionTime'):
                        break
            require(remaining()>=0 and x.get('completionTime') and not x.get('runningCount')
                    and not x.get('reconciling'))
        self.confirmed=True

    def retire(self):
        # Independent post-drain phase. Never delete a job with a different UID,
        # a second execution, changed secret or an active worker.
        require(self.latch.read_text() == self.r['executionUid'])
        job, x = self.inventory(), self.status()
        require(x.get('completionTime') and not x.get('runningCount'))
        lease = GCS+'storage/v1/'+self.object+'/lease.json'
        doc = self.call('GET',lease,params={'alt':'media','ifGenerationMatch':self.generation})
        require(doc['state']=='stopped' and doc['execution']==self.r['execution'])
        secret = self.call('GET',SECRET+self.secret)
        require(secret['etag']==self.r['secretEtag'] and secret['labels']['s1']==self.r['session'])
        op = self.call('DELETE',RUN+self.job,params={'etag':job['etag']})
        require(op['name'].startswith(ROOT+'/operations/') and re.fullmatch(r'[a-zA-Z0-9_-]+',op['name'].split('/operations/')[-1]))
        for _ in range(30):
            if op.get('done'):
                break
            self.sleep(2)
            operation = op['name']
            op = self.call('GET',RUN+operation)
            require(op['name'] == operation)
        require(op.get('done') and not op.get('error'))
        self.call('DELETE',SECRET+self.secret,params={'etag':secret['etag']})
        self.call('DELETE',lease,params={'ifGenerationMatch':self.generation})

        for url in [RUN+self.job, SECRET+self.secret, lease]:
            reply = self.client.request('GET', url, timeout=2, allow_redirects=False)
            require(reply.status_code == 404)

    def supervise_and_retire(self, observe):
        try:
            return self.supervise(observe)
        finally:
            if self.confirmed and self.generation != '0':
                self.retire()
