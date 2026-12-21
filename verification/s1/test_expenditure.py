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
