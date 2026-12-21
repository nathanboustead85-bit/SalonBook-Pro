import contextlib
import io
import unittest
from unittest.mock import Mock
import g1_backend_history as history


class BackendHistory(unittest.TestCase):
    def setUp(self):
        self.project = dict(projectId='boustio-staging', projectNumber=1035453677284, lifecycleState='ACTIVE')

    def report(self, rows):
        call = Mock(side_effect=[self.project, rows])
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
