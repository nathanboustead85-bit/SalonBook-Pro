import unittest
import notification_rollback as r


class Rollback(unittest.TestCase):
    def setUp(self):
        self.grants = set.union(*r.REQUIRED.values())
        self.condition = {}
        self.etags = iter(['one','one'])

    def read(self,*args):
        if args[:2] == ('projects','describe'):
            return dict(projectId=r.PROJECT,projectNumber=r.NUMBER,lifecycleState='ACTIVE')
        if args[:2] == ('auth','list'):
            return [dict(account='private@example.org')]
        if args[:2] == ('projects','get-iam-policy'):
            return dict(etag=next(self.etags),bindings=[dict(role='roles/owner',
                         members=['user:private@example.org'],**self.condition)])
        if args[:3] == ('iam','roles','describe'):
            return dict(name='roles/owner',includedPermissions=list(self.grants))
        if args[:3] == ('iam','policies','list'):
            return [dict(name='private')]
        self.fail(args)

    def test_rollback_missing(self):
        self.grants.remove('iam.denypolicies.delete')
        output = '\n'.join(r.inspect(self.read))
        self.assertIn('missing iam.denypolicies.delete',output)
        self.assertIn('Attached deny policies 1',output)
        self.assertNotIn('private',output)

    def test_unknown_inventory(self):
        self.grants.remove('iam.denypolicies.list')
        self.assertIn('Attached deny policies unknown',r.inspect(self.read))

    def test_conditional(self):
        self.condition = dict(condition={})
        with self.assertRaises(ValueError):
            r.inspect(self.read)

    def test_policy_drift(self):
        self.etags = iter(['one','two'])
        with self.assertRaises(ValueError):
            r.inspect(self.read)
