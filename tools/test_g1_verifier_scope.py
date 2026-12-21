import contextlib
import io
import unittest
from unittest.mock import Mock
import g1_verifier_scope as v


class VerifierScope(unittest.TestCase):
    def setUp(self):
        self.project = dict(projectId=v.PROJECT, projectNumber='1035453677284', lifecycleState='ACTIVE')
        self.account = dict(email=v.ACCOUNT, projectId=v.PROJECT, uniqueId='private')
        self.role = dict(name='roles/firebaseauth.viewer', stage='GA',
                         includedPermissions=['firebaseauth.users.get'])
        self.grant = dict(role=self.role['name'], members=['serviceAccount:' + v.ACCOUNT])
        self.policy = dict(version=3, etag='private', bindings=[self.grant])
        self.replies = [self.project, self.account, self.policy, self.role, [], dict(etag='private'), self.policy]

    def run_check(self):
        self.call = Mock(side_effect=self.replies)
        with contextlib.redirect_stdout(io.StringIO()) as stream:
            v.inspect(self.call)
        return stream.getvalue()

    def test_direct_scope(self):
        output = self.run_check()
        for s in ('Auth users.get True', 'User-managed keys 0', 'Account policy bindings 0', 'G1 OPEN'):
            self.assertIn(s, output)
        for s in ('private', '@'):
            self.assertNotIn(s, output)

    def test_custom_conditional_and_extra_permissions(self):
        self.role['name'] = self.grant['role'] = v.CUSTOM + 'PrivateRole'
        self.grant['condition'] = dict(expression='private')
        self.role['includedPermissions'] += ['datastore.entities.get', 'firebaseauth.users.update']
        output = self.run_check()
        self.assertIn('staging custom conditional', output)
        self.assertIn('other Auth user permissions 1 datastore 1', output)
        self.assertNotIn('PrivateRole', output)
        self.assertIn('--project=boustio-staging', self.call.call_args_list[3].args)

    def test_zero_direct_grants(self):
        self.grant['members'] = ['user:private']
        del self.replies[3]
        self.assertIn('Direct project grants 0', self.run_check())

    def test_wrong_project(self):
        self.project['projectNumber'] = '0'
        with self.assertRaisesRegex(SystemExit, 'project'):
            self.run_check()
        self.assertEqual(self.call.call_count, 1)

    def test_changed_policy(self):
        self.replies[-1] = dict(etag='changed')
        with self.assertRaisesRegex(SystemExit, 'readback'):
            self.run_check()

    def test_incomplete_account_policy(self):
        self.replies[-2] = {}
        with self.assertRaisesRegex(SystemExit, 'policy'):
            self.run_check()
