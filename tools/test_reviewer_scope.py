import contextlib
import io
import unittest
import reviewer_scope as r


class ScopeTest(unittest.TestCase):
    def simulate(self, issue=''):
        def fake(*a):
            if a[1]=='describe':
                return dict(projectId=r.PROJECT,projectNumber=r.NUMBER,lifecycleState='ACTIVE')
            if a[1]=='get-ancestors':
                return [dict(type='project',id=r.NUMBER)] + ([{}] if issue=='parent' else [])
            if a[1]=='service-accounts':
                if a[2]=='describe':
                    return dict(projectId=r.PROJECT,email=r.EMAIL,uniqueId='123')
                if a[2]=='keys':
                    return ['key'] if issue=='key' else []
                if a[2]=='get-iam-policy':
                    return dict(bindings=['caller'] if issue=='caller' else [])
            if a[1]=='roles' and a[2]=='describe':
                if a[3]==r.ROLE_ID:
                    return dict(name=r.ROLE,stage='GA',includedPermissions=[] if issue=='role' else r.EXPECTED)
                return dict(name=a[3],includedPermissions=['iam.serviceAccounts.getAccessToken'])
            if a[1]=='get-iam-policy':
                members={'public':'allUsers','group':'group:review@example.test','drift':r.MEMBER}
                return dict(etag='one',bindings=[dict(role=r.ROLE,members=[r.MEMBER]),
                    dict(role='roles/iam.serviceAccountTokenCreator',
                         members=[members.get(issue,'serviceAccount:private@example.test')])])
            self.fail(a)
        output=io.StringIO()
        with contextlib.redirect_stdout(output):
            r.inspect(fake)
        return output.getvalue()

    def test_redacted_authority(self):
        result=self.simulate()
        self.assertIn('roles/iam.serviceAccountTokenCreator unconditional members 1',result)
        self.assertNotIn('@',result)
        self.assertIn('No grants made',result)

    def test_uncertainty_blocks(self):
        for issue in ('parent','key','caller','role','public','group','drift'):
            with self.subTest(issue=issue),self.assertRaises(SystemExit):
                self.simulate(issue)
