"""Offline checks for integration workflows. Requires PyYAML. No GitHub or cloud calls."""
import copy
from pathlib import Path
import re
import unittest

import yaml

WORKFLOWS = Path(__file__).resolve().parents[1] / '.github' / 'workflows'
REF = 'refs/heads/boustio-release-integration'
GUARD = dict(event_name='workflow_dispatch', repository='nathanboustead85-bit/SalonBook-Pro',
             repository_id='1438383994', repository_owner_id='346351662', ref=REF)
ROOT = 'projects/1035453677284/locations/global/workloadIdentityPools/'
AUTH = 'google-github-actions/auth@c200f3691d83b41bf9bbd8638997a462592937ed'
# Workflow, expected protected jobs, provider suffix, runtime identity, offline prerequisite.
ROUTES = (
    ('staging-calendar-reader-verification', ('verify',),
     'boustio-github-calendar-staging/providers/github-calendar-reader', 'calendar', 'preparation'),
    ('staging-booking-writer-verification', ('verify',),
     'boustio-github-writer-staging/providers/github-booking-writer', 'booking-writer', 'prerequisites'),
    ('staging-runtime-iam-probe', ('probe', 'policy'),
     'boustio-github-staging/providers/github-actions', None, None),
)


class UniqueLoader(yaml.BaseLoader):
    # Preserve literal "on" and GitHub scalars. Reject ambiguous duplicate keys.
    def construct_mapping(self, node, deep=False):
        mapping = super().construct_mapping(node, deep)
        if len(mapping) != len(node.value):
            raise ValueError('duplicate YAML key')
        return mapping


def load(name):
    return yaml.load((WORKFLOWS / (name + '.yml')).read_text(), Loader=UniqueLoader)


def conditions(text):
    """Accept only the exact manual job conjunction. Never evaluate arbitrary expressions."""
    fields = {}
    for clause in text.split('&&'):
        match = re.fullmatch(r"github\.([a-z_]+)\s*==\s*'([^']+)'", clause.strip())
        if not match or match[1] in fields:
            raise ValueError('unexpected or duplicate condition')
        fields[match[1]] = match[2]
    return fields


class WorkflowScope(unittest.TestCase):
    def check_route(self, workflow, route):
        name, protected, provider, account, prerequisite = route
        jobs = workflow['jobs']
        expected = set(protected)
        self.assertIn('workflow_dispatch', workflow['on'])
        self.assertNotIn('id-token', workflow['permissions'])
        if prerequisite:
            expected.add(prerequisite)
            self.assertNotIn('id-token', jobs[prerequisite].get('permissions', {}))
        self.assertEqual(set(jobs), expected)
        for key in protected:
            job = jobs[key]
            self.assertEqual(conditions(job['if']), GUARD)
            self.assertEqual(job.get('needs'), prerequisite)
            self.assertEqual(job['environment'], 'boustio-staging')
            self.assertEqual(job['runs-on'], 'ubuntu-latest')
            permissions = {'id-token': 'write'}
            if not account:
                permissions['contents'] = 'read'
            self.assertEqual(job['permissions'], permissions)
            actions = [step for step in job['steps'] if 'uses' in step]
            for step in actions:
                self.assertRegex(step['uses'], r'^[\w./-]+@[0-9a-f]{40}$')
            auth = [step for step in actions if step['uses'].startswith('google-github-actions/auth@')]
            self.assertEqual(len(auth), 1)
            self.assertEqual(auth[0]['uses'], AUTH)
            inputs = auth[0]['with']
            self.assertEqual(inputs['project_id'], 'boustio-staging')
            self.assertEqual(inputs['workload_identity_provider'], ROOT + provider)
            if account:
                self.assertEqual(inputs['service_account'],
                                 f'boustio-staging-{account}@boustio-staging.iam.gserviceaccount.com')
                self.assertEqual(inputs['create_credentials_file'], 'false')
                self.assertEqual(inputs['export_environment_variables'], 'false')
                self.assertEqual(inputs['access_token_lifetime'], '300s')
                self.assertEqual(inputs['access_token_scopes'],
                                 'https://www.googleapis.com/auth/datastore,https://www.googleapis.com/auth/userinfo.email')
            else:
                self.assertNotIn('service_account', inputs)

    def test_reviewed_jobs(self):
        for route in ROUTES:
            with self.subTest(workflow=route[0]):
                self.check_route(load(route[0]), route)

    def test_one_guard_change_at_a_time(self):
        for route in ROUTES:
            original = load(route[0])
            for key in route[1]:
                clauses = original['jobs'][key]['if'].split('&&')
                self.assertEqual(len(clauses), len(GUARD))
                for i, clause in enumerate(clauses):
                    for replacement in ([], [clause.replace("'", "'other-", 1)]):
                        with self.subTest(workflow=route[0], job=key, index=i, omitted=not replacement):
                            changed = copy.deepcopy(original)
                            changed['jobs'][key]['if'] = '&&'.join(clauses[:i] + replacement + clauses[i+1:])
                            with self.assertRaises(AssertionError):
                                self.check_route(changed, route)

    def test_environment_provider_and_account_changes(self):
        for route in ROUTES:
            for key in route[1]:
                for field in ('environment', 'workload_identity_provider', 'service_account', 'project_id'):
                    with self.subTest(workflow=route[0], job=key, field=field):
                        workflow = load(route[0])
                        job = workflow['jobs'][key]
                        if field == 'environment':
                            job[field] = 'other'
                        else:
                            step = next(s for s in job['steps'] if s.get('uses') == AUTH)
                            step['with'][field] = 'other'
                        with self.assertRaises(AssertionError):
                            self.check_route(workflow, route)

    def test_reject_ambiguous_input(self):
        with self.assertRaises(ValueError):
            yaml.load('environment: a\nenvironment: b', Loader=UniqueLoader)
        for op in (' && ', ' || '):
            with self.assertRaises(ValueError):
                conditions(op.join(["github.ref == 'a'"] * 2))
