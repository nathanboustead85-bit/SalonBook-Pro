import unittest
import g1_review_details as g


class Diagnostics(unittest.TestCase):
    def test_separate_environment_and_subject(self):
        subject = next(k for k,v in g.LABELS.items() if v == 'SUB_WITH_IDS')
        self.assertEqual(g.structure(f"assertion.sub == '{subject}'"), 'sub == SUB_WITH_IDS')
        self.assertEqual(g.structure('assertion.environment == "boustio-staging"'), 'environment == STAGING')
        self.assertEqual(g.structure("assertion.environment == 'other'"), 'environment == OTHER_VALUE')

    def test_structure_only(self):
        expr = "(assertion.repository_id=='1438383994' && attribute.hidden in ['secret']) || assertion.ref!='other'"
        self.assertEqual(g.structure(expr), '( repository_id == REPO_ID && OTHER_FIELD in [ OTHER_VALUE ] ) || ref != OTHER_VALUE')
        for hidden in ['hidden', "'hidden", "assertion.ref.startsWith('hidden')", "'hidden' // secret"]:
            self.assertEqual(g.structure(hidden), 'unsupported syntax, manual review')

    def test_role_comparison(self):
        def role(*args):
            self.assertEqual(args, ('iam','roles','describe',g.VIEWER))
            return dict(name=g.VIEWER,includedPermissions=['iam.serviceAccounts.get','example.extra.read'])
        self.assertEqual(g.details('Viewer',role), 'get present=True, outside earlier list=example.extra.read')

    def test_provider_scope(self):
        for label,(pool,provider) in g.PROVIDERS.items():
            def read(*args):
                self.assertEqual(args, ('iam','workload-identity-pools','providers','describe',provider,
                                         '--location=global','--workload-identity-pool='+pool))
                return dict(name=g.POOL_ROOT+pool+'/providers/'+provider,
                            attributeMapping={'google.subject':'assertion.sub'},
                            attributeCondition="assertion.repository == 'private'")
            self.assertEqual(g.details(label, read), 'subject from sub=True, condition shape: repository == OTHER_VALUE')
            with self.assertRaises(ValueError):
                g.details(label,lambda *args: {'name':'other'})
