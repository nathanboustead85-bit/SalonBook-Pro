from unittest import TestCase
from types import SimpleNamespace
from temporary_host import Feed, IDENTITY, job
from infra import account


class Host(TestCase):
    def setUp(self):
        self.sid='abcdef123456'
        self.data={'session':self.sid,'executionUid':'worker','continue':True,'ownerAtMs':100}
        self.feed=Feed(self,self.data)
        self.claimed=False
        self.stop=404

    def request(self,method,url,**opts):
        self.assertFalse(opts['allow_redirects'])
        if method=='POST':
            self.assertEqual(opts['params']['ifGenerationMatch'],'0')
            status=412 if self.claimed else 200
            self.claimed=True
            data=dict(name='controller-used.json',bucket=self.feed.bucket,generation='7')
        else:
            status=self.stop if url.endswith('/STOP') else 200
            data=dict(self.data)
            if url.endswith('telemetry.json'):
                data['ownerAtMs']=999
        return SimpleNamespace(status_code=status,json=lambda:data,content=b'{}')

    def test_durable_exclusion(self):
        self.feed.claim()
        with self.assertRaises(ValueError):
            Feed(self,self.data).claim()

    def test_presence(self):
        self.assertEqual(self.feed()['ownerAtMs'],100)
        self.data['ownerAtMs']=99
        with self.assertRaises(ValueError):
            self.feed()

    def test_stop_and_unreadable_stop(self):
        for self.stop in (200,403,500):
            with self.assertRaises(ValueError):
                self.feed()

    def test_wrong_execution(self):
        self.data['executionUid']='different'
        with self.assertRaises(ValueError):
            self.feed()

    def test_isolated_job(self):
        t=job(self.sid,'a'*64)['template']
        self.assertEqual((t['taskCount'],t['parallelism']),(1,1))
        c=t['template']
        self.assertEqual((c['serviceAccount'],c['maxRetries'],c['timeout']),(IDENTITY,0,'1200s'))
        self.assertNotEqual(IDENTITY,account('s1-caller'))
        self.assertFalse({'vpcAccess','volumes'} & c.keys())
        with self.assertRaises(ValueError):
            job(self.sid,'0'*64)

    def test_separate_prebuilt_profiles(self):
        from temporary_host import support_profiles, OBSERVER, METER
        profiles=support_profiles(self.sid,'a'*64)
        self.assertEqual(len({IDENTITY,OBSERVER,METER,account('s1-caller')}),4)
        for role,email,limit in [('observer',OBSERVER,'3600s'),('meter',METER,'4500s')]:
            spec=profiles['s1-'+role+'-'+self.sid]
            task=spec['template']['template']
            self.assertEqual(spec['labels']['purpose'],role)
            self.assertEqual((task['serviceAccount'],task['timeout'],task['maxRetries']),(email,limit,0))
            self.assertEqual((spec['template']['taskCount'],spec['template']['parallelism']),(1,1))
            self.assertFalse({'vpcAccess','volumes'} & task.keys())
            container,=task['containers']
            self.assertEqual(container['image'],job(self.sid,'a'*64)['template']['template']['containers'][0]['image'])
            self.assertEqual({e['name']:e['value'] for e in container['env']},
                             {'S1_SESSION':self.sid,'S1_ROLE':role})
