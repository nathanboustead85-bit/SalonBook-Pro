from datetime import datetime, timezone
from unittest import TestCase
from spend import assess

NOW = datetime(2026, 12, 21, 9, 0, tzinfo=timezone.utc)


class Exposure(TestCase):
    def check(self, expected, **changes):
        snapshot = dict(scope='boustio-staging', currency='GBP', billingAsOfUTC='2026-12-21T09:00:00Z',
                        postedPence=0, unpostedUpperPence=0, nextActionUpperPence=12,
                        cleanupUpperPence=1, reviewedThroughPence=0, reviewReferences=[],
                        telemetryVerified=True)
        self.assertTrue(assess({**snapshot, **changes}, NOW)['decision'].startswith(expected))

    def test_reviews(self):
        self.check('Within', nextActionUpperPence=400, cleanupUpperPence=100)
        self.check('HOLD', nextActionUpperPence=400, cleanupUpperPence=101)
        self.check('HOLD', nextActionUpperPence=400, unpostedUpperPence=1)
        for step in range(1,3):
            prior = dict(reviewedThroughPence=step*500, reviewReferences=['R1','R2'][:step],
                         postedPence=(step+1)*500-20)
            self.check('Within', **prior)
            self.check('Checkpoint', **prior, unpostedUpperPence=8)
            self.check('HOLD', **prior, unpostedUpperPence=9)
        self.check('HOLD', reviewedThroughPence=1000, reviewReferences=['same','same'])

    def test_cleanup(self):
        prior = dict(reviewedThroughPence=1500, reviewReferences=['R1','R2','R3'])
        self.check('Within', **prior, postedPence=1600)
        self.check('STOP', **prior, postedPence=1689)
        self.check('STOP', **prior, postedPence=1500, cleanupUpperPence=500)

    def test_uncertainty(self):
        for patch in [dict(unpostedUpperPence=None),dict(postedPence=True),dict(currency='USD'),
                      dict(telemetryVerified=False),dict(billingAsOfUTC='2026-12-21T08:44:59Z'),
                      dict(billingAsOfUTC='2026-12-21T09:00:01Z'),dict(nextActionUpperPence=-1)]:
            self.check('HOLD', **patch)
