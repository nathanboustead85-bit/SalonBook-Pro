import unittest
import g1_compare_routes as g

CONDITION = """
assertion.repository_id == '1438383994' && assertion.repository_owner_id == '346351662' &&
assertion.repository == 'nathanboustead85-bit/SalonBook-Pro' &&
assertion.sub == 'repo:nathanboustead85-bit@346351662/SalonBook-Pro@1438383994:environment:boustio-staging' &&
assertion.event_name == "workflow_dispatch" && (
 (assertion.ref == 'refs/heads/boustio-staging-identity' &&
 assertion.workflow_ref == 'nathanboustead85-bit/SalonBook-Pro/.github/workflows/boustio-staging-identity.yml@refs/heads/boustio-staging-identity')
 ||
 (assertion.ref == 'refs/heads/boustio-release-integration' &&
 assertion.workflow_ref == 'nathanboustead85-bit/SalonBook-Pro/.github/workflows/staging-runtime-iam-probe.yml@refs/heads/boustio-release-integration')
)
"""


class RecordedRoutes(unittest.TestCase):
    def check(self, expr, **changes):
        data = dict(name=g.NAME, state='ACTIVE', oidc=dict(issuerUri='https://token.actions.githubusercontent.com'),
                    attributeMapping={'google.subject':'assertion.sub'}, attributeCondition=expr)
        return g.matches({**data, **changes})

    def test_two_routes(self):
        self.assertTrue(self.check(CONDITION))
        self.assertTrue(self.check(CONDITION.replace('"', "'").replace(' ', '')))

    def test_each_constraint_and_pairing(self):
        for key in ('1438383994','346351662','SalonBook-Pro','environment:boustio-staging','workflow_dispatch',
                    'boustio-staging-identity','boustio-release-integration','staging-runtime-iam-probe.yml',
                    'boustio-staging-identity.yml'):
            self.assertFalse(self.check(CONDITION.replace(key, 'other', 1)), key)
        for expr in (CONDITION+' || true', CONDITION.replace('&&','||',1),
                     CONDITION.replace('&& (','&& ',1).rstrip()[:-1],CONDITION.replace('||','&&')):
            self.assertFalse(self.check(expr))

    def test_changed_provider(self):
        self.assertFalse(self.check(CONDITION, disabled=True))
        self.assertFalse(self.check(CONDITION, attributeMapping={'google.subject':'assertion.repository'}))
