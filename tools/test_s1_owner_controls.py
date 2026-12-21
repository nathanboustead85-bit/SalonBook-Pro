import unittest
import s1_owner_controls as s

class Check(unittest.TestCase):
    def setUp(self):
        self.calls=[]
        self.project=dict(projectId=s.P,projectNumber=s.NUMBER,lifecycleState='ACTIVE')
        self.services=['iam','cloudresourcemanager','serviceusage']
        self.policy=dict(etag='a',bindings=[dict(members=['serviceAccount:'+s.identity('observer')])])
        self.accounts=[]
    def read(self,*args):
        self.calls.append(args)
        if args[:2]==('projects','describe'): return self.project
        if args[0]=='services': return [dict(config=dict(name=k+'.googleapis.com')) for k in self.services]
        if args[:2]==('projects','get-iam-policy'): return self.policy
        if args[0]=='iam': return self.accounts
        if args[0]=='policy-intelligence':
            return dict(accessTuple=dict(principal=s.identity('observer'),permission=args[-1].split('=')[1],
                        fullResourceName=args[3]), overallAccessState='CAN_ACCESS',
                        allowPolicyExplanation=dict(allowAccessState='ALLOW_ACCESS_STATE_GRANTED'),
                        denyPolicyExplanation=dict(denyAccessState='DENY_ACCESS_STATE_NOT_DENIED'))
        self.fail()
    def test_absent(self):
        lines=s.inspect(self.read)
        self.assertIn('Build evaluation unavailable',lines)
        self.assertNotIn('@',str(lines))
        self.assertEqual(len(self.calls),5)
    def test_cost_hold(self):
        self.policy['auditConfigs']=[{}]
        self.assertIn('cost review',s.inspect(self.read)[-1])
        self.assertEqual(len(self.calls),3)
    def test_project(self):
        self.project['projectId']='different'
        with self.assertRaises(ValueError): s.inspect(self.read)
        self.assertEqual(len(self.calls),1)
    def test_scope(self):
        self.accounts=[dict(email=s.identity('observer'),projectId=s.P)]
        self.services+=['cloudbuild','policytroubleshooter']
        lines=s.inspect(self.read)
        self.assertIn('Observer cloudbuild.builds.update allowed',lines)
        self.assertIn('Observer cloudbuild.builds.create allowed',lines)
        self.assertTrue(lines[-1].startswith('HOLD'))
        self.assertEqual(s.build_access(lambda *args:{},'cloudbuild.builds.update'),'unknown')
