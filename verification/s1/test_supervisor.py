from unittest import TestCase
from types import SimpleNamespace
import supervisor as s


class Supervisor(TestCase):
    def setUp(self):
        self.name=s.ROOT+'/builds/'+'a'*8+'-1234-1234-1234-'+'b'*12
        self.receipt=dict(name=self.name,created='2026-01-01T00:00:00Z',cancelApproved=True)
        self.builder=s.BUILDER
        self.state='WORKING'
        self.drain=True
        self.now=0
        self.posts=0
        self.client=s.Restricted(self)

    def request(self,method,url,**kw):
        self.assertEqual(kw['timeout'],2)
        self.assertFalse(kw['allow_redirects'])
        if method=='POST':
            self.assertEqual(url,s.ENDPOINT+self.name+':cancel')
            self.posts+=1
            if self.drain:
                self.state='CANCELLED'
            if getattr(self,'lost_reply',False):
                raise TimeoutError()
        elif self.posts and getattr(self,'lost_reads',0):
            self.lost_reads-=1
            raise ConnectionError()
        return SimpleNamespace(status_code=200,json=lambda:dict(name=self.name,id=self.name.split('/')[-1],
            serviceAccount=self.builder,projectId=s.P,createTime=self.receipt['created'],status=self.state))

    def sleep(self,n):
        self.now+=n

    def stop(self):
        return s.cancel_build(self.client,self.receipt,lambda:self.now,self.sleep,trigger=0)

    def test_stop_and_confirm(self):
        self.assertEqual(self.stop(),'CANCELLED')
        self.assertEqual(self.stop(),'CANCELLED')
        self.assertEqual(self.posts,1)

    def test_late_build_stop_cancels_without_certifying(self):
        self.now=31
        with self.assertRaises(TimeoutError):
            self.stop()
        self.assertEqual(self.posts,1)
        with self.assertRaises(TimeoutError):
            self.stop()
        self.assertEqual(self.posts,1)

    def test_just_in_time_readback(self):
        self.now=29
        self.assertEqual(self.stop(),'CANCELLED')
        self.assertEqual(self.now,30)

    def test_lost_cancel_reply_then_readback(self):
        self.lost_reply=True
        self.lost_reads=1
        self.assertEqual(self.stop(),'CANCELLED')
        self.assertEqual((self.posts,self.now),(1,2))

    def test_lost_reply_needs_terminal_evidence(self):
        self.lost_reply=True
        self.drain=False
        with self.assertRaisesRegex(TimeoutError,'drain unverified'):
            self.stop()
        self.assertEqual((self.posts,self.now),(1,30))

    def test_lost_reads_are_bounded(self):
        self.lost_reads=100
        with self.assertRaisesRegex(TimeoutError,'drain unverified'):
            self.stop()
        self.assertEqual((self.posts,self.now),(1,30))

    def test_never_cancel_wrong_identity(self):
        self.builder='other'
        with self.assertRaises(ValueError):
            self.stop()
        self.assertEqual(self.posts,0)

    def test_no_terminal_evidence(self):
        self.drain=False
        with self.assertRaises(TimeoutError):
            self.stop()
        self.assertEqual(self.posts,1)

    def test_unapproved_or_other_region(self):
        for patch in [dict(cancelApproved=False),dict(name=self.name.replace('europe-west2','us-central1'))]:
            with self.assertRaises(ValueError):
                s.cancel_build(self.client,dict(self.receipt,**patch),trigger=0)
        self.assertEqual(self.posts,0)

    def test_transport_scope(self):
        with self.assertRaises(ValueError):
            self.client.request('GET','https://example.org/',timeout=2,allow_redirects=False)

    def test_alert_evidence(self):
        proof=dict(project=s.P,currency='GBP',budgetPence=1000,kind='forecast',thresholdPence=800,
                   eventRef='event',receiptRef='receipt',channelMatched=True,scopeMatched=True,
                   eventMs=1000,receivedMs=2000)
        s.notification(proof)
        for patch in [dict(scopeMatched=False),dict(project='other'),dict(receiptRef='event'),
                      dict(kind='actual'),dict(channelMatched=False),dict(receivedMs=999)]:
            with self.assertRaises(ValueError):
                s.notification(dict(proof,**patch))
