"""Offline controls boundary. No real secret, provider or alert."""
import json
import os
from unittest import TestCase
from unittest.mock import Mock, patch
import control_drill as c
import test_startup
from expenditure import MICRO, UNITS
from infra import account


class Drill(TestCase):
    def setUp(self):
        self.fake = test_startup.Startup()
        self.fake.setUp()
        t = self.fake.record
        t['drill'] = True
        t['creator'] = account('s1-submit')
        t['readbackTemplate'] = c.startup.target(t)[1]['template']
        self.fake.job['template'] = t['readbackTemplate']
        self.stop = json.dumps(t).encode()
        self.sid = t['session']
        plan = dict(limits=dict(dict.fromkeys(UNITS,0), runCpuSeconds=60,
            runMemoryGiBSeconds=30, monitorOperations=1, storageOperations=1, imageScans=1, secretOperations=1,
            registryGiBHours=2, storageGiBHours=1, networkMiB=64, logMiB=1, requests=1, otherPence=1),
            microPence=dict(dict.fromkeys(UNITS,1), otherPence=MICRO),
            priorPence=350, cleanupPence=100)
        self.d = dict({k:k for k in c.REFS}, scope='S1-controls-only', project=c.P,
            region='europe-west2', session=self.sid, controlsApproved=True, cleanupApproved=True,
            startMs=1000, endMs=121000, stopSha256=c.activation.digest(self.stop),
            recoveryEmail=account('s1-rescue'), stopEmail=account('s1-stop'), plan=plan)
        self.sample = dict(session=self.sid, observerReference='observerReference',
            measuredMs=1000, inventoryMatched=True, totals=dict.fromkeys(UNITS,0))
        self.enterContext(patch.object(c.startup,'APPROVED_STOP_SHA256',self.d['stopSha256']))
        self.attach = self.enterContext(patch.object(c.supervisor,'attached'))
        self.post = self.enterContext(patch.object(c.alarm,'_post',return_value=True))
        self.enterContext(patch.dict(os.environ,dict(S1_SESSION=self.sid,S1_ROLE='meter',
            CLOUD_RUN_JOB='s1-meter-'+self.sid,CLOUD_RUN_TASK_INDEX='0',
            CLOUD_RUN_TASK_COUNT='1',CLOUD_RUN_TASK_ATTEMPT='0'),clear=True))
        self.time = self.enterContext(patch.object(c,'milliseconds',return_value=1100))
        self.key = self.enterContext(patch.object(c,'mounted_key',return_value='x'*24))

    def pin(self):
        self.raw = json.dumps(self.d).encode()
        self.enterContext(patch.object(c.activation,'APPROVED_CONTROLS_SHA256',c.activation.digest(self.raw)))

    def send(self):
        return c.signal(self.raw,self.stop,self.sample,1000)

    def response(self,name):
        response = Mock(status_code=200)
        response.json.return_value = dict(bucket=c.P+'-s1-'+self.sid,name=name,generation='1')
        self.attach.return_value.request.return_value = response
        return response

    def test_disabled_and_no_worker_authority(self):
        self.assertIsNone(c.activation.APPROVED_CONTROLS_SHA256)
        with self.assertRaises(ValueError):
            c.decision(json.dumps(self.d).encode(),self.stop)
        self.pin()
        with self.assertRaises(ValueError):
            c.activation.activate(self.raw)
        with self.assertRaises(ValueError):
            c.decision(self.raw,self.stop+b' ')
        original = self.d
        for change in (dict(seedApproved=True),dict(controlsApproved=1),dict(cleanupApproved=False),
                       dict(recoveryEmail=c.METER),dict(scope='S1-private'),dict(operationalProof={})):
            self.d = dict(original,**change)
            self.pin()
            with self.assertRaises(ValueError):
                self.send()
        self.attach.assert_not_called()

    def test_single_event_and_replay(self):
        self.pin()
        response = self.response('drill-used.json')
        receipt = self.send()
        self.assertEqual(receipt['triggerMs'],1000)
        self.assertNotIn('delivered',receipt)
        self.assertEqual(self.attach.return_value.request.call_args.kwargs['params']['ifGenerationMatch'],'0')
        response.status_code = 412
        with self.assertRaises(ValueError):
            self.send()
        self.key.assert_called_once()
        self.post.assert_called_once()

    def test_limits_and_expiry(self):
        for now in (999,11000,121000):
            with self.assertRaises(ValueError):
                c.measure(self.d,self.sample,1000,now)
        for field,value in [('priorPence',400),('cleanupPence',99)]:
            with self.assertRaises(ValueError):
                c.measure(dict(self.d,plan=dict(self.d['plan'],**{field:value})),self.sample,1000,1100)
        for field,value in [('databaseReads',1),('otherPence',50),('runCpuSeconds',59)]:
            plan = self.d['plan']
            with self.assertRaises(ValueError):
                c.measure(dict(self.d,plan=dict(plan,limits=dict(plan['limits'],**{field:value}))),
                          self.sample,1000,1100)
        self.pin()
        self.response('drill-used.json')
        self.time.side_effect = [1100,121000]
        with self.assertRaises(ValueError):
            self.send()
        self.key.assert_not_called()
        self.post.assert_not_called()

    def test_stop_after_expiry_separate_rescue(self):
        self.pin()
        self.time.return_value = 121000
        self.response('STOP')
        self.assertEqual(c.emergency_stop(self.raw,self.stop),'1')
        self.attach.assert_called_with(self.d['stopEmail'])
        with patch.object(c.startup,'recover') as rescue:
            c.recover(self.raw,self.stop,trigger=123)
            rescue.assert_called_once_with(self.attach.return_value,self.stop,trigger=123)
        self.attach.assert_called_with(self.d['recoveryEmail'])
        self.post.assert_not_called()

    def attempt(self):
        self.pin()
        self.receipt = self.response('submit-used.json')
        self.read = Mock(status_code=200)
        self.read.json.return_value = dict(self.fake.job,etag='exact')
        self.attach.return_value.request.side_effect = [self.receipt,self.read,Mock(status_code=412)]
        self.guard = Mock(return_value=dict(session=self.sid,stopAbsent=True,recoveryReady=True,
            cleanupReady=True,inventoryMatched=True,reservationCurrent=True,observedMs=1000,ownerMs=1000))
        self.dispatch = Mock()
        return lambda: c.consume_attempt(self.raw,self.stop,read_guard=self.guard,dispatch_once=self.dispatch)

    def test_ambiguous_dispatch_spent(self):
        run = self.attempt()
        self.dispatch.side_effect = TimeoutError()
        with self.assertRaises(TimeoutError):
            run()
        with self.assertRaises(ValueError):
            run()
        self.dispatch.assert_called_once_with(self.fake.name+':run',dict(etag='exact'),11000)
        self.attach.assert_called_with(account('s1-submit'))

    def test_loss_after_claim_or_changed_job(self):
        for failure in ('stopAbsent','recoveryReady','cleanupReady','reservationCurrent','inventoryMatched'):
            run = self.attempt()
            state = self.guard.return_value
            self.guard.side_effect = [state,state,dict(state,**{failure:False})]
            with self.assertRaises(ValueError):
                run()
            self.dispatch.assert_not_called()
        run = self.attempt()
        self.read.json.return_value['executionCount'] = 1
        with self.assertRaises(ValueError):
            run()
        self.dispatch.assert_not_called()

    def test_absolute_expiry_and_scan_count(self):
        run = self.attempt()
        self.time.side_effect = [1100,1100,1100,96000]
        with self.assertRaises(ValueError):
            run()
        self.dispatch.assert_not_called()
        self.time.side_effect = None
        for k,v in [('imageScans',2),('secretOperations',0),('registryGiBHours',0)]:
            self.d['plan']['limits'][k] = v
            run = self.attempt()
            with self.assertRaises(ValueError):
                run()
            self.dispatch.assert_not_called()
            self.d['plan']['limits'][k] = 1

    def test_mount_and_recovery(self):
        t = json.loads(self.stop)
        task = t['readbackTemplate']['template']
        self.assertEqual(task['timeout'],'15s')
        self.assertEqual(task['volumes'][0]['secret']['items'],[dict(version='1',path='key')])
        task['volumes'][0]['secret']['items'][0]['version']='latest'
        self.stop = json.dumps(t).encode()
        self.d['stopSha256'] = c.activation.digest(self.stop)
        self.pin()
        with patch.object(c.startup,'APPROVED_STOP_SHA256',self.d['stopSha256']):
            with self.assertRaises(ValueError):
                self.send()
        self.key.assert_not_called()


class Mount(TestCase):
    def test_exact_input(self):
        from unittest.mock import mock_open
        for data in (b'',b'x'*129,b'x'*24+b'\n',b'\xff'*24):
            with patch('builtins.open',mock_open(read_data=data)), self.assertRaises(ValueError):
                c.mounted_key()
        with patch('builtins.open',mock_open(read_data=b'x'*24)) as file:
            self.assertEqual(len(c.mounted_key()),24)
            file.assert_called_once_with('/var/run/s1-alarm/key','rb')
