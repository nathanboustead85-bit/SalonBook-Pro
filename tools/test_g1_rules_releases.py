import unittest
from pathlib import Path
import g1_rules_releases as rules


class ReleaseEvidence(unittest.TestCase):
    def setUp(self):
        self.rows = [dict(name=rules.RELEASE + suffix, updateTime='2026-12-20T01:00:00Z',
                          rulesetName=rules.PROJECT + '/rulesets/' + str(index))
                     for index, suffix in enumerate(['', '/boustio-synthetic'])]
        root = Path(__file__).resolve().parents[1]
        self.sources = [(root / 'security/candidates/phase57-9-firestore.rules').read_bytes()[:-1].decode(),
                        (root / 'tests/firestore-rule-evidence.cjs').read_text().split('const named=`')[1].split('`')[0]]
        self.reads = 0

    def get(self, path):
        if path == rules.PROJECT + '/releases':
            self.reads += 1
            return dict(releases=self.rows)
        self.assertIn(path, [row['rulesetName'] for row in self.rows])
        return dict(name=path, source=dict(files=[dict(content=self.sources[int(path[-1])])]))

    def test_match_both(self):
        report = rules.compare(self.get)
        self.assertEqual(self.reads, 2)
        self.assertEqual(len(report), 2)
        for line in report:
            self.assertIn('MATCH', line)
            self.assertNotIn('rules_version', line)

    def test_byte_change(self):
        self.sources[1] += '\n'
        with self.assertRaisesRegex(SystemExit, 'source differs'):
            rules.compare(self.get)

    def test_staging_only(self):
        self.rows[0]['rulesetName'] = 'projects/other/rulesets/0'
        with self.assertRaises(ValueError):
            rules.compare(self.get)

    def test_incomplete_or_duplicate(self):
        with self.assertRaises(ValueError):
            rules.compare(lambda _: dict(releases=self.rows, nextPageToken='more'))
        self.rows.append(self.rows[0])
        with self.assertRaises(ValueError):
            rules.compare(self.get)

    def test_release_changed(self):
        def changed(path):
            if self.reads:
                self.rows[0]['updateTime'] = '2026-12-21T01:00:00Z'
            return self.get(path)
        with self.assertRaisesRegex(SystemExit, 'release changed'):
            rules.compare(changed)
