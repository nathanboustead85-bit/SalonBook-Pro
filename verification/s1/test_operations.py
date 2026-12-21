import base64
import json
from datetime import datetime,timezone,timedelta
from types import SimpleNamespace
from unittest import TestCase
from unittest.mock import patch
import operations as op
import billing_delivery as delivery


class Billing(TestCase):
    def setUp(self):
        self.now=datetime(2026,12,2,tzinfo=timezone.utc)
        self.expected=dict(scope=op.P,onlyBillingPublisher=True,budgetScopeVerified=True,pullSourceVerified=True,
                           effectiveAccessReviewed=True,billingAgentMatched=True,
                           ownerOnlyConsumption=True,subscriptionControlRestricted=True,
                           policyStableThroughReceipt=True,
                           topic='projects/boustio-staging/topics/boustio-s1-budget',
                           subscriptionTopic='projects/boustio-staging/topics/boustio-s1-budget',
                           subscription='projects/boustio-staging/subscriptions/boustio-s1-budget-pull',
                           firstResourceAt=self.now-timedelta(hours=4),
                           billingAccountId='account',budgetId='budget',linkedAt=self.now-timedelta(hours=3))
        self.body=dict(budgetAmountType='SPECIFIED_AMOUNT',budgetAmount=10,costAmount=0,
                       currencyCode='GBP',costIntervalStart='2026-12-01T08:00:00Z')

    def verify(self):
        raw=base64.b64encode(json.dumps(self.body).encode()).decode()
        return delivery.check(dict(messageId='123',attributes=dict(schemaVersion='1.0',
            billingAccountId='account',budgetId='budget'),publishTime='2026-12-01T23:00:00Z',data=raw),self.expected,self.now)

    def test_zero_is_delivery_only(self):
        result=self.verify()
        self.assertTrue(result['periodicDelivery'])
        self.assertFalse(result['emailVerified'])
        self.assertEqual(result['thresholds'],[])

    def test_incomplete_isolation(self):
        for key in ('effectiveAccessReviewed','billingAgentMatched','ownerOnlyConsumption',
                    'subscriptionControlRestricted','policyStableThroughReceipt'):
            with self.subTest(key=key),patch.dict(self.expected,{key:False}),self.assertRaises(ValueError):
                self.verify()
        del self.expected['ownerOnlyConsumption']
        with self.assertRaises(ValueError):
            self.verify()

    def test_wrong_binding(self):
        for key in ('topic','subscriptionTopic','subscription'):
            with self.subTest(key=key),patch.dict(self.expected,{key:'different'}),self.assertRaises(ValueError):
                self.verify()

    def test_recent_message_cannot_extend_trial(self):
        self.expected['firstResourceAt']=self.now-timedelta(hours=24)
        with self.assertRaises(ValueError):
            self.verify()

    def test_trigger(self):
        self.body.update(alertThresholdExceeded=0.5)
        with self.assertRaises(ValueError):
            self.verify()
        self.body.update(costAmount=5)
        self.assertEqual(self.verify()['thresholds'],[('actual',500)])

    def test_untrusted_topic(self):
        self.expected['onlyBillingPublisher']=False
        with self.assertRaises(ValueError):
            self.verify()


class Connections(TestCase):
    def setUp(self):
        self.now=1800000000000
        self.session='123456abcdef'
        self.raw=b'simulation'
        self.d=dict(session=self.session,startMs=self.now,endMs=self.now+900000,
                    routineUpperPence=300,totalUpperPence=400,notificationReference='receipt',
                    notificationProof=dict(project=op.P,currency='GBP',budgetPence=1000,kind='actual',
                    thresholdPence=500,channelMatched=True,scopeMatched=True,eventRef='event',
                    receiptRef='receipt',eventMs=1000,receivedMs=2000))
        self.uid=op.ROOT+'/builds/12345678-abcd-abcd-abcd-123456789abc'
        self.sent=[]
        self.enterContext(patch.object(op,'milliseconds',lambda:self.now))
        self.enterContext(patch.object(op,'approved',return_value=None))

    def request(self,method,url,**opts):
        self.sent.append(opts)
        return SimpleNamespace(status_code=200,json=lambda:dict(bucket=op.P+'-s1-'+self.session,
            generation=str(len(self.sent)),name=opts['params']['name']))

    def test_manual_only(self):
        link=op.Publisher(self,self.raw,self.d,self.uid,'presence')
        link.send(self.now)
        with self.assertRaises(ValueError):
            link.send(self.now)
        self.now+=5000
        link.send(self.now)
        self.assertEqual([x['params']['ifGenerationMatch'] for x in self.sent],['0','1'])

    def test_monitoring_and_release_ceiling(self):
        sample={'executionUid':self.uid,'session':self.session,'continue':True,'inventoryMatched':True,
                'alertDeliveryVerified':True,'notificationRef':'receipt','observedMs':self.now,
                'billing':dict(scope=op.P,currency='GBP',postedPence=0,unpostedUpperPence=0,nextActionUpperPence=300,
                cleanupUpperPence=100,reviewedThroughPence=0,reviewReferences=[],telemetryVerified=True,
                billingAsOfUTC=datetime.fromtimestamp(self.now/1000,timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'))}
        link=op.Publisher(self,self.raw,self.d,self.uid,'telemetry')
        link.send(sample)
        self.assertNotIn('ownerAtMs',self.sent[0]['json'])
        self.now+=1000
        sample['observedMs']=self.now
        sample['billing']['nextActionUpperPence']=301
        with self.assertRaises(ValueError):
            link.send(sample)

    def test_lost_feed_cancels_bound_build(self):
        self.d['startMs']+=900000
        receipt=dict(name=self.uid,component='controller',decisionSha256=op.activation.digest(self.raw),
                     cancelApproved=True,session=self.session,
                     created=datetime.fromtimestamp(self.now/1000,timezone.utc).isoformat())
        with patch.object(op,'build_state',return_value='WORKING'),patch.object(op,'cancel_build') as stop:
            with self.assertRaises(TimeoutError):
                op.guard_build(self,receipt,lambda:(_ for _ in ()).throw(TimeoutError()),self.d,self.raw)
            stop.assert_called_once()


class CostScope(TestCase):
    def test_enabled_only_and_redaction(self):
        import account_scope as c
        def call(*args):
            if args[0]=='projects':
                return dict(projectId=c.P,projectNumber=c.N,lifecycleState='ACTIVE')
            if args[0]=='services':
                return [{'config':{'name':k+'.googleapis.com'}} for k in ('logging','serviceusage')]
            if args[0]=='logging':
                return [{'name':'private/buckets/_Default','retentionDays':30}]
            raise AssertionError()
        output=' '.join(c.inspect(call))
        self.assertIn('Unlisted pubsub',output)
        self.assertIn('retention days 30',output)
        self.assertNotIn('private',output)
        self.assertNotIn('Proposed notification names',output)
