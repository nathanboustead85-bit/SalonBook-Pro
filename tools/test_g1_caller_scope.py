import unittest
from unittest.mock import patch
import contextlib
import io
import subprocess
import g1_caller_scope as g


class DirectScope(unittest.TestCase):
    def test_two_accounts_and_subject_variants(self):
        for name, pool in g.ACCOUNTS.items():
            prefix = g.POOL + 'boustio-github-' + pool + '-staging/subject/'
            for subject, label in g.SUBJECTS.items():
                b = dict(role='roles/iam.workloadIdentityUser', members=[prefix + subject])
                policy = dict(etag='hidden', bindings=[b])
                self.assertEqual(g.summarise(policy, name),
                    [f'roles/iam.workloadIdentityUser | dedicated pool / {label} | unconditional'])
                other = next(key for key in g.ACCOUNTS if key != name)
                self.assertNotIn('dedicated pool', g.summarise(policy, other)[0])
                b['members'][0] += '-extra'
                self.assertIn('other subject', g.summarise(policy, name)[0])

    def test_extra_grants_are_redacted(self):
        policy = dict(etag='hidden', bindings=[
            dict(role='roles/iam.serviceAccountUser', members=['user:hidden', 'group:hidden'],
                 condition={'title':'hidden'}),
            dict(role='projects/hidden/roles/hidden', members=['allUsers', 'principalSet://hidden'])])
        rows = g.summarise(policy, 'calendar')
        self.assertEqual(len(rows), 4)
        self.assertNotIn('hidden', str(rows))
        self.assertIn('roles/iam.serviceAccountUser | user | condition present', rows)
        self.assertIn('custom role | public | unconditional', rows)

    def test_incomplete_policy(self):
        for p in ({}, {'etag':'e','bindings':None}, {'etag':'e','bindings':[{'role':'r','members':[]}]}):
            with self.assertRaises(ValueError):
                g.summarise(p, 'calendar')

    def test_fixed_read_only_calls(self):
        response = subprocess.CompletedProcess([], 0, stdout=b'{"etag":"hidden","bindings":[]}')
        with patch.object(g.subprocess,'run',return_value=response) as mock, contextlib.redirect_stdout(io.StringIO()):
            g.main()
        self.assertEqual(mock.call_count, 2)
        for name, call in zip(g.ACCOUNTS, mock.call_args_list):
            self.assertEqual(call.args[0], ['gcloud','iam','service-accounts','get-iam-policy',
                f'boustio-staging-{name}@boustio-staging.iam.gserviceaccount.com',
                '--project=boustio-staging','--quiet','--format=json'])
            self.assertTrue(call.kwargs['capture_output'] and call.kwargs['check'])
