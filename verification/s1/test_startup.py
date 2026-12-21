"""Synthetic Cloud Run v2 records, no external transport or credentials."""
import json
from datetime import datetime,timezone
from types import SimpleNamespace
from unittest import TestCase
from unittest.mock import patch
import startup as s
from expenditure import MICRO,UNITS


class Startup(TestCase):
    def setUp(self):
        sid='abcdef123456'
        key='s1-meter-'+sid
        profile=s.support_profiles(sid,'a'*64)[key]
        self.name=s.ROOT+'/jobs/'+key
        self.path=self.name+'/executions/'+key+'-abcde'
        self.job=dict(profile,uid='fixture-job',generation='1',name=self.name)
        self.record=dict(name=self.name,session=sid,scope='S1-controls-only',imageDigest='a'*64,
                         jobUid='fixture-job',generation='1',creator='test-operator',
                         cancelApproved=True,exclusiveSubmissionVerified=True,
                         readbackTemplate=profile['template'],emptyBeforeSubmission=True)
        s.check_empty(self.record,self.job)
        self.raw=json.dumps(self.record).encode()
        self.execution=dict(name=self.path,uid='fixture-execution',taskCount=1,
                            creator='test-operator',labels=profile['labels'],etag='e1',
                            template=profile['template']['template'])
        self.now=0
        self.posts=0
        self.delay=2
        self.lost=False
        self.drain=True

    def sleep(self,n):
        self.now+=n

    def request(self,method,url,**opts):
        self.assertFalse(opts['allow_redirects'])
        self.assertEqual(opts['timeout'],2)
        if method=='POST':
            self.assertEqual(url,s.RUN+self.path+':cancel')
            self.assertEqual(opts['json'],{'etag':'e1'})
            self.posts+=1
            if self.drain:
                self.execution.update(completionTime='done',cancelledCount=1)
            if self.lost:
                raise TimeoutError()
            return SimpleNamespace(status_code=200)
        self.assertEqual(method,'GET')
        if self.now>=self.delay:
            self.job.setdefault('executionCount',1)
            self.job.setdefault('latestCreatedExecution',dict(name=self.path))
        row={s.RUN+self.name:self.job,s.RUN+self.path:self.execution}[url]
        return SimpleNamespace(status_code=200,json=lambda:row)

    def recover(self):
        with patch.object(s,'APPROVED_STOP_SHA256',s.digest(self.raw)):
            return s.recover(self,self.raw,trigger=0,clock=lambda:self.now,sleep=self.sleep)

    def test_inert_without_pin(self):
        with self.assertRaises(ValueError):
            s.recover(self,self.raw,trigger=0,clock=lambda:self.now)
        self.assertEqual(self.posts,0)

    def test_lost_submission_and_cancel_replies(self):
        self.lost=True
        result=self.recover()
        self.assertEqual(result,dict(terminal=True,uid='fixture-execution',execution=self.path,cancelRequested=True))
        self.assertEqual((self.now,self.posts),(3,1))

    def test_late_or_unseen_submission_never_counts_as_absence(self):
        self.delay=30
        with self.assertRaises(TimeoutError):
            self.recover()
        self.assertEqual(self.posts,0)

    def test_late_observer_does_not_restart_the_deadline(self):
        self.now=29
        self.delay=30
        with self.assertRaises(TimeoutError):
            self.recover()
        self.assertEqual(self.now,30)
        self.assertEqual(self.posts,0)

    def test_cancel_without_drain(self):
        self.drain=False
        self.lost=True
        with self.assertRaises(TimeoutError):
            self.recover()
        self.assertEqual((self.now,self.posts),(30,1))

    def test_finished_target_is_only_observed(self):
        self.execution.update(completionTime='done')
        self.assertFalse(self.recover()['cancelRequested'])
        self.assertEqual(self.posts,0)

    def test_reject_drift_before_post(self):
        self.delay=0
        for target,change in [(self.job,dict(uid='different')),(self.job,dict(generation='2')),
                              (self.job,dict(executionCount=2)),
                              (self.job,dict(latestCreatedExecution=dict(name=self.path+'/other'))),
                              (self.execution,dict(creator='other')),(self.execution,dict(template={})),
                              (self.execution,dict(labels={'s1':'other','purpose':'meter'}))]:
            with self.subTest(change=change),patch.dict(target,change),self.assertRaises(ValueError):
                self.recover()
        self.assertEqual(self.posts,0)
        with self.assertRaises(ValueError):
            s.check_empty(self.record,self.job)

    def test_first_upload_reserves_all_costs(self):
        now=datetime(2026,12,21,tzinfo=timezone.utc)
        rates=dict.fromkeys(UNITS,MICRO)
        limits=dict.fromkeys(UNITS,1)
        prior=400-len(UNITS)
        plan=dict(limits=limits,microPence=rates,priorPence=prior,cleanupPence=100,alarmPence=1)
        billing=dict(scope='boustio-staging',currency='GBP',postedPence=0,unpostedUpperPence=prior,
                     nextActionUpperPence=len(UNITS),cleanupUpperPence=100,reviewedThroughPence=0,
                     reviewReferences=[],telemetryVerified=True,billingAsOfUTC='2026-12-21T00:00:00Z')
        self.assertEqual(s.reserve(plan,billing,now),500)
        for change in (dict(postedPence=1),dict(telemetryVerified=False),dict(nextActionUpperPence=1),
                       dict(cleanupUpperPence=99),dict(unpostedUpperPence=prior-1)):
            with self.assertRaises(ValueError):
                s.reserve(plan,dict(billing,**change),now)
        for unit in ('registryGiBHours','imageScans'):
            with patch.dict(limits,{unit:0}),self.assertRaises(ValueError):
                s.reserve(plan,billing,now)
