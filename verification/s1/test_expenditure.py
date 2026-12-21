from datetime import datetime, timezone
from unittest import TestCase
from unittest.mock import patch
from types import SimpleNamespace

import activation
import operations
from expenditure import MICRO, UNITS, Stream, pence


class Exposure(TestCase):
    def setUp(self):
        self.now = 1800000000000
        self.plan = dict(priorPence=10,cleanupPence=100,alarmPence=20,
                         limits={k:2 for k in UNITS},microPence={k:MICRO for k in UNITS})
        self.proof = dict(kind='independent-usage-alarm',session='abcdef123456',
            sourceSha256='a'*64,g7BillingReceiptPending=True,ownerAcknowledged=True,
            independentOrigin=True,channelMatched=True,budgetSettingsUnchanged=True,
            singleUseVerified=True,liveDrillVerified=True,releaseSpecificApproval=True,
            tariffAndLimitsVerified=True,independentCostSource=True,
            eventMs=self.now-5000,receivedMs=self.now-4000,armedMs=self.now-3000,
            plan=self.plan,eventRef='event',receiptRef='receipt',observerRef='observer',
            meterRef='meter',feedLossStopRef='loss',recoveryRef='recovery',prearmedBuildRef='prearm')
        self.d = dict(project='boustio-staging',scope='S1-private',session=self.proof['session'],
            sourceSha256='a'*64,notificationReference='receipt',startMs=self.now,endMs=self.now+900000,
            routineUpperPence=50,totalUpperPence=150,operationalProof=self.proof)
        self.totals = {k:0 for k in UNITS}
        self.totals['buildMinutes']=1
        self.b = dict(scope=self.d['project'],currency='GBP',postedPence=10,unpostedUpperPence=1,
            nextActionUpperPence=33,cleanupUpperPence=100,reviewedThroughPence=0,reviewReferences=[],
            telemetryVerified=True,billingAsOfUTC=datetime.fromtimestamp(
                self.now/1000,timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'))
        self.sample = dict(executionUid='job',session=self.d['session'],observedMs=self.now,
            inventoryMatched=True,alertDeliveryVerified=True,billing=self.b,notificationRef='receipt',
            usage=dict(measuredMs=self.now,observerRef='observer',meterRef='meter',totals=self.totals))
        self.sample['continue']=True

    def check(self,stream=None):
        operations.check_sample(self.sample,self.d,'job',self.now,stream or Stream())

    def test_review_assembly_only(self):
        d=self.d
        d.update(region='europe-west2',database='boustio-synthetic',governance='R1',
                 controllerEmail='s1-controller@boustio-staging.iam.gserviceaccount.com',
                 externalReviewer='none-known',independentApproval=False,residualRiskAccepted=True,
                 deploymentApproved=True,stopVerified=True,billingVerified=True,effectivePolicyReviewed=True,
                 cleanupApproved=True,seedApproved=True,externalRequirementsMet=True,
                 syntheticWritesApproved=False,cidr='10.240.0.0/26',
                 toolingSha256=activation.digest(activation.archive(activation.code())))
        for k in activation.REFS:
            d.setdefault(k,'test-'+k)
        d['sourceSha256']=self.proof['sourceSha256']=activation.digest(activation.review_zip())
        with self.assertRaises(ValueError):
            activation.validate(d,self.now)
        d['billingSequence']='S1-B1'
        from session_source import bind
        disabled, planner=bind(d['session'])
        d['fixturePlanSha256']=activation.digest(planner)
        with self.assertRaises(ValueError):
            activation.validate(d,self.now)  # old fixed-identity package
        d['sourceSha256']=self.proof['sourceSha256']=activation.digest(disabled)
        with self.assertRaises(ValueError):
            activation.validate(dict(d,fixturePlanSha256='0'*64),self.now)
        self.assertNotIn('job',activation.validate(d,self.now))
        from temporary_host import IDENTITY, OBSERVER, METER
        hosted=dict(d,controllerHost='temporary-job',controllerEmail=IDENTITY,temporaryHostApproved=True,
                    observerEmail=OBSERVER,meterEmail=METER)
        activation.validate(hosted,self.now)
        for swap in (dict(observerEmail=IDENTITY),dict(meterEmail=OBSERVER),dict(observerEmail=METER)):
            with self.assertRaises(ValueError):
                activation.validate(dict(hosted,**swap),self.now)
        for invalid in ('', 'S1-B2'):
            with self.assertRaises(ValueError):
                activation.validate(dict(d,billingSequence=invalid),self.now)
        without_proof=dict(d)
        del without_proof['operationalProof']
        with self.assertRaises(ValueError):
            activation.validate(without_proof,self.now)
        from supervisor import notification
        with self.assertRaises((KeyError,ValueError)):
            notification(self.proof)
        for key in ('stopVerified','billingVerified','effectivePolicyReviewed','cleanupApproved'):
            with self.assertRaises(ValueError):
                activation.validate(dict(d,**{key:False}),self.now)

    def test_no_permit(self):
        self.check()
        self.assertIsNone(activation.APPROVED_RECORD_SHA256)
        with self.assertRaises(ValueError):
            activation.activate(b'{}')

    def test_old_channel_cannot_masquerade(self):
        for changes in [dict(kind='actual'),dict(liveDrillVerified=False),dict(releaseSpecificApproval=False),
                        dict(g7BillingReceiptPending=False),dict(receivedMs=self.now+1),
                        dict(independentOrigin=False),dict(singleUseVerified=False),
                        dict(receiptRef='event'),dict(session='other')]:
            with patch.dict(self.proof,changes),self.assertRaises(ValueError):
                self.check()
        with patch.dict(self.d,notificationProof={}),self.assertRaises(ValueError):
            self.check()

    def test_round_up_and_missing_meter(self):
        self.plan['microPence']['buildMinutes']=1
        self.assertEqual(pence(self.plan,self.totals),1)
        del self.totals['logMiB']
        with self.assertRaises(ValueError):
            self.check()

    def test_no_discount_for_lag(self):
        for k in ['nextActionUpperPence','cleanupUpperPence','unpostedUpperPence']:
            with patch.dict(self.b,{k:self.b[k]-1}),self.assertRaises(ValueError):
                self.check()
        with patch.dict(self.plan,cleanupPence=99),self.assertRaises(ValueError):
            self.check()

    def test_hard_stops(self):
        for value in [True,3,-1,0.5]:
            with patch.dict(self.totals,requests=value),self.assertRaises(ValueError):
                self.check()
        with patch.dict(self.plan,alarmPence=1),self.assertRaises(ValueError):
            self.check()

    def test_stale_source_despite_new_wrapper(self):
        self.now+=10000
        self.sample['observedMs']=self.now
        with self.assertRaises(ValueError):
            self.check()

    def test_regression_latches(self):
        stream=Stream()
        self.check(stream)
        self.totals['buildMinutes']=0
        self.b['nextActionUpperPence']=34
        with self.assertRaises(ValueError):
            self.check(stream)
        self.totals['buildMinutes']=1
        with self.assertRaises(ValueError):
            self.check(stream)

    def test_transport_preserves_usage(self):
        with patch.object(operations,'approved'),patch.object(operations,'milliseconds',return_value=self.now):
            link=operations.Publisher(self,b'fixture',self.d,'job','telemetry')
            link.send(self.sample)

    def request(self,method,url,**opts):
        self.assertEqual(opts['json']['usage'],self.sample['usage'])
        return SimpleNamespace(status_code=200,json=lambda:dict(bucket='boustio-staging-s1-abcdef123456',
                                                                name='telemetry.json',generation='1'))

    def test_alarm_requests_build_stop(self):
        name=operations.ROOT+'/builds/12345678-abcd-abcd-abcd-123456789abc'
        self.sample['executionUid']=name
        self.d['startMs']+=60000
        self.plan['alarmPence']=1
        receipt=dict(name=name,component='caller',decisionSha256=activation.digest(b'simulation'),
                     cancelApproved=True,session=self.d['session'],
                     created=datetime.fromtimestamp(self.now/1000,timezone.utc).isoformat())
        with patch.object(operations,'approved'),patch.object(operations,'milliseconds',return_value=self.now), \
             patch.object(operations,'build_state',return_value='WORKING'), \
             patch.object(operations,'cancel_build') as stop:
            with self.assertRaises(ValueError):
                operations.guard_build(self,receipt,lambda:({},self.sample),self.d,b'simulation')
            stop.assert_called_once()

    def test_registered_build_feed_before_worker(self):
        from temporary_host import Feed
        objects={}
        def request(method,url,**opts):
            self.assertFalse(opts['allow_redirects'])
            if method=='POST':
                key=opts['params']['name']
                self.assertEqual(opts['params']['ifGenerationMatch'],'0')
                objects[key]=opts['json']
                return SimpleNamespace(status_code=200,json=lambda:dict(
                    bucket=operations.P+'-s1-'+self.d['session'],name=key,generation='1'))
            key=url.rsplit('/',1)[1]
            return SimpleNamespace(status_code=200 if key in objects else 404,
                                   content=b'item',json=lambda:objects[key])
        client=SimpleNamespace(request=request)
        name=operations.ROOT+'/builds/12345678-abcd-abcd-abcd-123456789abc'
        self.sample['executionUid']=name
        self.d.update(startMs=self.now+60000,billingSequence='S1-B1')
        receipt=dict(name=name,component='caller',decisionSha256=activation.digest(b'simulation'),
                     cancelApproved=True,session=self.d['session'],
                     created=datetime.fromtimestamp(self.now/1000,timezone.utc).isoformat())
        def publisher(channel,uid=name,record=receipt):
            return operations.Publisher(client,b'simulation',self.d,uid,channel,build_receipt=record)
        feed=Feed(client,self.sample)
        def pair():
            result=feed.read('presence.json',build=True),feed.read('telemetry.json',build=True)
            feed.read('STOP')
            return result
        with patch.object(operations,'approved'),patch.object(operations,'milliseconds',return_value=self.now), \
             patch.object(operations,'build_state',return_value='SUCCESS'), \
             patch.object(operations,'cancel_build') as stop:
            with self.assertRaises(ValueError):
                publisher('presence','worker',None).send(self.now)
            with self.assertRaises(ValueError):
                publisher('presence','wrong')
            with self.assertRaises(ValueError):
                publisher('presence',record=dict(receipt,session='other'))
            with self.assertRaises(ValueError):
                publisher('presence').send(self.now-1)
            with self.assertRaises(ValueError):
                publisher('telemetry').send(dict(self.sample,usage=dict(self.sample['usage'],measuredMs=self.now-1)))
            publisher('presence').send(self.now)
            publisher('telemetry').send(self.sample)
            self.assertNotIn('presence.json',objects)
            self.assertEqual(operations.guard_build(client,receipt,pair,self.d,b'simulation'),'SUCCESS')
            stop.assert_not_called()
            objects['STOP']={}
            with self.assertRaises(ValueError):
                operations.guard_build(client,receipt,pair,self.d,b'simulation')
            stop.assert_called_once()

    def alarm_setup(self):
        import alarm
        import json
        import os
        self.d.update(billingSequence='S1-B1', controllerHost='temporary-job',
                      meterEmail=alarm.METER, observerEmail=alarm.OBSERVER,
                      controllerEmail=alarm.IDENTITY,
                      stopPublisherEmail='s1-stop@boustio-staging.iam.gserviceaccount.com')
        self.objects = {}
        self.writes = []
        def request(method,url,**kw):
            self.assertFalse(kw['allow_redirects'])
            if method == 'GET':
                name = url.rsplit('/',1)[1]
                return SimpleNamespace(status_code=200 if name in self.objects else 404,
                                       content=b'item',json=lambda:self.objects[name])
            params = kw['params']
            name = params['name']
            self.assertEqual(method,'POST')
            self.writes.append((name,params['ifGenerationMatch']))
            self.objects[name] = kw['json']
            return SimpleNamespace(status_code=200,json=lambda:dict(
                bucket='boustio-staging-s1-'+self.d['session'],name=name,generation=str(len(self.writes))))
        self.client = SimpleNamespace(request=request)
        self.enterContext(patch.dict(os.environ, S1_SESSION=self.d['session'],S1_ROLE='meter',
            CLOUD_RUN_JOB='s1-meter-'+self.d['session'],CLOUD_RUN_TASK_INDEX='0',
            CLOUD_RUN_TASK_COUNT='1',CLOUD_RUN_TASK_ATTEMPT='0'))
        self.enterContext(patch.object(operations,'milliseconds',return_value=self.now))
        self.alarm_clock=self.enterContext(patch.object(alarm,'milliseconds',return_value=self.now))
        self.enterContext(patch.object(operations,'approved'))
        self.auth = self.enterContext(patch.object(alarm.supervisor,'attached',return_value=self.client))
        self.key = 'test'*8
        return json.dumps(self.d).encode()

    def test_meter_holds_before_identity_without_approval(self):
        import alarm
        with patch.object(alarm.supervisor,'attached') as auth:
            for action in (alarm.emergency_stop,lambda raw:alarm.Meter(raw,'job','t'*32)):
                with self.assertRaises(ValueError):
                    action(b'{}')
            auth.assert_not_called()

    def test_meter_trip_while_ilert_stalls_stops_worker(self):
        import alarm
        import threading
        import test_controls
        from temporary_host import Feed
        worker = test_controls.Controls()
        worker.setUp()
        self.addCleanup(worker.doCleanups)
        self.d['session']=self.proof['session']=self.sample['session']=test_controls.SID
        self.sample['executionUid']='exec'
        raw=self.alarm_setup()
        meter=alarm.Meter(raw,'exec',self.key)
        self.auth.assert_called_once_with(alarm.METER)
        release=threading.Event()
        entered=threading.Event()
        def stall(*args):
            entered.set()
            release.wait(4)
            raise TimeoutError()
        with patch.object(alarm,'_post',side_effect=stall) as post:
            try:
                meter.poll(lambda:self.sample)
                post.assert_not_called()
                self.totals.update({k:2 for k in list(UNITS)[:10]})
                self.assertEqual(pence(self.plan,self.totals), self.plan['alarmPence'])
                self.sample['usage']['measuredMs']+=1
                self.sample['observedMs']+=1
                operations.milliseconds.return_value+=1
                self.alarm_clock.return_value+=1
                with self.assertRaises(ValueError):
                    meter.poll(lambda:self.sample)
                self.assertTrue(entered.wait(1))
                self.assertEqual(self.writes,[('telemetry.json','0'),('telemetry.json','1')])
                self.assertTrue(meter.stop_written)
                with self.assertRaises(ValueError):
                    meter.poll(lambda:self.fail('latched'))
                with self.assertRaises(ValueError):
                    worker.w.supervise(Feed(self.client,worker.w.r,self.d))
                self.assertTrue(worker.w.confirmed)
                self.assertFalse(worker.live)
                self.assertTrue(meter.sender.is_alive())
            finally:
                release.set()
                if meter.sender:
                    meter.sender.join(2)
            post.assert_called_once()
            self.assertFalse(meter.queued)

    def test_build_feed_loss_triggers_exact_cancel(self):
        import alarm
        import test_supervisor
        from temporary_host import Feed
        # Registered build must predate the real rescue clock.
        self.now=1767312000000
        self.proof["armedMs"]=self.now-3000
        build=test_supervisor.Supervisor()
        build.setUp()
        self.d["startMs"]=self.now+60000
        raw=self.alarm_setup()
        receipt=dict(build.receipt, component='caller', decisionSha256=activation.digest(raw),
                     session=self.d['session'],created=datetime.fromtimestamp(self.now/1000,timezone.utc).isoformat())
        build.receipt=receipt
        meter=alarm.Meter(raw,build.name,self.key,build_receipt=receipt)
        with patch.object(alarm,'_post',return_value=True):
            with self.assertRaises(TimeoutError):
                meter.poll(lambda:(_ for _ in ()).throw(TimeoutError()))
            meter.sender.join(1)
        self.assertTrue(meter.queued)
        feed=Feed(self.client,dict(session=self.d['session'],executionUid=build.name))
        with self.assertRaises(ValueError):
            operations.guard_build(build.client,receipt,lambda:({},feed.read('telemetry.json',build=True)),
                                   self.d,raw,lambda:build.now,build.sleep)
        self.assertEqual((build.posts,build.state),(1,'CANCELLED'))

    def test_session_stop_scope(self):
        import alarm
        import json
        from temporary_host import Feed
        raw=self.alarm_setup()
        for email in (alarm.METER,alarm.OBSERVER,alarm.IDENTITY,'other@example.org'):
            with self.assertRaises(ValueError):
                alarm.emergency_stop(json.dumps(dict(self.d,stopPublisherEmail=email)).encode())
        self.auth.assert_not_called()
        self.assertEqual(alarm.emergency_stop(raw),'1')
        self.auth.assert_called_once_with(self.d['stopPublisherEmail'])
        self.assertEqual(self.writes,[('STOP','0')])
        with self.assertRaises(ValueError):
            Feed(self.client,self.sample).read('STOP')

    def test_alarm_is_send_only_and_no_redirect(self):
        import alarm
        import json
        with patch.object(alarm.http.client,'HTTPSConnection') as http:
            conn=http.return_value
            conn.getresponse.return_value.status=307
            self.assertFalse(alarm._post('t'*32,'s1-test'))
            http.assert_called_once_with('api.ilert.com',timeout=4)
            conn.request.assert_called_once()
            self.assertEqual(conn.request.call_args.args,('POST','/api/events'))
            data=json.loads(conn.request.call_args.kwargs['body'])
            self.assertEqual((data['eventType'],data['priority']),('ALERT','HIGH'))
            self.assertNotIn('boustio-staging',str(data))
            conn.close.assert_called_once()

    def test_meter_expiry_and_lost_stop_response(self):
        import alarm
        raw=self.alarm_setup()
        meter=alarm.Meter(raw,'job',self.key)
        self.alarm_clock.return_value=self.d['endMs']
        with patch.object(self.client,'request',side_effect=TimeoutError()) as write, \
             patch.object(alarm,'_post',return_value=True) as post:
            with self.assertRaises(TimeoutError):
                meter.poll(lambda:self.fail('expired read'))
            meter.sender.join(1)
            with self.assertRaises(ValueError):
                meter.poll(lambda:self.fail('resumed'))
            write.assert_called_once()
            post.assert_called_once()
            self.assertFalse(meter.stop_written)
            self.assertTrue(meter.stopped)

    def test_unavailable_identity_or_retried_task_stays_closed(self):
        import alarm
        import os
        raw=self.alarm_setup()
        with patch.dict(os.environ,CLOUD_RUN_TASK_ATTEMPT='1'),self.assertRaises(ValueError):
            alarm.Meter(raw,'job',self.key)
        self.auth.assert_not_called()
        self.auth.side_effect=PermissionError()
        with self.assertRaises(PermissionError):
            alarm.emergency_stop(raw)
        self.assertEqual(self.writes,[])
