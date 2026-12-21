from pathlib import Path
import unittest
import g1_inspector_match as g


class Inspector(unittest.TestCase):
    def test_intended_workflows(self):
        for pool, provider, workflow in g.POOLS.values():
            path = Path(__file__).resolve().parents[1] / '.github/workflows' / (workflow + '.yml')
            self.assertIn(g.ROOT + pool + '/providers/' + provider, path.read_text())

    def test_exact_grants(self):
        for label in ('calendar', 'writer'):
            grants = [dict(role=g.USER, members=[g.member(label)])]
            if label == 'calendar':
                grants.insert(0, dict(role=g.VIEWER, members=[g.member('inspector')]))
            policy = dict(etag='sample', bindings=grants)
            self.assertTrue(g.direct(policy, label))
            grants[0]['condition'] = {}
            self.assertFalse(g.direct(policy, label))
            del grants[0]['condition']
            grants[0]['members'][0] += '-different'
            self.assertFalse(g.direct(policy, label))

    def test_project_comparison(self):
        policy = dict(etag='sample', bindings=[dict(role=g.INSPECTOR, members=[g.member('inspector')])])
        self.assertTrue(g.inspector(policy))
        policy['bindings'].append(dict(role=g.USER, members=[g.member('inspector')]))
        self.assertFalse(g.inspector(policy))

    def test_viewer(self):
        role = dict(name=g.VIEWER, includedPermissions=['iam.serviceAccounts.get'])
        self.assertTrue(g.viewer(role))
        role['includedPermissions'].append('iam.serviceAccounts.getAccessToken')
        self.assertFalse(g.viewer(role))

    def test_restrictions(self):
        workflow = g.POOLS['writer'][2]
        values = dict(repository_id='1438383994', repository_owner_id='346351662',
                      ref='refs/heads/boustio-release-integration', environment='boustio-staging',
                      event_name='workflow_dispatch', workflow_ref='nathanboustead85-bit/SalonBook-Pro/.github/workflows/'
                      + workflow + '.yml@refs/heads/boustio-release-integration')
        clauses = [f"assertion.{k} == '{v}'" for k,v in values.items()]
        def match(parts):
            return g.restrictions(' && '.join(parts), workflow).endswith('matched')
        self.assertTrue(match(clauses))
        for i in range(len(clauses)):
            self.assertFalse(match(clauses[:i]+clauses[i+1:]))
            self.assertFalse(match(clauses[:i]+[clauses[i]+' || true']+clauses[i+1:]))
        self.assertFalse(match(clauses+clauses))

    def test_provider_checks(self):
        pool, provider, _ = g.POOLS['calendar']
        name = g.ROOT + pool + '/providers/' + provider
        info = dict(name=g.ROOT+pool, state='ACTIVE')
        p = dict(name=name, state='ACTIVE', oidc=dict(issuerUri='https://token.actions.githubusercontent.com'),
                 attributeMapping={'google.subject':'assertion.sub'})
        def run(rows):
            replies = iter([info, rows, p])
            return g.provider('calendar', lambda *args: next(replies))
        self.assertIn('manual', run([p]))
        with self.assertRaises(ValueError):
            run([p,p])
        p['disabled'] = True
        with self.assertRaises(ValueError):
            run([p])
