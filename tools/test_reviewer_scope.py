import contextlib
import io
import unittest
import reviewer_scope as r


class ScopeTest(unittest.TestCase):
    def simulate(self, issue=''):
        def fake(*a):
            if a[1]=='describe':
                project = dict(projectId=r.PROJECT,projectNumber=r.NUMBER,lifecycleState='ACTIVE')
                if issue=='hidden':
                    project['parent'] = {'type':'folder','id':'private-parent'}
                return project
            if a[1]=='get-ancestors':
                node = dict(type='project',id=r.NUMBER)
                if issue=='slug':
                    return [dict(type='project',id=r.PROJECT)]
                if issue=='wrapped':
                    return {'ancestor':[{'resourceId':node}]}
                if issue=='wrong':
                    return [dict(type='project',id='other')]
                if issue=='ambiguous':
                    return [dict(type='folder',resourceId=node)]
                if issue=='empty':
                    return []
                return [node] + ([dict(type='organization',id='private-parent')] if issue=='parent' else [])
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

    def test_project_formats(self):
        for issue in ('slug','wrapped'):
            self.assertIn('READ ONLY complete', self.simulate(issue))

    def test_uncertainty_blocks(self):
        for issue in ('wrong','hidden','ambiguous','empty','parent','key','caller','role','public','group','drift'):
            with self.subTest(issue=issue),self.assertRaises(SystemExit):
                self.simulate(issue)
