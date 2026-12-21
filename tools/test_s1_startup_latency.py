"""New deadline counterexamples for the proposed Workflows port.

Exercise only the repository's stop path against a virtual clock and fake
transport. These times are chosen inputs, never Google latency measurements.
"""
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'verification' / 's1'))
import test_startup


class Latency(unittest.TestCase):
    def model(self, request_seconds, visibility_lag):
        target = test_startup.Startup()
        target.setUp()
        target.now = 5  # Original trigger at t=0, noticed at the next poll.
        target.drain = False
        target.visible_at = None
        fake = target.request

        def delayed(method, url, **opts):
            self.assertLess(request_seconds, opts['timeout'])
            target.sleep(request_seconds)
            if method == 'POST':
                target.visible_at = target.now + visibility_lag
            elif target.visible_at is not None and target.now >= target.visible_at:
                target.execution.update(completionTime='done', cancelledCount=1)
            return fake(method, url, **opts)

        target.request = delayed
        return target

    def test_fast_readback_inside_deadline(self):
        t = self.model(1.9, 10)
        self.assertTrue(t.recover()['terminal'])
        self.assertEqual(t.posts, 1)
        self.assertAlmostEqual(t.now, 28.9)

    def test_individual_http_timeouts_cannot_prove_overall_deadline(self):
        t = self.model(1.9, 15)
        with self.assertRaises((TimeoutError, ValueError)):
            t.recover()
        self.assertEqual(t.posts, 1)
        self.assertAlmostEqual(t.visible_at, 27.6)
        self.assertAlmostEqual(t.now, 31.8)

    def test_faster_requests_cannot_bound_platform_delay(self):
        t = self.model(0.1, 26)
        with self.assertRaises((TimeoutError, ValueError)):
            t.recover()
        self.assertEqual(t.posts, 1)
        self.assertGreater(t.visible_at, 30)
