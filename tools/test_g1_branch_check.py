import json
import unittest
import g1_branch_check as g


class BranchCheck(unittest.TestCase):
    def setUp(self):
        self.detail = dict(json.loads(g.TEMPLATE.read_text()), id=42)
        self.branch = dict(name=g.BRANCH, protected=True)
        self.active = [dict(row, ruleset_id=42) for row in self.detail['rules']]
        self.replies = {'':dict(id=1438383994,owner=dict(id=346351662)),
                        '/branches/'+g.BRANCH:self.branch,
                        '/rules/branches/'+g.BRANCH:self.active,
                        '/rulesets/42':self.detail}

    def result(self):
        return g.check(self.replies.__getitem__).split()[0]

    def test_import_and_unprotected(self):
        self.assertEqual(self.result(), 'MATCH')
        self.active.clear()
        self.branch['protected'] = False
        self.assertEqual(self.result(), 'OPEN')

    def test_unrelated_or_partial_protection(self):
        self.active[1]['ruleset_id'] = 41
        self.assertEqual(self.result(), 'REVIEW')
        self.active.pop()
        self.assertEqual(self.result(), 'REVIEW')

    def test_bypass_hidden_or_present(self):
        del self.detail['bypass_actors']
        self.assertEqual(self.result(), 'REVIEW')
        self.detail['bypass_actors'] = [{'actor_id':1}]
        self.assertEqual(self.result(), 'REVIEW')

    def test_different_target_or_inactive(self):
        self.detail['enforcement'] = 'evaluate'
        self.assertEqual(self.result(), 'REVIEW')
        self.detail['enforcement'] = 'active'
        self.detail['conditions']['ref_name']['include'].append('refs/heads/main')
        self.assertEqual(self.result(), 'REVIEW')
