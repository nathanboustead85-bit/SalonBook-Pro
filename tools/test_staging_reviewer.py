"""Offline fixtures only."""
import contextlib
import io
import unittest
import staging_reviewer as r


class ReviewerTest(unittest.TestCase):
    def simulate(self, issue="", apply=True):
        self.writes = []
        reads = 0
        def fake(*args):
            nonlocal reads
            cmd = " ".join(args[:3])
            if args[:2] == ("projects", "describe"):
                return dict(projectId=r.PROJECT, projectNumber="0" if issue=="project" else r.NUMBER,
                            lifecycleState="ACTIVE")
            if args[:2] == ("projects", "get-iam-policy"):
                reads += 1
                bindings = [dict(role="custom/original", members=["github"])]
                if reads == 3 and issue != "missing":
                    bindings.append(dict(role=r.ROLE, members=[r.MEMBER]))
                if reads == 3 and issue == "drift":
                    bindings[0]["members"].append("other")
                return dict(bindings=bindings, etag="changed" if reads>1 and issue=="etag" else "one")
            if args[:2] == ("iam", "list-testable-permissions"):
                self.assertEqual(args[2], "//cloudresourcemanager.googleapis.com/projects/boustio-staging")
                rows = [dict(name=perm) for perm in r.PERMISSIONS]
                if issue == "unsupported":
                    rows[0]["customRolesSupportLevel"] = "NOT_SUPPORTED"
                if issue == "disabled":
                    rows[0]["apiDisabled"] = True
                return rows[1:] if issue=="unlisted" else rows
            if "create" in args or "add-iam-policy-binding" in args:
                self.writes.append(args)
                return None
            if cmd == "iam roles list":
                return [{"name":r.ROLE}] if issue=="role" else []
            if cmd == "iam roles describe":
                return dict(name=r.ROLE, stage="GA", includedPermissions=r.PERMISSIONS+
                            (["write"] if issue=="extra" else []))
            if cmd == "iam service-accounts list":
                return [{"email":r.EMAIL}] if issue=="account" else []
            if cmd == "iam service-accounts describe":
                return dict(projectId=r.PROJECT, email=r.EMAIL, uniqueId="123")
            if cmd == "iam service-accounts keys":
                return ["key"] if issue=="keys" else []
            if cmd == "iam service-accounts get-iam-policy":
                return {"bindings":["grant"]} if issue=="caller" else {}
            self.fail(cmd)
        with contextlib.redirect_stdout(io.StringIO()):
            r.review(apply, fake, lambda _:None)

    def test_preflight(self):
        self.simulate(apply=False)
        self.assertEqual(self.writes, [])

    def test_fail_closed(self):
        for issue, writes in dict(unsupported=0,disabled=0,unlisted=0,project=0,role=0,account=0,extra=1,keys=2,caller=2,
                                  etag=2,drift=3,missing=3).items():
            with self.subTest(issue=issue):
                with self.assertRaises(ValueError):
                    self.simulate(issue)
                self.assertEqual(len(self.writes), writes)

    def test_narrow_scope(self):
        self.simulate()
        self.assertEqual(len(self.writes), 3)
        self.assertEqual(self.writes[-1], ("projects","add-iam-policy-binding","boustio-staging",
            "--member=serviceAccount:boustio-review-reader@boustio-staging.iam.gserviceaccount.com",
            "--role=projects/boustio-staging/roles/BoustioReviewMetadata","--condition=None"))
        self.assertNotIn("firebaseappcheck.services.list", r.PERMISSIONS)
        self.assertEqual(len(r.PERMISSIONS), 6)
        self.assertTrue(all(p.endswith((".get",".list",".getIamPolicy")) for p in r.PERMISSIONS))
        self.assertFalse(any("github" in str(step) for step in self.writes))
