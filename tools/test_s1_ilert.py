import contextlib
import io
import json
import unittest
from unittest.mock import patch
import s1_ilert as a


class Drill(unittest.TestCase):
    def run_case(self, status=202, answer='1234', elapsed=9000, key='k'*36, delay=0):
        out = io.StringIO()
        with contextlib.ExitStack() as c:
            def mock(name, **opts):
                return c.enter_context(patch('s1_ilert.'+name, **opts))
            c.enter_context(contextlib.redirect_stdout(out))
            c.enter_context(a.warnings.catch_warnings())
            mock('sys.stdin.isatty', return_value=True)
            mock('sys.stderr.isatty', return_value=True)
            mock('resource.setrlimit')
            mock('signal.signal')
            mock('signal.alarm')
            mock('time.sleep')
            mock('time.monotonic_ns', side_effect=[0, 5*10**9+delay, 5*10**9+elapsed*10**6])
            mock('secrets.randbelow', return_value=234)
            mock('getpass.getpass', side_effect=[key, answer])
            http = mock('http.client.HTTPSConnection')
            conn = http.return_value
            conn.getresponse.return_value.status = status
            if status is None:
                conn.getresponse.side_effect = TimeoutError()
            try:
                rc = a.drill()
            except TimeoutError:
                rc = 1
            self.assertNotIn(key, out.getvalue())
            self.assertNotIn('1234', out.getvalue())
            return rc, out.getvalue(), http

    def test_alert_only(self):
        rc, text, http = self.run_case()
        self.assertEqual(rc, 0)
        self.assertIn('Under 10s', text)
        http.assert_called_once_with('api.ilert.com', timeout=5)
        call = http.return_value.request
        call.assert_called_once()
        method, path = call.call_args.args
        self.assertEqual((method, path), ('POST', '/api/events'))
        data = json.loads(call.call_args.kwargs['body'])
        self.assertEqual((data['eventType'],data['priority']), ('ALERT','HIGH'))
        self.assertTrue(data['summary'].startswith('1234'))

    def test_no_retry_or_redirect(self):
        for status in [None, 301, 401, 429, 500]:
            rc, _, http = self.run_case(status)
            self.assertEqual(rc, 1)
            http.return_value.request.assert_called_once()
            http.return_value.close.assert_called_once()

    def test_timing(self):
        for opts in [dict(answer=''), dict(answer='1235'), dict(elapsed=10000)]:
            self.assertNotIn('Under 10s', self.run_case(**opts)[1])

    def test_no_send(self):
        for opts in [dict(key='https://example.invalid'), dict(delay=10**9)]:
            self.run_case(**opts)[2].assert_not_called()
