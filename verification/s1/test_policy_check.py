from unittest import TestCase
import policy_check as p


class Policy(TestCase):
    def setUp(self):
        self.enabled=True
        self.calls=0
        self.mode='normal'
        self.policy=dict(version=3,etag='private',bindings=[dict(role='roles/example',members=['user:private'])])

    def call(self,*args):
        if args[0]=='services':
            names=['iam','cloudresourcemanager']+(['policytroubleshooter'] if self.enabled else [])
            return [{'config':{'name':n+'.googleapis.com'}} for n in names]
        if args[:2]==('projects','describe'):
            return dict(projectId=p.P,projectNumber=p.NUMBER,lifecycleState='ACTIVE')
        if args[0]=='projects':
            return self.policy
        if args[0]=='iam':
            return dict(name='roles/example',stage='GA',includedPermissions=[p.AUTH[0]])
        self.assertEqual(args[:3],('policy-intelligence','troubleshoot-policy','iam'))
        self.calls+=1
        if self.mode=='timeout':
            raise TimeoutError()
        target=args[3]
        email=args[4].split('=')[1]
        perm=args[5].split('=')[1]
        db='auth' if len(args)==6 else target.split('/')[-1]
        yes=next(allowed for role,scope,k,allowed in p.matrix()
                 if p.account(role)==email and db==scope and perm==k)
        if self.mode=='extra' and db=='(default)':
            yes=True
        return dict(accessTuple=dict(principal=email,permission=perm,fullResourceName=target),
           overallAccessState='CAN_ACCESS' if yes else 'CANNOT_ACCESS',
           allowPolicyExplanation=dict(allowAccessState='ALLOW_ACCESS_STATE_'+('GRANTED' if yes else 'NOT_GRANTED')),
           denyPolicyExplanation=dict(denyAccessState='DENY_ACCESS_STATE_UNKNOWN_INFO' if self.mode=='unknown' else 'DENY_ACCESS_STATE_NOT_DENIED'))

    def test_all(self):
        output=' '.join(p.inspect(self.call))
        self.assertIn('matched 39/39',output)
        self.assertNotIn('private',output)
        self.assertEqual(self.calls,39)

    def test_absent(self):
        self.enabled=False
        self.assertIn('UNKNOWN',' '.join(p.inspect(self.call)))
        self.assertEqual(self.calls,0)

    def test_excess(self):
        self.mode='extra'
        self.assertIn('mismatches 15',' '.join(p.inspect(self.call)))

    def test_incomplete(self):
        for self.mode in ['timeout','unknown']:
            self.assertIn('unknown 39',' '.join(p.inspect(self.call)))

    def test_selected(self):
        rows=[dict(role='roles/example',members=['serviceAccount:'+p.account(p.ROLES[2])])]
        self.assertIn('direct selected match',p.direct(self.call,rows)[2])
