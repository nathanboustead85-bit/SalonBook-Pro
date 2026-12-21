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

    def test_scoped_no_replay(self):
        result=' '.join(p.inspect(self.call,True))
        self.assertEqual(self.calls,33)
        self.assertIn('database match=18',result)
        self.assertIn('database match=15',result)
        self.assertNotIn('context only',result)

    def test_unsupported_resource_separate_project_evidence(self):
        def contextual(*args):
            if args[0]!='policy-intelligence':
                return self.call(*args)
            if args[3].startswith('//firestore.'):
                raise p.subprocess.CalledProcessError(1,'gcloud',stderr=b'INVALID_ARGUMENT private')
            name=args[6].split('=',1)[1]
            result=self.call(*args[:3],'//firestore.googleapis.com/'+name,*args[4:])
            result['accessTuple'].update(fullResourceName=args[3],
                conditionContext={'resource':dict(name=name,service='firestore.googleapis.com',
                                                  type='firestore.googleapis.com/Database')})
            return result
        result=' '.join(p.inspect(contextual,True))
        self.assertIn('invalid-argument=1, skipped=17',result)
        self.assertIn('project context only match=18',result)
        self.assertIn('project context only match=15',result)
        self.assertNotIn('private',result)
        self.assertNotIn('database match=',result)

    def test_missing_context_never_counts(self):
        self.mode='timeout'
        def partial(*args):
            if args[0]=='policy-intelligence' and args[3].startswith('//cloudresource'):
                self.mode='normal'
                data=self.call(*args[:3],'//firestore.googleapis.com/'+args[6].split('=',1)[1],*args[4:])
                self.mode='timeout'
                data['accessTuple']['fullResourceName']=args[3]
                return data
            return self.call(*args)
        result=' '.join(p.inspect(partial,True))
        self.assertIn('skipped=16, timeout=2',result)
        self.assertIn('context only inconclusive=18',result)
        self.assertNotIn('match=',result)

    def test_tail_only_six_unresolved_project_cases(self):
        calls=[]
        def contextual(*args):
            if args[0]!='policy-intelligence':
                return self.call(*args)
            self.assertEqual(args[3],'//cloudresourcemanager.googleapis.com/projects/'+p.P)
            self.assertEqual(args[6],'--resource-name=projects/boustio-staging/databases/(default)')
            calls.append((args[4],args[5]))
            name=args[6].split('=',1)[1]
            result=self.call(*args[:3],'//firestore.googleapis.com/'+name,*args[4:])
            result['accessTuple'].update(fullResourceName=args[3],conditionContext={'resource':{
                'name':name,'service':'firestore.googleapis.com','type':'firestore.googleapis.com/Database'}})
            return result
        expected=[('--principal-email='+p.account(role),'--permission='+perm)
                  for role,db,perm,_ in p.matrix() if db=='(default)'][9:]
        result=' '.join(p.inspect(contextual,tail=True))
        self.assertEqual(calls,expected)
        self.assertEqual(result.count('expected denial'),6)
        self.mode='extra'
        self.assertEqual(' '.join(p.inspect(contextual,tail=True)).count('unexpected grant'),6)

    def test_tail_stops_at_quota_and_redacts(self):
        def limited(*args):
            if args[0]=='policy-intelligence':
                self.calls+=1
                raise p.subprocess.CalledProcessError(1,'gcloud',stderr=b'RESOURCE_EXHAUSTED private')
            return self.call(*args)
        result=' '.join(p.inspect(limited,tail=True))
        self.assertEqual(self.calls,1)
        self.assertIn('UNKNOWN quota, remaining 5',result)
        self.assertNotIn('private',result)
