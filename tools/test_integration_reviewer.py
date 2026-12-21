"""Offline branch scope and protected IAM workflow regression checks."""
import json
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REF = 'refs/heads/boustio-release-integration'


class IntegrationProtection(unittest.TestCase):
    def test_ruleset_import_is_narrow_and_preserves_normal_pushes(self):
        path = ROOT / 'docs/github/boustio-release-integration.json'
        self.assertEqual(json.loads(path.read_text()), {
            'name': 'Boustio integration history protection',
            'target': 'branch', 'enforcement': 'active', 'bypass_actors': [],
            'conditions': {'ref_name': {'include': [REF], 'exclude': []}},
            'rules': [{'type': 'deletion'}, {'type': 'non_fast_forward'}],
        })

    def test_both_inspector_jobs_require_the_same_manual_owner_and_branch(self):
        path = ROOT / '.github/workflows/staging-runtime-iam-probe.yml'
        header, jobs = path.read_text().split('\njobs:\n')
        self.assertEqual(header.split('\non:\n')[1].strip(), 'workflow_dispatch:\n\npermissions: {}')
        self.assertEqual(re.findall(r'^  (\w+):$', jobs, re.M), ['probe', 'policy'])
        guard = """    if: >-
      github.event_name == 'workflow_dispatch' &&
      github.repository == 'nathanboustead85-bit/SalonBook-Pro' &&
      github.repository_id == '1438383994' &&
      github.repository_owner_id == '346351662' &&
      github.ref == 'refs/heads/boustio-release-integration'
    environment: boustio-staging
"""
        for job in re.split(r'^  \w+:\n', jobs, flags=re.M)[1:]:
            config, steps = job.split('    steps:\n')
            self.assertIn(guard, config)
            self.assertIn('    permissions:\n      contents: read\n      id-token: write\n', config)
            self.assertIn('persist-credentials: false', steps)
            refs = re.findall(r'^\s+(?:- )?uses: (\S+)', steps, re.M)
            self.assertTrue(refs)
            for ref in refs:
                self.assertRegex(ref, r'^[\w./-]+@[a-f0-9]{40}$')
        self.assertIn('google-github-actions/setup-gcloud@e427ad8a34f8676edf47cf7d7925499adf3eb74f', jobs)
