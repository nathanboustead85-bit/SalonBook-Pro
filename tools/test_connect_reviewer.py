import contextlib
import io
import unittest
import connect_reviewer as c
import reviewer_scope as s


class ConnectionTest(unittest.TestCase):
    def simulate(self, issue='', apply=True):
        calls=self.calls=[]
        owner='private@example.test'
        roles={c.FIREBASE_ROLE:c.FIREBASE_MEMBER,'roles/owner':'user:'+owner,
               'roles/cloudfunctions.serviceAgent':'serviceAccount:'+c.AGENT,
               'roles/iam.serviceAccountTokenCreator':'serviceAccount:'+c.ADMIN}
        if issue=='firebase-member':
            roles[c.FIREBASE_ROLE]='serviceAccount:service-999@gcp-sa-firebase.iam.gserviceaccount.com'
        if issue=='firebase-missing':
            del roles[c.FIREBASE_ROLE]
        if issue=='caller':
            roles['roles/iam.serviceAccountTokenCreator']='serviceAccount:other'
        if issue=='other':
            roles['roles/editor']='user:'+owner
        def fake(*args):
            if args[:2]==('projects','describe'):
                return dict(projectId=s.PROJECT,projectNumber=s.NUMBER,lifecycleState='ACTIVE')
            if args[:2]==('projects','get-ancestors'):
                return [dict(type='project',id=s.PROJECT)]
            if args[:2]==('projects','get-iam-policy'):
                return dict(etag='drift' if calls and issue=='drift' else 'v1',
                            bindings=[dict(role=s.ROLE,members=[s.MEMBER])]+
                            [dict(role=k,members=[v]) for k,v in roles.items()])
            if args[:2]==('iam','service-accounts'):
                if args[2]=='describe':
                    return dict(projectId=s.PROJECT,email=s.EMAIL,uniqueId='1')
                if args[2]=='keys':
                    return ['key'] if issue=='key' and c.ADMIN in args[4] else []
                if args[2]=='get-iam-policy':
                    return dict(bindings=[c.PLAN['binding']] if len(calls)==3 else [])
            if args[:3]==('iam','roles','describe'):
                if args[3]==s.ROLE_ID:
                    return dict(name=s.ROLE,stage='GA',includedPermissions=s.EXPECTED)
                if args[3]==c.FIREBASE_ROLE:
                    perms=[c.POLICY_EDIT]
                    if issue=='firebase-use':
                        perms.append('iam.serviceAccounts.getAccessToken')
                    return dict(name=args[3],includedPermissions=perms)
                return dict(name=args[3],includedPermissions=['iam.serviceAccounts.actAs'])
            if args[:2]==('auth','list'):
                return [dict(account=owner,status='ACTIVE')]
            name=c.PLAN['pool']
            if args[:3]==(*c.P,'list'):
                return [dict(name=name)] if issue=='pool' else []
            if args[:3]==(*c.P,'describe'):
                return dict(name=name,state='ACTIVE')
            provider=dict(name=name+'/providers/'+c.PROVIDER,state='ACTIVE',
                          oidc=dict(issuerUri=c.PLAN['issuer']),attributeMapping=c.PLAN['attributeMapping'],
                          attributeCondition='true' if issue=='scope' else c.PLAN['attributeCondition'])
            if args[:4]==(*c.PROVIDERS,'list'):
                return [provider]*(2 if issue=='extra' else 1)
            if args[:4]==(*c.PROVIDERS,'describe'):
                return provider
            self.fail(args)
        def guard():
            if issue=='review':
                raise SystemExit()
        out=io.StringIO()
        with contextlib.redirect_stdout(out):
            c.connect(apply,fake,lambda *args:calls.append(args),guard)
        self.assertNotIn('@',out.getvalue())
        return out.getvalue()

    def test_no_changes_without_apply(self):
        self.simulate(apply=False)
        self.assertEqual(self.calls,[])

    def test_unknown_authority_blocks_grant(self):
        for issue,count in dict(review=0,other=0,caller=0,key=0,pool=0,drift=2,extra=2,scope=2).items():
            with self.subTest(issue=issue),self.assertRaises(SystemExit):
                self.simulate(issue)
            self.assertEqual(len(self.calls),count)

    def test_additional_policy_editor_reported_without_disclosure(self):
        roles={c.FIREBASE_ROLE:c.FIREBASE_MEMBER,'roles/owner':'user:private@example.test',
               'roles/cloudfunctions.standardServiceAgent':'serviceAccount:'+c.AGENT,
               'roles/iam.serviceAccountTokenCreator':'serviceAccount:'+c.ADMIN}
        for name in ('roles/example.agent','projects/private/roles/internal'):
            bindings=[dict(role=name,members=['serviceAccount:private@example.test'],
                           condition={'expression':'private'})]
            bindings.extend(dict(role=k,members=[v]) for k,v in roles.items())
            permissions={k:{'iam.serviceAccounts.actAs'} for k in roles}
            permissions[c.FIREBASE_ROLE]={c.POLICY_EDIT}
            permissions[name]={'resourcemanager.projects.setIamPolicy'}
            out=io.StringIO()
            with contextlib.redirect_stdout(out),self.assertRaisesRegex(SystemExit,'additional project authority'):
                c.authorities(dict(bindings=bindings),permissions,'private@example.test')
            report=out.getvalue()
            self.assertIn('project-policy', report)
            self.assertIn('Members 1 other-serviceAccount conditional',report)
            self.assertIn('Matched project authority creator',report)
            self.assertNotIn('private',report)
            self.assertNotIn('@',report)

    def test_firebase_changes_stop_before_creation(self):
        for issue in ('firebase-member','firebase-missing','firebase-use'):
            with self.subTest(issue=issue):
                with self.assertRaises(SystemExit):
                    self.simulate(issue)
                self.assertEqual(self.calls,[])

    def test_firebase_single_unconditional_member_only(self):
        role='roles/firebase.managementServiceAgent'
        member='serviceAccount:service-1035453677284@gcp-sa-firebase.iam.gserviceaccount.com'
        self.assertEqual(c.FIREBASE_MEMBER,member)
        for change in [dict(members=[member,'user:other']),dict(condition={})]:
            binding=dict(role=role,members=[member])
            binding.update(change)
            with self.assertRaisesRegex(SystemExit,'unexpected project authority firebase'):
                c.authorities(dict(bindings=[binding]),{role:{c.POLICY_EDIT}},'owner')

    def test_only_new_reader_bound(self):
        self.assertIn('VERIFIED',self.simulate())
        self.assertEqual(len(self.calls),3)
        self.assertEqual(self.calls[-1],('iam','service-accounts','add-iam-policy-binding',s.EMAIL,
            '--member=principal://iam.googleapis.com/projects/1035453677284/locations/global/workloadIdentityPools/boustio-review-v1/subject/1438383994-metadata-review',
            '--role=roles/iam.workloadIdentityUser','--condition=None'))
        self.assertNotIn('boustio-github-staging',str(self.calls))
