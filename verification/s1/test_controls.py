from types import SimpleNamespace
from tempfile import TemporaryDirectory
from unittest import TestCase
from pathlib import Path
from datetime import datetime, timezone
from infra import render, RUNTIMES
from watchdog import Watch, ROOT, P

SID = 'aabbccddeeff'
NOW = 1800000000000


class Controls(TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.now = NOW
        receipt = dict(project=P, database='boustio-synthetic', region='europe-west2', session=SID,
                       start=NOW,end=NOW+900000,execution='s1-'+SID+'-test',write=True,
                       jobUid='job',executionUid='exec',secretEtag='pinned',deploymentApproved=True,cleanupApproved=True)
        self.w = Watch(receipt,self,temp.name,lambda:self.now,self.sleep)
        self.calls=[]
        self.deleted=set()
        self.live=True
        self.lease={}
        self.match=True
        self.broken=False
        self.sample={'session':SID,'ownerAtMs':NOW,'executionUid':'exec','observedMs':NOW,'continue':True,'alertDeliveryVerified':True,
                     'inventoryMatched':True,'billing':dict(scope=P,currency='GBP',postedPence=0,
                     unpostedUpperPence=0,nextActionUpperPence=18,cleanupUpperPence=100,
                     reviewedThroughPence=0,reviewReferences=[],telemetryVerified=True,
                     billingAsOfUTC=datetime.fromtimestamp(NOW/1000, timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'))}

    def sleep(self,seconds):
        self.now+=int(seconds*1000)

    def request(self,method,url,**kw):
        self.calls.append((method,url))
        self.assertFalse(kw['allow_redirects'])
        if method=='GET' and url in self.deleted:
            return SimpleNamespace(status_code=404)
        if method=='DELETE':
            self.deleted.add(url)
            self.assertTrue(kw['params'].get('etag') or kw['params'].get('ifGenerationMatch'))
            data={'name':ROOT+'/operations/retire','done':True}
        elif url.endswith(':cancel'):
            self.live=False
            data={}
        elif url.endswith(self.w.execution):
            data=dict(uid='exec',name=self.w.execution,taskCount=1,etag='e')
            if not self.live:
                data.update(completionTime='done',succeededCount=1)
        elif url.endswith(self.w.job):
            data=dict(uid='job',executionCount=1,latestCreatedExecution={'name':self.w.execution},
                      labels={'s1':SID},etag='j')
        elif url.endswith(self.w.secret):
            data=dict(labels={'s1':SID},etag='pinned' if self.match else 'drifted')
        elif method=='POST':
            if self.broken:
                raise TimeoutError()
            self.lease=kw['json']
            data=dict(name='lease.json',generation=str(len(self.calls)))
        else:
            data=self.lease
        return SimpleNamespace(status_code=200,json=lambda:data,content=True)

    def test_success_and_restart_latch(self):
        def observe():
            self.live=False
            return self.sample
        self.assertTrue(self.w.supervise_and_retire(observe))
        self.assertEqual(self.lease['state'],'stopped')
        self.assertEqual(sum(m=='DELETE' for m,_ in self.calls),3)
        with self.assertRaises(FileExistsError):
            self.w.supervise(observe)

    def test_running_lease_preserves_the_original_signals(self):
        self.now+=25000
        sample=dict(self.sample,observedMs=self.now-1000)
        self.w.check(sample)
        self.w.publish('running',sample)
        self.assertEqual(self.lease['ownerAtMs'],NOW)
        self.assertEqual(self.lease['observedMs'],NOW+24000)
        self.now+=5000
        with self.assertRaises(ValueError):
            self.w.publish('running',sample)

    def test_delayed_meter_delivery_cannot_extend_a_lease(self):
        self.now+=9500
        sample=dict(self.sample,observedMs=self.now,usage=dict(measuredMs=NOW))
        self.w.publish('running',sample)
        self.assertEqual(self.lease['observedMs'],NOW)
        original=self.w.generation
        self.now+=500
        with self.assertRaises(ValueError):
            self.w.publish('running',sample)
        self.assertEqual(self.w.generation,original)

    def test_phone_lost_with_healthy_telemetry(self):
        def observe():
            return dict(self.sample,observedMs=self.now)
        with self.assertRaises(ValueError):
            self.w.supervise_and_retire(observe)
        self.assertEqual(self.lease["at"]-NOW,30000)
        self.assertEqual(self.now-NOW,31000)  # includes drain observation
        self.assertFalse(self.live)
        self.assertEqual(len(self.deleted),3)

    def test_session_mixup_or_future_owner_signal(self):
        for changes in [dict(session='000000000000'),dict(ownerAtMs=NOW+1)]:
            with self.assertRaises(ValueError):
                self.w.check(dict(self.sample,**changes))

    def test_success_without_a_lease_never_counts(self):
        self.live=False
        with self.assertRaises(ValueError):
            self.w.supervise(lambda:self.sample)

    def test_lost_consent_on_completion(self):
        def observe():
            consent=self.live
            self.live=False
            return dict(self.sample,**{'continue':consent})
        with self.assertRaises(ValueError):
            self.w.supervise(observe)
        self.assertEqual(self.lease['state'],'stopped')

    def test_stale_fails_and_cancels(self):
        self.sample['observedMs']-=10001
        with self.assertRaises(ValueError):
            self.w.supervise(lambda:self.sample)
        self.assertFalse(self.live)
        self.assertEqual(self.lease['state'],'stopped')

    def test_manual_stop_and_changed_receipt(self):
        self.sample['continue']=False
        self.match=False
        with self.assertRaises(ValueError):
            self.w.supervise_and_retire(lambda:self.sample)
        self.assertFalse(self.live)
        self.assertFalse(any(m=='DELETE' for m,_ in self.calls))

    def test_controller_missing_feed_stops_and_retires(self):
        from controller import operate
        with TemporaryDirectory() as root:
            with self.assertRaises(FileNotFoundError):
                import time
                start=time.time_ns()//1000000
                operate(dict(self.w.r,start=start,end=start+900000),self,root,Path(root)/'missing')
        self.assertFalse(self.live)
        self.assertEqual(self.lease['state'],'stopped')
        self.assertEqual(len(self.deleted),3)

    def test_cancel_timeout_blocks_deletion(self):
        original=self.request
        def delayed(method,url,**kw):
            reply=original(method,url,**kw)
            if url.endswith(':cancel'):
                self.live=True
            return reply
        self.request=delayed
        with self.assertRaises(ValueError):
            self.w.supervise_and_retire(lambda:dict(self.sample,**{'continue':False}))
        self.assertTrue(self.live)
        self.assertFalse(self.deleted)
        self.assertEqual(self.lease['state'],'stopped')

    def test_lost_cancel_reply_is_read_back_once(self):
        original=self.request
        def lost(method,url,**kw):
            reply=original(method,url,**kw)
            if url.endswith(':cancel'):
                raise TimeoutError()
            return reply
        self.request=lost
        self.w.stop(trigger_ms=NOW)
        self.assertTrue(self.w.confirmed)
        self.assertEqual(sum(url.endswith(':cancel') for _,url in self.calls),1)

    def test_expired_worker_rescue_blocks_retirement(self):
        self.now=NOW+31000
        with self.assertRaises(ValueError):
            self.w.supervise_and_retire(lambda:(_ for _ in ()).throw(TimeoutError()))
        self.assertFalse(self.live)
        self.assertFalse(self.w.confirmed)
        self.assertFalse(self.deleted)

    def test_no_alert_delivery(self):
        self.sample['alertDeliveryVerified']=False
        with self.assertRaises(ValueError):
            self.w.supervise(lambda:self.sample)
        self.assertFalse(self.live)

    def test_budget_trip(self):
        self.sample['billing']['unpostedUpperPence']=400
        with self.assertRaises(ValueError):
            self.w.supervise(lambda:self.sample)
        self.assertFalse(self.live)

    def test_lost_control_channel(self):
        self.broken=True
        with self.assertRaises(TimeoutError):
            self.w.supervise(lambda:self.sample)
        self.assertFalse(self.live)

    def test_resource_scope(self):
        plan=render(SID,'10.240.0.0/26','f'*64,'1')
        job=plan['job']['template']
        task=job['template']
        self.assertEqual((job['taskCount'],job['parallelism'],task['maxRetries'],task['timeout']),(1,1,0,'900s'))
        self.assertEqual(task['vpcAccess']['egress'],'ALL_TRAFFIC')
        self.assertTrue(plan['subnet']['privateIpGoogleAccess'])
        self.assertFalse(plan['network']['autoCreateSubnetworks'])
        self.assertEqual(plan['firewall-other']['denied'],[{'IPProtocol':'all'}])
        for entry in RUNTIMES:
            self.assertEqual(plan[entry]['serviceConfig']['ingressSettings'],'ALLOW_INTERNAL_ONLY')
        writer=plan['stagingBookingWriter']['serviceConfig']
        self.assertEqual(writer['directVpcNetworkInterface'],task['vpcAccess']['networkInterfaces'])
        self.assertEqual(writer['directVpcEgress'],'VPC_EGRESS_ALL_TRAFFIC')
        for cidr in ['10.0.0.1/26','0.0.0.0/0','192.168.0.0/26']:
            with self.assertRaises(ValueError):
                render(SID,cidr,'a'*64,'1')
