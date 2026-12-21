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
        t['readbackTemplate']['template']['timeout'] = '60s'
        self.stop = json.dumps(t).encode()
        self.sid = t['session']
        plan = dict(limits=dict(dict.fromkeys(UNITS,0), runCpuSeconds=60,
            runMemoryGiBSeconds=30, monitorOperations=1, storageOperations=1, imageScans=1),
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
        self.key = Mock(return_value='x'*24)

    def pin(self):
        self.raw = json.dumps(self.d).encode()
        self.enterContext(patch.object(c.activation,'APPROVED_CONTROLS_SHA256',c.activation.digest(self.raw)))

    def send(self):
        return c.signal(self.raw,self.stop,self.sample,1000,self.key)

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
