"""Exercise the reviewed inline reader with synthetic replies and no network."""
import contextlib
import hashlib
import io
import json
import os
from pathlib import Path
import textwrap
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
READER = ROOT / '.github/workflows/staging-metadata-reader.yml'
PIN = 'be914e86279bf373bc6a0a42326372f4b6170bc53dfd6659f6f78fe751ffb1e1'
PROJECT = 'projects/boustio-staging'
ACCOUNT = 'serviceAccount:boustio-review-reader@boustio-staging.iam.gserviceaccount.com'
RELEASE = PROJECT + '/releases/cloud.firestore/boustio-synthetic'
RULESET = PROJECT + '/rulesets/test-123'
SERVICES = 'projects/1035453677284/services/'


class MetadataReader(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        raw = READER.read_bytes()
        if hashlib.sha256(raw).hexdigest() != PIN:
            raise RuntimeError('Review the immutable workflow before executing its offline fixture')
        source = textwrap.dedent(raw.decode().split("python3 - <<'PY'\n")[1].split('\n          PY')[0])
        cls.reader = compile(source, str(READER), 'exec')

    def setUp(self):
        self.policy = {'bindings': [{'role': PROJECT + '/roles/BoustioReviewMetadata',
                                     'members': [ACCOUNT]}]}
        self.functions = {'functions': [], 'nextPageToken': 'page two'}
        self.last = {'functions': []}
        self.services = [{'name': SERVICES + service, 'enforcementMode': 'UNENFORCED'}
                         for service in ('firestore.googleapis.com', 'identitytoolkit.googleapis.com')]
        self.release = {'name': RELEASE, 'rulesetName': RULESET}
        self.releases = {'releases': [self.release]}
        fixture = (ROOT / 'tests/firestore-rule-evidence.cjs').read_text()
        self.source = fixture.split('const named=`')[1].split('`')[0]
        self.rules = {'name': RULESET, 'source': {'files': [{'content': self.source}]}}
        self.replies = [
            ('cloudresourcemanager', '/v1/' + PROJECT + ':getIamPolicy', self.policy),
            ('cloudfunctions', '/v2/' + PROJECT + '/locations/-/functions', self.functions),
            ('cloudfunctions', '/v2/' + PROJECT + '/locations/-/functions?pageToken=page+two', self.last),
            *[('firebaseappcheck', '/v1/' + row['name'], row) for row in self.services],
            ('firebaserules', '/v1/' + PROJECT + '/releases', self.releases),
            ('firebaserules', '/v1/' + RULESET, self.rules),
        ]

    def replay(self, reject=False):
        output = io.StringIO()
        with patch.dict(os.environ, {'REVIEW_ACCESS': 'local-fixture'}, clear=True), \
                patch('http.client.HTTPSConnection') as connection, contextlib.redirect_stdout(output):
            client = connection.return_value
            response = client.getresponse.return_value
            response.status = 200
            response.read.side_effect = [json.dumps(row).encode() for _, _, row in self.replies]
            with self.assertRaisesRegex(SystemExit, 'Incomplete or unexpected') if reject else contextlib.nullcontext():
                exec(self.reader, {})
            count = connection.call_count
            self.assertEqual(client.close.call_count, count)
            self.assertEqual(client.request.call_count, count)
            for i, (host, path, _) in enumerate(self.replies[:count]):
                self.assertEqual(connection.call_args_list[i].args, (host + '.googleapis.com',))
                method, target, body, headers = client.request.call_args_list[i].args
                self.assertEqual((method, target), ('POST' if i == 0 else 'GET', path))
                self.assertEqual(json.loads(body) if body else None,
                                 {'options': {'requestedPolicyVersion': 3}} if i == 0 else None)
                self.assertEqual(headers['Authorization'], 'Bearer local-fixture')
            if not reject:
                self.assertEqual(count, len(self.replies))
        result = output.getvalue()
        self.assertNotIn('local-fixture', result)
        self.assertNotIn(ACCOUNT, result)
        self.assertNotIn(self.source, result)
        self.assertEqual('Metadata observation only.' in result, not reject)
        return result

    def test_recorded_observations(self):
        result = self.replay()
        for line in ('Functions returned: 0', 'firestore.googleapis.com unenforced',
                     'identitytoolkit.googleapis.com unenforced',
                     'boustio-synthetic published rules SHA256 '
                     'ecf30f940747dcc3c5ba4993093e9a11ac9fc5df7e14b2a1512d2446923d84eb'):
            self.assertIn(line, result.splitlines())

    def test_function_on_second_page_is_counted(self):
        self.last['functions'] = [{'name': 'private-fixture'}]
        result = self.replay()
        self.assertIn('Functions returned: 1', result)
        self.assertNotIn('private-fixture', result)

    def test_incomplete_inventory(self):
        for key, value in [('unreachable', ['region']), ('unreachableLocations', ['region']),
                           ('nextPageToken', 'page two')]:
            with self.subTest(field=key), patch.dict(self.last, {key: value}):
                self.assertNotIn('Functions returned:', self.replay(reject=True))

    def test_extra_direct_role(self):
        self.policy['bindings'].append({'role': 'roles/viewer', 'members': [ACCOUNT]})
        self.assertEqual(self.replay(reject=True), '')

    def test_service_identity_and_mode_checked_individually(self):
        for service in self.services:
            for change in [{'name': 'other'}, {'enforcementMode': 'ENFORCED'}, {'enforcementMode': None}]:
                with self.subTest(service=service['name'], change=change), patch.dict(service, change):
                    self.assertNotIn('published rules SHA256', self.replay(reject=True))

    def test_unmatched_or_ambiguous_rules(self):
        for obj, change in [(self.release, {'name': PROJECT + '/releases/cloud.firestore'}),
                            (self.releases, {'releases': [self.release, self.release]}),
                            (self.release, {'rulesetName': 'projects/other/rulesets/test-123'}),
                            (self.rules, {'name': RULESET + '-other'}),
                            (self.rules, {'source': {'files': [{'content': ''}]}}),
                            (self.rules, {'source': {'files': [{'content': 'a'}, {'content': 'b'}]}})]:
            with self.subTest(change=change), patch.dict(obj, change):
                self.assertNotIn('published rules SHA256', self.replay(reject=True))
