import contextlib
import io
import unittest
from unittest.mock import Mock
import g1_backend_history as history


class BackendHistory(unittest.TestCase):
    def setUp(self):
        self.project = dict(projectId='boustio-staging', projectNumber=1035453677284, lifecycleState='ACTIVE')

    def report(self, rows):
        call = Mock(side_effect=[self.project, [{'timestamp': history.CONTROL}], rows])
        with contextlib.redirect_stdout(io.StringIO()) as output:
            history.inspect(call)
        args = call.call_args.args
        self.assertEqual(args[:2], ('logging', 'read'))
        self.assertIn('projects/boustio-staging/logs/cloudaudit.googleapis.com%2Factivity', args[2])
        self.assertNotIn('resourceName', args[-1])
        return output.getvalue()

    def test_empty_is_not_clearance(self):
        self.assertIn('G1 OPEN', self.report([]))

    def test_redacted_lifecycle(self):
        payload = dict(serviceName='run.googleapis.com', methodName='google.cloud.run.v2.Services.CreateService',
                       resourceName='private')
        rows = [dict(protoPayload=payload, operation=op) for op in [{}, {'first': True}, {'last': True}]]
        rows.append(dict(protoPayload=dict(payload, status={'code': 7}), operation={'last': True}))
        rows.append(dict(protoPayload=dict(serviceName='cloudfunctions.googleapis.com',
                                           methodName='google.cloud.functions.v1.CloudFunctionsService.DeleteFunction')))
        output = self.report(rows)
        for text in ['Visible lifecycle entries 5', 'start 1', 'final/no-error-reported 1',
                     'error 1', 'Functions DeleteFunction other/unknown 1']:
            self.assertIn(text, output)
        self.assertNotIn('private', output)

    def test_truncated_or_invalid(self):
        for rows in ({}, [{}] * history.LIMIT):
            with self.assertRaises(SystemExit):
                self.report(rows)

    def test_mismatch(self):
        self.project['projectNumber'] = 0
        with self.assertRaisesRegex(SystemExit, 'mismatch'):
            self.report([])

    def test_control_required(self):
        for rows in ([], None, [{'timestamp': 'unexpected'}]):
            call = Mock(side_effect=[self.project, rows])
            with self.assertRaisesRegex(SystemExit, 'control'):
                history.inspect(call)
            self.assertEqual(call.call_count, 2)

    def test_project_creation_limits_scan(self):
        self.project['createTime'] = '2026-12-01T01:02:03.567Z'
        call = Mock(side_effect=[self.project, [{'timestamp': history.CONTROL}], []])
        with contextlib.redirect_stdout(io.StringIO()):
            history.inspect(call)
        query = call.call_args.args[2]
        self.assertIn('timestamp>="2026-12-01T01:02:03Z"', query)
        self.assertNotIn('=~', query)

    def test_non_lifecycle_entries(self):
        output = self.report([dict(protoPayload=dict(serviceName='run.googleapis.com',
                                                      methodName='SetIamPolicy'))])
        self.assertIn('other admin method unclassified 1', output)
        self.assertIn('Visible lifecycle entries 0', output)

    def test_redacted_errors(self):
        from unittest.mock import patch
        import subprocess
        with patch.object(history.subprocess, 'run') as run:
            run.side_effect = subprocess.CalledProcessError(1, 'private', stderr=b'PERMISSION_DENIED private')
            for args, stage in [(('projects',), 'project'), (('logging','--limit=1'), 'control'),
                                (('logging',), 'history')]:
                with self.assertRaises(SystemExit) as error:
                    history.read(*args)
                self.assertEqual(str(error.exception), f'UNVERIFIED · {stage} · PERMISSION_DENIED')
