import contextlib
import io
import unittest
import g1_runtime_inventory as inventory


class InventoryTest(unittest.TestCase):
    def setUp(self):
        self.apis = ['run', 'cloudfunctions']
        self.number = '1035453677284'
        self.labels = []

    def read(self, args, fields):
        if args[0] == 'projects':
            return dict(projectId='boustio-staging', projectNumber=self.number, lifecycleState='ACTIVE')
        self.assertIn('list', args)
        if args[0] == 'services':
            self.assertIn('--enabled', args)
            return [dict(config=dict(name=api + '.googleapis.com')) for api in self.apis]
        self.assertTrue(any(arg.endswith('=europe-west2') for arg in args))
        self.labels.append(args[0])
        if args[0] == 'functions':
            return []
        if args[1] == 'services':
            raise OSError('private')
        return [dict(spec=dict(serviceAccountName=email)) for email in
                ['private@example.org', 'boustio-staging-calendar@boustio-staging.iam.gserviceaccount.com', None]]

    def summary(self):
        with contextlib.redirect_stdout(io.StringIO()) as out:
            inventory.inspect(self.read)
        return out.getvalue()

    def test_redaction_and_partial_failure(self):
        text = self.summary()
        self.assertIn('Functions v2 0', text)
        self.assertIn('Run services UNVERIFIED', text)
        self.assertIn('Run revisions 3 calendar=1 other=1 unspecified=1', text)
        self.assertNotIn('private', text)
        self.assertNotIn('@', text)
        self.assertIn('G1 OPEN', text)

    def test_skip_disabled(self):
        self.apis = ['cloudfunctions']
        self.assertEqual(self.summary().count('SKIPPED'), 2)
        self.assertEqual(self.labels, ['functions'])

    def test_wrong_project(self):
        self.number = '1'
        with self.assertRaisesRegex(SystemExit, 'mismatch'):
            self.summary()
        self.assertEqual(self.labels, [])
