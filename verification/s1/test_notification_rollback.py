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
        self.fail(args)

    def test_rollback_missing(self):
        self.grants.remove('iam.denypolicies.delete')
        output = '\n'.join(r.inspect(self.read))
        self.assertIn('missing iam.denypolicies.delete',output)
        self.assertNotIn('private',output)

    def test_binding_permissions(self):
        self.grants.remove('resourcemanager.tagValueBindings.delete')
        self.assertNotIn('resourcemanager.tagValues.use',self.grants)
        self.assertEqual(r.inspect(self.read,gaps=True)[1:],
                         ['tag bindings missing resourcemanager.tagValueBindings.delete'])

    def test_conditional(self):
        self.condition = dict(condition={})
        with self.assertRaises(ValueError):
            r.inspect(self.read)

    def test_policy_drift(self):
        self.etags = iter(['one','two'])
        with self.assertRaises(ValueError):
            r.inspect(self.read)


class Reads(unittest.TestCase):
    def run_check(self, inventory, permissions, status=200):
        from unittest.mock import Mock
        session = Mock()
        for method, data, code in [(session.get,inventory,status),(session.post,permissions,200)]:
            method.return_value.status_code = code
            method.return_value.headers = {'Content-Type':'application/json'}
            method.return_value.json.return_value = data
        lines = r.remaining(session)
        session.get.assert_called_once_with('https://iam.googleapis.com/v2/'+r.PARENT,
                                            timeout=30,allow_redirects=False)
        session.post.assert_called_once_with(
            'https://cloudresourcemanager.googleapis.com/v1/projects/boustio-staging:testIamPermissions',
            json={'permissions':sorted(r.CHECK)},timeout=30,allow_redirects=False)
        return lines

    def test_empty_and_partial(self):
        result = self.run_check({},dict(permissions=['iam.denypolicies.create']))
        self.assertEqual(result[0],'IAM v2 attached policies 0')
        self.assertIn('create True, delete False',result[1])

    def test_unknown(self):
        for data in [{'nextPageToken':'private'},{'policies':[{'name':'private'}]}]:
            result = self.run_check(data,{'error':'private'})
            self.assertTrue(all('unknown' in line and 'private' not in line for line in result))

    def test_http(self):
        self.assertEqual(self.run_check({}, {},403)[0],'IAM v2 unknown HTTP 403')
