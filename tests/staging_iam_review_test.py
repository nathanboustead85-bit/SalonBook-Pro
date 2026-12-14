import copy
import json
from pathlib import Path
import unittest
from unittest.mock import patch
from security import staging_iam_review as review

ROOT = Path(__file__).resolve().parents[1]


def decision(url, body):
    assert url == review.TROUBLESHOOT
    q = body["accessTuple"]
    granted = q["fullResourceName"].endswith("/boustio-synthetic") and q["permission"] in (
        "datastore.entities.create", "datastore.entities.update",
        "datastore.entities.get", "datastore.databases.get")
    return 200, {"accessTuple": copy.deepcopy(q),
                 "overallAccessState": "CAN_ACCESS" if granted else "CANNOT_ACCESS",
                 "allowPolicyExplanation": {"allowAccessState": "ALLOW_ACCESS_STATE_" +
                                             ("GRANTED" if granted else "NOT_GRANTED")},
                 "denyPolicyExplanation": {"denyAccessState": "DENY_ACCESS_STATE_NOT_DENIED"}}


class Review(unittest.TestCase):
    def test_contract(self):
        plan = json.loads((ROOT / "staging-backend/writer-permission-plan.json").read_text())
        rows = review.verify(decision)
        self.assertEqual(len(rows), 12)
        for db in ("boustio-synthetic", "(default)"):
            name = "projects/boustio-staging/databases/" + db
            subset = [r for r in rows if r["fullResourceName"] == "//firestore.googleapis.com/" + name]
            self.assertEqual(len(subset), 6)
            self.assertEqual({r["permission"] for r in subset if r["expected"] == "CAN_ACCESS"},
                             set(plan["proposedPermissions"]) if db == "boustio-synthetic" else set())
            for action in ("create", "update", "delete"):
                self.assertEqual(sum(r["permission"] == "datastore.entities." + action for r in subset), 1)
            for r in subset:
                self.assertEqual(r["outcome"], "MATCH")
                self.assertEqual(r["principal"], plan["identity"])
                self.assertEqual(r["conditionContext"]["resource"], {
                    "name": name, "service": "firestore.googleapis.com", "type": "firestore.googleapis.com/Database"})

    def test_unknown_and_incomplete_never_pass_as_denial(self):
        for change in ({"overallAccessState": "UNKNOWN_INFO"}, {"overallAccessState": "UNKNOWN_CONDITIONAL"},
                       {"overallAccessState": None}, {"accessTuple": {}}, {"allowPolicyExplanation": {}},
                       {"denyPolicyExplanation": {"denyAccessState": "DENY_ACCESS_STATE_UNKNOWN_INFO"}},
                       {"error": {}}, {"overallAccessState": "UNRECOGNISED"}):
            def bad(url, body):
                return 200, {**decision(url, body)[1], **change}
            self.assertTrue(all(x["outcome"] == "UNVERIFIED" for x in review.verify(bad)))
        for status in (401, 403, 429, 501, "REQUEST_FAILED"):
            rows = review.verify(lambda *_: (status, {}))
            self.assertEqual(len(rows), 12)
            self.assertTrue(all(r["outcome"] == "UNVERIFIED" for r in rows))

    def test_wrong_grant_and_conditional_retest(self):
        def wrong(url, body):
            code, result = decision(url, body)
            result["overallAccessState"] = "CAN_ACCESS"
            result["allowPolicyExplanation"]["allowAccessState"] = "ALLOW_ACCESS_STATE_GRANTED"
            return code, result
        with patch.object(review.time, "sleep") as wait:
            first = review.verify(wrong)
            wait.assert_not_called()
            self.assertTrue(all(r["outcome"] == "MISMATCH" for r in first[6:]))
            rows = review.verify(wrong, True)
            wait.assert_called_once_with(300)
            self.assertEqual(len(rows), 24)
            self.assertEqual(rows[-1]["attempt"], 2)

    def test_audit_pages_redaction_and_delegation(self):
        calls = []
        def logs(url, body):
            self.assertEqual(url, review.LOGS)
            calls.append(body)
            if len(calls) == 1:
                return 200, {"nextPageToken": "page2"}
            self.assertEqual(body["pageToken"], "page2")
            return 200, {"entries": [{"timestamp": "2026-12-01T12:00:00Z", "protoPayload": {
                "authenticationInfo": {"principalEmail": review.ADMIN,
                    "serviceAccountDelegationInfo": [{"firstPartyPrincipal": {"principalEmail": review.WRITER}}]},
                "resourceName": "projects/-/serviceAccounts/" + review.WRITER,
                "request": {"payload": "DO_NOT_EXPORT"}, "status": {"code": 7}}}]}
        report = review.audit(logs, "start", "end")
        self.assertEqual(calls[0]["resourceNames"], ["projects/boustio-staging"])
        self.assertIn("iam.serviceAccounts.signBlob", calls[0]["filter"])
        self.assertNotIn("DO_NOT_EXPORT", json.dumps(report))
        event = report["events"][0]
        self.assertTrue(event["adminCaller"])
        self.assertEqual(event["delegates"], [review.WRITER])
        self.assertEqual(event["target"], review.WRITER)
        self.assertEqual(event["statusCode"], 7)

    def test_blind_spots(self):
        for status, page in ((403, {}), (200, {}), (200, {"nextPageToken": "loop"})):
            report = review.audit(lambda *_: (status, page), "start", "end")
            self.assertNotEqual(report["coverage"], "VISIBLE_PAGES_ONLY")
            self.assertEqual(report["dependencyReview"], "REQUIRED")

    def test_guardrails(self):
        workflow = (ROOT / ".github/workflows/staging-booking-writer-verification.yml").read_text()
        self.assertNotIn(":testIamPermissions", workflow)
        self.assertIn(":batchGet", workflow)
        self.assertIn("verify_denied(check, status, payload)", workflow)
        self.assertNotIn("  policy:\n", workflow)
        workflow = (ROOT / ".github/workflows/staging-runtime-iam-probe.yml").read_text()
        self.assertIn("security/staging_iam_review.py", workflow)
        policy = workflow.split("  policy:\n")[1]
        self.assertIn("github.event_name == 'workflow_dispatch'", policy)
        self.assertNotIn("service_account:", policy)
        self.assertNotIn("WRITER_ACCESS_TOKEN", policy)
        self.assertEqual(review.client("")(review.LOGS, {}), ("NO_REVIEWER_CREDENTIAL", {}))

        for required in ("environment: boustio-staging", "id-token: write",
                         "staging-runtime-iam-probe.yml@refs/heads/boustio-release-integration",
                         "workloadIdentityPools/boustio-github-staging/providers/github-actions",
                         "steps.reviewer.outputs.auth_token", "steps.reviewer.outcome",
                         "set -euo pipefail", "python3 -I security/staging_iam_review.py"):
            self.assertIn(required, policy)
        self.assertLess(policy.index("Unexpected identity claim"), policy.index("id: reviewer"))

    def test_federation_failure_and_missing_output(self):
        for outcome, token, reason in (("failure", "discard", "FEDERATION_NOT_SUCCESSFUL"),
                                       ("success", "", "MISSING_AUTH_OUTPUT")):
            env = {"GITHUB_ACTIONS": "true", "REVIEWER_AUTH_OUTCOME": outcome,
                   "REVIEWER_TOKEN": token}
            with patch.dict(review.os.environ, env, clear=True), patch("sys.argv", ["review"]), \
                    patch("builtins.print") as output, patch.object(review.subprocess, "check_output") as cli:
                self.assertEqual(review.main(), 1)
                cli.assert_not_called()
                report = json.loads(output.call_args.args[0])
                self.assertEqual(report["reviewerCredential"], reason)
                self.assertEqual(len(report["checks"]), 12)
                self.assertTrue(all(row["outcome"] == "UNVERIFIED" for row in report["checks"]))
                self.assertEqual(report["signBlob"]["coverage"], "UNVERIFIED")
                self.assertNotIn("discard", json.dumps(report))
