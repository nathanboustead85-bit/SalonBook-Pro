from unittest import TestCase
from tempfile import TemporaryDirectory
from pathlib import Path
import json
import owner_snapshot as snap
from controller import Observer


class Operator(TestCase):
    def setUp(self):
        folder=TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root=Path(folder.name)
        self.base={'executionUid':'one','session':'123456abcdef','continue':True}
        self.feed=Observer(self.root,self.base)
        self.write('telemetry',dict(self.base,ownerAtMs=9999))
        self.write('presence',dict(self.base,ownerAtMs=100))

    def write(self,name,value):
        target=self.root/(name+'.json')
        target.write_text(json.dumps(value))
        target.chmod(0o600)

    def test_separate_signal(self):
        self.assertEqual(self.feed()['ownerAtMs'],100)
        self.write('presence',dict(self.base,ownerAtMs=99))
        with self.assertRaises(ValueError):
            self.feed()

    def test_session_and_stop(self):
        self.write('presence',dict(self.base,executionUid='other',ownerAtMs=100))
        with self.assertRaises(ValueError):
            self.feed()
        self.write('presence',dict(self.base,ownerAtMs=100))
        (self.root/'STOP').touch()
        with self.assertRaises(ValueError):
            self.feed()

    def test_link_refused(self):
        file=self.root/'presence.json'
        file.unlink()
        file.symlink_to(self.root/'telemetry.json')
        with self.assertRaises(OSError):
            self.feed()


class Snapshot(TestCase):
    def call(self,*args):
        if args[:2]==('projects','describe'):
            return dict(projectId=snap.PROJECT,projectNumber=snap.NUMBER,lifecycleState='ACTIVE')
        if args[0]=='services':
            return [{'config':{'name':k+'.googleapis.com'}} for k in ('serviceusage','iam','cloudfunctions','firestore')]
        if args[0]=='functions':
            return [{'name':'private/stagingCalendar'}]
        if args[0]=='firestore':
            return dict(name='projects/boustio-staging/databases/boustio-synthetic',locationId='europe-west2',freeTier=False)
        if args[0]=='iam':
            return [{'email':'private@example.invalid'}]
        if args[1]=='get-iam-policy':
            return dict(version=3,etag='private-etag',bindings=[dict(role='private',members=['user:private'])])
        raise AssertionError()

    def test_static_summary(self):
        output=' '.join(snap.snapshot(self.call))
        self.assertNotIn('private',output)
        self.assertIn('collisions 1',output)
        self.assertIn('unlisted',output)

    def test_wrong_project(self):
        with self.assertRaises(ValueError):
            snap.snapshot(lambda *args:dict(projectId='wrong'))


class Activation(TestCase):
    def test_no_deployment_authority(self):
        import activation as a
        self.assertIsNone(a.APPROVED_RECORD_SHA256)
        with self.assertRaises(ValueError):
            a.activate(b'{"deploymentApproved":true}')
        self.assertEqual(a.review(),a.review())

    def test_retained_controls(self):
        import activation as a
        r=dict(project='boustio-staging',region='europe-west2',database='boustio-synthetic',
               controllerEmail='s1-controller@boustio-staging.iam.gserviceaccount.com',scope='S1-private',governance='R1',externalReviewer='none-known',
               independentApproval=False,residualRiskAccepted=True,deploymentApproved=True,stopVerified=True,billingVerified=True,
               effectivePolicyReviewed=True,cleanupApproved=True,seedApproved=True,
               externalRequirementsMet=True,syntheticWritesApproved=False,startMs=1,endMs=900001,
               totalUpperPence=500,routineUpperPence=400,session='abababababab',cidr='10.240.0.0/26',
               imageDigest='f'*64,generation='1',sourceSha256=a.digest(a.review_zip()),
               toolingSha256=a.digest(a.archive(a.code())))
        r.update({k:'test-'+k for k in a.REFS})
        r['notificationProof']=dict(project='boustio-staging',currency='GBP',budgetPence=1000,
            kind='actual',thresholdPence=500,channelMatched=True,scopeMatched=True,eventMs=1000,receivedMs=1200,
            eventRef='event-1',receiptRef=r['notificationReference'])
        self.assertNotIn('job',a.validate(r,0))
        from temporary_host import IDENTITY
        hosted=dict(r,controllerHost='temporary-job',controllerEmail=IDENTITY)
        with self.assertRaises(ValueError):
            a.validate(hosted,0)
        self.assertNotIn('controllerJob',a.validate(dict(hosted,temporaryHostApproved=True),0))
        for change in [dict(governance='unapproved'),dict(externalReviewer='required'),
                       dict(externalReviewer='unknown'),dict(independentApproval=True),
                       dict(residualRiskAccepted=False),dict(governanceReference=r['ownerDecision']),
                       dict(independentDecision=r['ownerDecision']),dict(totalUpperPence=501),
                       dict(database='(default)'),dict(endMs=900002),dict(stopVerified=False),
                       dict(externalRequirementsMet=False),dict(toolingSha256='0'*64)]:
            with self.assertRaises(ValueError):
                a.validate(dict(r,**change),0)
