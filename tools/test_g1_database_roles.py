import contextlib
import io
import json
from pathlib import Path
import unittest
import g1_database_roles as g


class DatabaseRoles(unittest.TestCase):
    def setUp(self):
        root = Path(__file__).resolve().parents[1] / 'staging-backend'
        writer = json.loads((root / 'writer-permission-plan.json').read_text())
        reader = json.loads((root / 'permission-plan.json').read_text())
        self.assertEqual(writer['identity'], g.WRITER)
        self.assertEqual(reader['proposedRuntimeIdentity'], g.READER)
        self.assertIn(g.EXPRESSION, (root / 'database-access-review.md').read_text())
        self.role = dict(name=g.ROLE, stage='GA', includedPermissions=writer['proposedPermissions'])
        def binding(role, email, title):
            return dict(role=role, members=['serviceAccount:' + email],
                        condition=dict(title=title, expression=g.EXPRESSION))
        self.reader = binding('roles/datastore.viewer', g.READER, 'SyntheticCalendarReaderOnly')
        self.writer = binding(g.ROLE, g.WRITER, 'SyntheticBookingWriterOnly')
        self.auth = dict(role='roles/firebaseauth.viewer', members=['serviceAccount:' + g.READER])
        self.policy = dict(version=3, etag='private', bindings=[self.reader, self.writer, self.auth])
        self.keys = []
        self.final = self.policy

    def run_check(self):
        calls = {
            ('projects', 'describe', g.PROJECT): dict(projectId=g.PROJECT, projectNumber=g.NUMBER,
                                                      lifecycleState='ACTIVE'),
            ('iam', 'roles', 'describe', 'BoustioStagingBookingWriter'): self.role,
        }
        for email in (g.READER, g.WRITER):
            calls['iam','service-accounts','describe',email] = dict(email=email, projectId=g.PROJECT, uniqueId='private')
            calls['iam','service-accounts','keys','list','--iam-account='+email,'--managed-by=user'] = self.keys
        policies = iter([self.policy, self.final])
        def read(*args):
            return next(policies) if args == ('projects','get-iam-policy',g.PROJECT) else calls[args]
        output = io.StringIO()
        with contextlib.redirect_stdout(output):
            g.inspect(read)
        return output.getvalue()

    def test_auth_scope_is_visible_and_redacted(self):
        result = self.run_check()
        self.assertIn('unconditional', result)
        self.assertIn('G1 OPEN', result)
        for private in (g.READER, g.WRITER, 'private'):
            self.assertNotIn(private, result)
        self.policy['bindings'].remove(self.auth)
        self.assertIn('grant absent', self.run_check())

    def test_conditions_required_on_both_roles(self):
        for row in (self.reader, self.writer):
            original = row.pop('condition')
            with self.assertRaises(SystemExit):
                self.run_check()
            row['condition'] = dict(original, expression=g.EXPRESSION.replace('boustio-synthetic','(default)'))
            with self.assertRaises(SystemExit):
                self.run_check()
            row['condition'] = original

    def test_extra_access(self):
        self.role['includedPermissions'].append('datastore.entities.delete')
        with self.assertRaises(SystemExit):
            self.run_check()
        self.role['includedPermissions'].pop()
        self.policy['bindings'].append(dict(self.auth, role='roles/editor'))
        with self.assertRaises(SystemExit):
            self.run_check()

    def test_keys_and_policy_drift(self):
        self.keys.append('unexpected')
        with self.assertRaises(SystemExit):
            self.run_check()
        self.keys.clear()
        self.final = dict(self.policy, etag='changed')
        with self.assertRaises(SystemExit):
            self.run_check()
