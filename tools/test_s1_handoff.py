"""New boundary cases only. No cloud or GitHub access."""
import unittest
from s1_handoff import overlap


class Handoff(unittest.TestCase):
    def setUp(self):
        self.sid='abc123abc123'
        def record(source,t):
            return dict(session=self.sid,at=t,measuredMs=t,ownerAtMs=1000,expiresMs=31000,
                        stop=False,inventoryMatched=True,alarmHealthy=True,cancelReady=True,
                        source=source,uploadSettled=t>=6000,inventorySha256='a'*64)
        self.old=[record('startup',t) for t in (1000,6000,11000,16000)]
        self.new=[record('cloud',t) for t in (9500,13500,18000)]

    def verify(self):
        return overlap(self.sid,2000,12000,self.old,self.new)

    def test_bracketed_handoff_never_authorizes(self):
        self.assertEqual(self.verify(),dict(observedOverlapMs=6500,deploymentAuthorized=False))

    def test_starting_late_or_retiring_early(self):
        for a,b in ((self.old[1:],self.new),(self.old[:-1],self.new),(self.old,self.new[1:])):
            with self.assertRaises(ValueError):
                overlap(self.sid,2000,12000,a,b)

    def test_shared_failure_and_discontinuity(self):
        for patch in (dict(stop=True),dict(uploadSettled=False),dict(inventorySha256='b'*64),
                      dict(cancelReady=False),dict(at=11500),dict(alarmHealthy=False),
                      dict(session='other'),dict(expiresMs=11000),dict(measuredMs=1000)):
            with self.subTest(patch=patch),self.assertRaises(ValueError):
                a=[dict(row,**patch) if i==2 else row for i,row in enumerate(self.old)]
                overlap(self.sid,2000,12000,a,self.new)
        for row in self.new:
            row['source']='STARTUP'
        with self.assertRaises(ValueError):
            self.verify()

    def test_stale_between_good_polls(self):
        self.new[0]['measuredMs']=2000
        with self.assertRaises(ValueError):
            self.verify()

    def test_exact_expiry_cannot_be_bridged_by_later_heartbeat(self):
        self.old[1]['expiresMs']=11000
        with self.assertRaises(ValueError):
            self.verify()

    def test_owner_consent_expiry_during_transfer(self):
        for trace in (self.old,self.new):
            for row in trace:
                row['at']+=18000
                row['measuredMs']+=18000
                row['expiresMs']=45000
            trace[-1]['ownerAtMs']=trace[-1]['at']
        with self.assertRaises(ValueError):
            overlap(self.sid,20000,30000,self.old,self.new)
