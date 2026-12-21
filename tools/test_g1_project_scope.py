import contextlib
import io
import unittest

import g1_project_scope as scope


class ScopeTest(unittest.TestCase):
    def setUp(self):
        self.rows = []
        for name, roles in scope.EXPECTED.values():
            for role, condition in roles:
                row = dict(role=role, members=[f'serviceAccount:{name}@boustio-staging.iam.gserviceaccount.com'])
                if condition:
                    row['condition'] = dict(expression=condition)
                self.rows.append(row)
        self.tags = iter(['a', 'a'])
        self.stage = 'GA'

    def read(self, *args):
        if args == ('projects', 'describe', 'boustio-staging'):
            return dict(projectId='boustio-staging', projectNumber=1035453677284, lifecycleState='ACTIVE')
        if args == ('projects', 'get-iam-policy', 'boustio-staging'):
            return dict(version=3, bindings=self.rows, etag=next(self.tags))
        self.assertEqual(args[:3], ('iam', 'roles', 'describe'))
        name = args[3]
        if not name.startswith('roles/'):
            self.assertEqual(args[4:], ('--project=boustio-staging',))
            name = scope.PREFIX + name
        else:
            self.assertEqual(len(args), 4)
        return dict(name=name, stage=self.stage, includedPermissions=['datastore.entities.get'])

    def report(self):
        with contextlib.redirect_stdout(io.StringIO()) as out:
            scope.inspect(self.read)
        return out.getvalue()

    def test_summary(self):
        self.rows.append(dict(role='roles/viewer', members=['group:private', 'allUsers',
                                                            'principalSet://private', 'unknown:private']))
        output = self.report()
        self.assertIn('public 1, collective 2, other 1', output)
        self.assertIn('calendar synthetic condition entities.get', output)
        self.assertIn('G1 OPEN', output)
        self.assertNotIn('private', output)
        self.assertNotIn('@', output)

    def test_policy_race(self):
        self.tags = iter(['a', 'b'])
        with self.assertRaisesRegex(SystemExit, 'policy changed'):
            self.report()

    def test_missing_scope(self):
        del self.rows[0]['condition']
        with self.assertRaisesRegex(SystemExit, 'calendar'):
            self.report()

    def test_extra_grant(self):
        self.rows.append(dict(role='roles/editor', members=self.rows[-1]['members']))
        with self.assertRaisesRegex(SystemExit, 'reviewer'):
            self.report()

    def test_disabled_role(self):
        self.stage = 'DISABLED'
        with self.assertRaisesRegex(SystemExit, 'role incomplete'):
            self.report()
