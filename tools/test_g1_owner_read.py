import contextlib
import io
import json
from pathlib import Path
import unittest
from unittest.mock import patch
import g1_owner_read as g


class OwnerRead(unittest.TestCase):
    def setUp(self):
        plan = json.loads(Path(__file__).with_name('reviewer_trust_plan.json').read_text())
        name = plan['pool'] + '/providers/' + plan['provider']
        self.responses = [
            dict(projectId=g.PROJECT, projectNumber=g.NUMBER, lifecycleState='ACTIVE'),
            [dict(type='project', id=g.PROJECT)],
            dict(email=plan['serviceAccount'], projectId=g.PROJECT, uniqueId='private-id'),
            [], dict(name=g.ROLE, stage='GA', includedPermissions=g.PERMISSIONS),
            dict(etag='private-etag', bindings=[dict(role=g.ROLE, members=['serviceAccount:' + g.ACCOUNT])]),
            dict(name=plan['pool'], state='ACTIVE'), [dict(name=name)],
            dict(name=name, state='ACTIVE', oidc=dict(issuerUri=plan['issuer']),
                 attributeMapping=plan['attributeMapping'], attributeCondition=plan['attributeCondition']),
            dict(bindings=[plan['binding']])
        ]

    def run_check(self):
        responses = iter(self.responses)
        def fake(command, **kwargs):
            self.assertEqual(command[0], 'gcloud')
            self.assertEqual(command[-3:], ['--project=boustio-staging', '--quiet', '--format=json'])
            expected = [
                'projects describe', 'projects get-ancestors', 'iam service-accounts describe',
                'iam service-accounts keys list', 'iam roles describe', 'projects get-iam-policy',
                'iam workload-identity-pools describe', 'iam workload-identity-pools providers list',
                'iam workload-identity-pools providers describe', 'iam service-accounts get-iam-policy'
            ][mock.call_count - 1].split()
            self.assertEqual(command[1:1+len(expected)], expected)
            self.assertTrue(kwargs['check'] and kwargs['capture_output'])
            return type('Result', (), {'stdout': json.dumps(next(responses))})
        output = io.StringIO()
        with patch.object(g.subprocess, 'run', side_effect=fake) as mock, contextlib.redirect_stdout(output):
            g.inspect()
        self.assertEqual(mock.call_count, 10)
        return output.getvalue()

    def test_only_redacted_results(self):
        result = self.run_check()
        self.assertIn('G1 OPEN', result)
        for private in ('private-id', 'private-etag', g.ACCOUNT, g.NUMBER, 'principal://'):
            self.assertNotIn(private, result)

    def test_unexpected_configuration_stops(self):
        for index, change in [(0, {'parent': {'type':'folder'}}), (1, []), (2, {'disabled':True}),
                              (3, ['key']), (4, {'includedPermissions':g.PERMISSIONS + ['extra']}),
                              (5, {'bindings':self.responses[5]['bindings'] + [
                                  dict(role='roles/editor', members=['serviceAccount:boustio-staging@appspot.gserviceaccount.com'])]}),
                              (6, {'disabled':True}), (7, self.responses[7]*2),
                              (8, {'attributeCondition':'different'}), (9, {'bindings':[]})]:
            with self.subTest(index=index):
                original = self.responses[index]
                self.responses[index] = original | change if isinstance(change, dict) else change
                try:
                    with self.assertRaises(SystemExit):
                        self.run_check()
                finally:
                    self.responses[index] = original
