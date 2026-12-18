import copy
import io
import json
from pathlib import Path
import unittest
from unittest.mock import patch
from security import staging_iam_review as review

DATA_LOG = "projects/boustio-staging/logs/cloudaudit.googleapis.com%2Fdata_access"
ROOT = Path(__file__).resolve().parents[1]


def decision(url, body):
    assert url == review.TROUBLESHOOT
    q = body["accessTuple"]
    granted = q["conditionContext"]["resource"]["name"].endswith("/boustio-synthetic") and q["permission"] in (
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
            subset = [r for r in rows if r["conditionContext"]["resource"]["name"] == name]
            self.assertEqual(len(subset), 6)
            self.assertEqual({r["permission"] for r in subset if r["expected"] == "CAN_ACCESS"},
                             set(plan["proposedPermissions"]) if db == "boustio-synthetic" else set())
            for action in ("create", "update", "delete"):
                self.assertEqual(sum(r["permission"] == "datastore.entities." + action for r in subset), 1)
            for r in subset:
                self.assertEqual(r["outcome"], "MATCH")
                self.assertEqual(r["fullResourceName"], "//cloudresourcemanager.googleapis.com/projects/boustio-staging")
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
            return 200, {"entries": [{"logName": DATA_LOG, "timestamp": "2026-12-01T12:00:00Z", "protoPayload": {
                "authenticationInfo": {"principalEmail": review.ADMIN,
                    "serviceAccountDelegationInfo": [{"firstPartyPrincipal": {"principalEmail": review.WRITER}}]},
                "resourceName": "projects/-/serviceAccounts/" + review.WRITER,
                "request": {"payload": "DO_NOT_EXPORT"}, "status": {"code": 7}}}]}
        report = review.audit(logs, "start", "end")
        self.assertEqual(calls[0]["resourceNames"], ["projects/boustio-staging"])
        self.assertIn('protoPayload.serviceName="iamcredentials.googleapis.com"', calls[0]["filter"])
        self.assertIn('protoPayload.methodName="SignBlob"', calls[0]["filter"])
        self.assertNotIn("DO_NOT_EXPORT", json.dumps(report))
        event = report["events"][0]
        self.assertTrue(event["adminCaller"])
        self.assertEqual(event["delegates"], [review.WRITER])
        self.assertEqual(event["target"], review.WRITER)
        self.assertEqual(event["statusCode"], 7)

    def test_signing_evidence_requires_successful_admin_call(self):
        event = {"logName": DATA_LOG, "timestamp": "2026-12-15T07:50:00.123456789Z", "protoPayload": {
            "serviceName": "iamcredentials.googleapis.com",
            "methodName": "google.iam.credentials.v1.IAMCredentials.SignBlob",
            "authenticationInfo": {"principalEmail": review.ADMIN},
            "resourceName": "projects/-/serviceAccounts/" + review.WRITER}}

        def collect(entry, **extra):
            def logs(url, query):
                self.assertIn('protoPayload.methodName="google.iam.credentials.v1.IAMCredentials.SignBlob"', query["filter"])
                self.assertIn('cloudaudit.googleapis.com%2Fdata_access', query["filter"])
                return 200, dict(entries=[entry], **extra)
            return review.audit(logs, "2026-12-15T07:40:33Z", "2026-12-15T08:00:00Z")

        self.assertTrue(review.signing_observed(collect(event)))
        event["protoPayload"]["methodName"] = "SignBlob"
        self.assertTrue(review.signing_observed(collect(event)))
        for status in ({"code": 7}, {"code": False}, {"code": "0"}, None, []):
            bad = copy.deepcopy(event)
            bad["protoPayload"]["status"] = status
            self.assertFalse(review.signing_observed(collect(bad)))
        for stamp in ("2026-02-31T07:40:33Z", "2026-12-15T08:00:00Z", "2026-12-15T07:40:32Z"):
            self.assertFalse(review.signing_observed(collect(dict(event, timestamp=stamp))))
        self.assertFalse(review.signing_observed(collect(event, nextPageToken=0)))
        for key in ("methodName", "serviceName"):
            bad = copy.deepcopy(event)
            bad["protoPayload"][key] = "unrelated"
            self.assertFalse(review.signing_observed(collect(bad)))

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

    def test_static_visibility(self):
        role = "projects/boustio-staging/roles/writer"
        grant = {"members": ["serviceAccount:" + review.WRITER], "role": role,
                 "condition": {"expression": review.CEL}}
        policy = {"etag": "fixture", "version": 3, "bindings": [grant],
                  "auditConfigs": [{"service": "iam.googleapis.com",
                                    "auditLogConfigs": [{"logType": "DATA_READ"}]}]}
        permissions = list(review.EXPECTED)

        def fixture(url, body):
            self.assertTrue(review.readonly(url, body))
            if url == review.ANCESTRY:
                return 200, {"ancestor": [{"resourceId": {"type": "project", "id": review.PROJECT}},
                                          {"resourceId": {"type": "folder", "id": "123"}}]}
            if url == review.LOG_ACCESS:
                return 200, {"permissions": [review.PRIVATE[0]]}
            if url.endswith("denypolicies"):
                return 200, {"policies": [{}]} if "folders" in url else {}
            if url.endswith("getIamPolicy"):
                self.assertEqual(body["options"]["requestedPolicyVersion"], 3)
                return 200, policy
            self.assertTrue(url.endswith(role))
            return 200, {"name": role, "includedPermissions": permissions}

        result = review.static_review(fixture)
        self.assertTrue(result["unexemptedDataReadObserved"])
        self.assertEqual(result["loggingAccess"], "UNVERIFIED")
        project, folder = result["scopes"]
        self.assertEqual(project["writerBinding"], "MATCH")
        self.assertEqual(folder["writerBinding"], "REVIEW_REQUIRED")
        self.assertEqual(folder["denyReview"], "REVIEW_REQUIRED")
        permissions.append("datastore.entities.delete")
        self.assertEqual(review.static_review(fixture)["scopes"][0]["writerBinding"], "MISMATCH")
        permissions.pop()
        grant.pop("condition")
        self.assertEqual(review.static_review(fixture)["scopes"][0]["unconditional"], 1)
        grant["condition"] = {"expression": review.CEL.replace(review.SYNTHETIC, "(default)")}
        self.assertEqual(review.static_review(fixture)["scopes"][0]["writerBinding"], "MISMATCH")
        policy["bindings"].append(grant)
        self.assertEqual(review.static_review(fixture)["scopes"][0]["writerBinding"], "MISMATCH")
        self.assertFalse(review.readonly(review.CRM + "/v3/projects/boustio-staging:setIamPolicy", {}))

    def test_calendar_and_context_evidence(self):
        rows = review.evaluate(lambda *_: (403, {}), calendar=True)
        self.assertEqual(len(rows), 10)
        self.assertEqual({r["fullResourceName"] for r in rows}, {review.FULL})
        self.assertEqual(sum(r["expected"] == "CAN_ACCESS" for r in rows), 2)

        def missing_context(url, body):
            code, response = decision(url, body)
            del response["accessTuple"]["conditionContext"]
            return code, response
        self.assertTrue(all(r["outcome"] == "UNVERIFIED" for r in review.verify(missing_context)))

    def test_calendar_rate_limit_is_bounded_and_recorded(self):
        with patch.object(review.time, "sleep") as wait:
            rows = review.evaluate(lambda *_: (429, {}), calendar=True)
            wait.assert_called_once_with(65)
        self.assertEqual(len(rows), 10)
        self.assertEqual(rows[0]["priorStatuses"], [429])
        self.assertTrue(all(r["outcome"] == "UNVERIFIED" for r in rows))
        self.assertTrue(all(not r["priorStatuses"] for r in rows[1:]))

    def test_ambiguous_signing_evidence_stays_unverified(self):
        name = "projects/-/serviceAccounts/" + review.WRITER
        base = {"serviceName": "iamcredentials.googleapis.com", "methodName": "SignBlob",
                "authenticationInfo": {"principalEmail": review.ADMIN}, "resourceName": name}

        def collect(payload, **fields):
            fields.setdefault("logName", DATA_LOG)
            event = dict(timestamp="2026-12-15T07:50:00Z", protoPayload=payload, **fields)
            return review.audit(lambda *_: (200, {"entries": [event]}),
                                "2026-12-15T07:40:33Z", "2026-12-15T08:00:00Z")

        self.assertTrue(review.signing_observed(collect(dict(base, request={"name": name}))))
        fallback = dict(base, request={"name": name})
        del fallback["resourceName"]
        self.assertTrue(review.signing_observed(collect(fallback)))
        self.assertTrue(review.signing_observed(collect(dict(base, status={}),
            logName="projects/boustio-staging/logs/cloudaudit.googleapis.com%2Fdata_access")))
        for chain in ("DO_NOT_EXPORT", {}, None, [None], [42]):
            auth = dict(base["authenticationInfo"], serviceAccountDelegationInfo=chain)
            report = collect(dict(base, authenticationInfo=auth))
            self.assertFalse(review.signing_observed(report))
            self.assertNotIn("DO_NOT_EXPORT", json.dumps(report))
        for payload in (dict(base, request={"name": "projects/-/serviceAccounts/" + review.ADMIN}),
                        dict(base, resourceName="person@fakegserviceaccount.com"),
                        dict(base, resourceName="https://example.invalid/" + review.WRITER),
                        dict(base, status={"message": "DO_NOT_EXPORT"}), ["DO_NOT_EXPORT"]):
            report = collect(payload)
            self.assertFalse(review.signing_observed(report))
            self.assertNotIn("DO_NOT_EXPORT", json.dumps(report))
        self.assertFalse(review.signing_observed(collect(base, logName="other-project")))

    def test_conflicting_caller_or_delegate_cannot_establish_signing(self):
        def observed(auth):
            payload = {"serviceName": "iamcredentials.googleapis.com", "methodName": "SignBlob",
                       "authenticationInfo": auth, "resourceName": "projects/-/serviceAccounts/" + review.WRITER}
            entry = {"logName": DATA_LOG, "timestamp": "2026-12-15T07:50:00Z", "protoPayload": payload}
            evidence = review.audit(lambda *_: (200, {"entries": [entry]}),
                                    "2026-12-15T07:40:33Z", "2026-12-15T08:00:00Z")
            self.assertNotIn("DO_NOT_EXPORT", json.dumps(evidence))
            return review.signing_observed(evidence)

        # Resource names and IAM member strings are not principalEmail values.
        for invalid in ("projects/-/serviceAccounts/" + review.ADMIN,
                        "//iam.googleapis.com/projects/demo/serviceAccounts/" + review.ADMIN,
                        "serviceAccount:" + review.ADMIN, "12345678901234567890"):
            with self.subTest(email_format=invalid.split("@")[0][:5]):
                self.assertFalse(observed({"principalEmail": invalid,
                    "principalSubject": "serviceAccount:" + review.ADMIN}))
            with self.subTest(delegated=True):
                self.assertFalse(observed({"principalEmail": review.WRITER,
                    "serviceAccountDelegationInfo": [{"firstPartyPrincipal": {"principalEmail": invalid}}]}))
            with self.subTest(mixed=True):
                self.assertFalse(observed({"principalEmail": review.ADMIN,
                    "serviceAccountDelegationInfo": [{"firstPartyPrincipal": {"principalEmail": invalid}}]}))

        subject = "serviceAccount:" + review.ADMIN
        self.assertTrue(observed({"principalSubject": subject}))
        self.assertTrue(observed({"principalEmail": review.ADMIN, "principalSubject": subject}))
        for value in ("serviceAccount:" + review.WRITER, "DO_NOT_EXPORT", None, 7, ""):
            self.assertFalse(observed({"principalEmail": review.ADMIN, "principalSubject": value}))
            self.assertFalse(observed({"principalEmail": review.WRITER,
                "serviceAccountDelegationInfo": [{"firstPartyPrincipal": {"principalEmail": review.ADMIN},
                                                   "principalSubject": value}]}))
        self.assertTrue(observed({"principalEmail": review.WRITER,
            "serviceAccountDelegationInfo": [{"firstPartyPrincipal": {"principalEmail": review.ADMIN},
                                               "principalSubject": subject}]}))


    def test_incomplete_log_source_cannot_prove_delivery(self):
        valid = {"logName": DATA_LOG, "timestamp": "2026-12-15T07:50:00Z", "protoPayload": {
            "serviceName": "iamcredentials.googleapis.com", "methodName": "SignBlob",
            "authenticationInfo": {"principalEmail": review.ADMIN},
            "resourceName": "projects/-/serviceAccounts/" + review.WRITER}}
        missing = dict(valid)
        del missing["logName"]
        fragment = dict(valid, split={"uid": "synthetic", "index": 0, "totalSplits": 2})
        for entries in ([missing], [valid, missing], [dict(valid, logName=None)],
                        [fragment], [valid, fragment], [dict(valid, split=None)]):
            report = review.audit(lambda *_: (200, {"entries": entries}),
                                  "2026-12-15T07:40:33Z", "2026-12-15T08:00:00Z")
            self.assertFalse(review.signing_observed(report))
            self.assertEqual(report["coverage"], "UNVERIFIED")

    def test_signing_requires_consistent_authorization_when_returned(self):
        name = "projects/-/serviceAccounts/" + review.WRITER
        grant = dict(resource=name, permission="iam.serviceAccounts.signBlob", granted=True)
        base = dict(serviceName="iamcredentials.googleapis.com", methodName="SignBlob",
                    authenticationInfo={"principalEmail": review.ADMIN}, resourceName=name)

        def collect(*payloads):
            entries = [dict(logName=DATA_LOG, timestamp="2026-12-15T07:50:00Z", protoPayload=p)
                       for p in payloads]
            return review.audit(lambda *_: (200, {"entries": entries}),
                                "2026-12-15T07:40:33Z", "2026-12-15T08:00:00Z")

        success = dict(base, authorizationInfo=[grant])
        denied = dict(base, authorizationInfo=[dict(grant, granted=False)], status={"code": 7})
        self.assertTrue(review.signing_observed(collect(success, denied)))
        self.assertFalse(review.signing_observed(collect(denied)))
        for info in (None, [], {}, [None], [dict(grant, granted=False)], [dict(grant, granted=1)],
                     [dict(grant, resource="DO_NOT_EXPORT")], [dict(grant, permission="other")],
                     [grant, dict(grant, permission="other", granted=False)],
                     [grant, dict(grant, resource="projects/-/serviceAccounts/" + review.ADMIN)]):
            with self.subTest(info=info):
                report = collect(success, dict(base, authorizationInfo=info))
                self.assertFalse(review.signing_observed(report))
                self.assertNotIn("DO_NOT_EXPORT", json.dumps(report))
        for request in (None, [], {"name": None}):
            self.assertFalse(review.signing_observed(collect(dict(success, request=request))))

    def test_audit_coverage_requires_consistent_project_and_parent_evidence(self):
        parent = {"etag": "parent"}
        service = {"service": "iam.googleapis.com", "auditLogConfigs": [{"logType": "DATA_READ"}]}
        project = {"etag": "project", "auditConfigs": [service]}

        def fixture(url, body):
            if url == review.ANCESTRY:
                return 200, {"ancestor": [{"resourceId": {"type": "project", "id": review.PROJECT}},
                                          {"resourceId": {"type": "folder", "id": "123"}}]}
            if url == review.LOG_ACCESS:
                return 200, {"permissions": review.PRIVATE}
            if url.endswith("denypolicies"):
                return 200, {}
            self.assertTrue(url.endswith("getIamPolicy"))
            return 200, parent if "folders" in url else project

        self.assertTrue(review.static_review(fixture)["unexemptedDataReadObserved"])
        for config in (None, [None], [{"service": "iam.googleapis.com", "auditLogConfigs": [None]}],
                       [{"service": "allServices", "auditLogConfigs": [{"logType": "DATA_READ",
                         "exemptedMembers": ["group:private@example.test"]}]}],
                       [{"service": "iam.googleapis.com", "auditLogConfigs": [{"logType": "DATA_READ",
                         "exemptedMembers": ""}]}]):
            parent["auditConfigs"] = config
            result = review.static_review(fixture)
            self.assertFalse(result["unexemptedDataReadObserved"])
            self.assertNotIn("private@example.test", json.dumps(result))
        parent.clear()
        self.assertFalse(review.static_review(fixture)["unexemptedDataReadObserved"])
        parent.update(etag="parent", auditConfigs=[service])
        project["auditConfigs"] = []
        self.assertTrue(review.static_review(fixture)["unexemptedDataReadObserved"])
        for ancestry in (None, {"ancestor": None}, {"ancestor": []},
                         {"ancestor": [{"resourceId": {"type": "project", "id": review.PROJECT}},
                                       {"resourceId": {"type": "folder", "id": "123"}},
                                       {"resourceId": {"type": "folder", "id": "123"}}]}):
            def incomplete(url, body):
                return (200, ancestry) if url == review.ANCESTRY else fixture(url, body)
            result = review.static_review(incomplete)
            self.assertFalse(result["hierarchyReturned"])
            self.assertFalse(result["unexemptedDataReadObserved"])

    def test_writer_role_identity_is_separate_from_permission_equality(self):
        expected = "projects/boustio-staging/roles/BoustioStagingBookingWriter"
        role = {"name": expected, "includedPermissions": sorted(review.EXPECTED), "stage": "GA"}
        binding = {"role": expected, "members": ["serviceAccount:" + review.WRITER],
                   "condition": {"expression": review.CEL}}

        def inspect(**changes):
            definition = dict(role, **changes)

            def fixture(url, body):
                if url.endswith("denypolicies"):
                    return 200, {}
                if url.endswith("getIamPolicy"):
                    return 200, {"etag": "test", "version": 3, "bindings": [binding]}
                self.assertEqual(url, review.IAM + "/v1/" + binding["role"])
                return 200, definition

            return review.inspect_scope(fixture, review.ROOT, "1035453677284")

        self.assertEqual(inspect()["writerRoleIdentity"], "MATCH")
        for patch in ({"stage": None}, {"stage": "DISABLED"}, {"stage": "BETA"},
                      {"deleted": True}, {"deleted": 0}, {"error": {}},
                      {"includedPermissions": None}, {"includedPermissions": [None]},
                      {"includedPermissions": role["includedPermissions"] * 2}):
            with self.subTest(patch=patch):
                self.assertNotEqual(inspect(**patch)["writerRoleIdentity"], "MATCH")
        binding["role"] = expected + "Other"
        result = inspect(name=binding["role"])
        self.assertEqual(result["writerBinding"], "MATCH")
        self.assertEqual(result["writerRoleIdentity"], "MISMATCH")

    def test_reviewer_permissions_require_an_unambiguous_response(self):
        def check(status, response):
            def fixture(url, body):
                if url == review.LOG_ACCESS:
                    self.assertEqual(body, {"permissions": review.PRIVATE})
                    return status, response
                return 403, {}
            return review.static_review(fixture)

        complete = {"permissions": list(reversed(review.PRIVATE))}
        self.assertEqual(check(200, complete)["loggingAccess"], "OBSERVED")
        partial = check(200, {"permissions": review.PRIVATE[:1]})
        self.assertEqual(partial["loggingPermissionsObserved"], review.PRIVATE[:1])
        self.assertEqual(partial["loggingAccess"], "UNVERIFIED")
        for code, reply in [(403, complete), (200, {**complete, "error": {}}), (200, None),
                            (200, {"permissions": dict.fromkeys(review.PRIVATE, False)}),
                            (200, {"permissions": review.PRIVATE * 2}),
                            (200, {"permissions": review.PRIVATE + ["unexpected"]}),
                            (200, {"permissions": review.PRIVATE + [{}]}),
                            (200, {"permissions": None})]:
            with self.subTest(code=code, reply=reply):
                report = check(code, reply)
                self.assertEqual(report["loggingAccess"], "UNVERIFIED")
                self.assertEqual(report["loggingPermissionsObserved"], [])

    def test_malformed_policy_members_cannot_hide_other_checks(self):
        for member in [None, {}, [], "", " ", 7]:
            def fixture(url, body):
                if url.endswith("getIamPolicy"):
                    return 200, {"etag": "fixture", "bindings": [{"members": [member]}]}
                return 200, {}
            result = review.inspect_scope(fixture, review.ROOT, "1035453677284")
            self.assertEqual(result["writerBinding"], "UNVERIFIED")
            self.assertEqual(result["denyReview"], "NONE_LISTED")

    def test_signing_requires_consistent_status_and_cloud_timestamp(self):
        event = {"logName": DATA_LOG, "timestamp": "2026-12-15T07:50:00Z",
                 "protoPayload": {"serviceName": "iamcredentials.googleapis.com",
                                  "methodName": "SignBlob",
                                  "authenticationInfo": {"principalEmail": review.ADMIN},
                                  "resourceName": "projects/-/serviceAccounts/" + review.WRITER}}

        def observed(status, stamp=event["timestamp"]):
            entry = copy.deepcopy(event)
            entry["timestamp"] = stamp
            entry["protoPayload"]["status"] = status
            report = review.audit(lambda *_: (200, {"entries": [entry]}),
                                  "2026-12-15T07:40:33Z", "2026-12-15T08:00:00Z")
            self.assertNotIn("PRIVATE_MESSAGE", json.dumps(report))
            return review.signing_observed(report)

        for status in ({}, {"code": 0}, {"code": 0, "message": "", "details": []}):
            self.assertTrue(observed(status))
        for status in ({"code": 0, "message": "PRIVATE_MESSAGE"}, {"code": 0, "details": [{}]},
                       {"code": 0, "details": None}, {"code": 0, "message": False}):
            with self.subTest(status=status):
                self.assertFalse(observed(status))
        for stamp in ("20261215T075000Z", "2026-12-15T07:50Z", "2026-12-15T07:50:00.1234567890Z",
                      "2026-12-15T07:50:00+00:00:00"):
            with self.subTest(stamp=stamp):
                self.assertFalse(observed({}, stamp))
        self.assertTrue(observed({}, "2026-12-15T08:50:00.321+01:00"))

    def test_signing_window_preserves_nanosecond_boundaries(self):
        prefix = "2026-12-15T07:50:00."
        event = {"logName": DATA_LOG, "protoPayload": {
            "serviceName": "iamcredentials.googleapis.com", "methodName": "SignBlob",
            "authenticationInfo": {"principalEmail": review.ADMIN},
            "resourceName": "projects/-/serviceAccounts/" + review.WRITER}}

        def observed(stamp, until=prefix+"000000004Z"):
            report = review.audit(lambda *_: (200, {"entries": [dict(event, timestamp=stamp)]}),
                                  prefix+"000000002Z", until)
            return review.signing_observed(report)

        self.assertFalse(observed(prefix+"000000001Z", prefix+"000001000Z"))
        self.assertTrue(observed(prefix+"000000002Z"))
        self.assertTrue(observed("2026-12-15T08:50:00.000000003+01:00"))
        self.assertFalse(observed(prefix+"000000004Z"))
        self.assertFalse(observed(prefix+"000000005Z"))

    def test_private_window_is_aggregate_only_and_never_proves_absence(self):
        start, end = "2026-12-15T07:40:33Z", "2026-12-17T07:40:33Z"
        target = "projects/-/serviceAccounts/" + review.WRITER
        event = [start, review.ADMIN, target, 0]
        def run(rows, until=end):
            args = ["review", "--summarise-window", start, until]
            with patch("sys.argv", args), patch("sys.stdin", io.StringIO(json.dumps(rows))), \
                    patch("builtins.print") as output, patch.object(review, "client") as client, \
                    patch.object(review.subprocess, "check_output") as cli:
                code = review.main()
                client.assert_not_called()
                cli.assert_not_called()
                raw = output.call_args.args[0]
                self.assertNotIn("@", raw)
                self.assertNotIn("private", raw)
                result = json.loads(raw)
                self.assertEqual(result["dependencies"], "UNVERIFIED")
                self.assertFalse(result["activationApproved"])
                return code, result

        code, summary = run([event, event, [end, review.ADMIN, target, 7],
                             [start, review.WRITER, target, 0]])
        self.assertEqual(code, 0)
        self.assertEqual(summary["successfulPairs"], 2)
        self.assertEqual(summary["adminCallerPairs"], 1)
        self.assertEqual(summary["failedRows"], 1)
        self.assertEqual(run([])[1]["coverage"], "NO_VISIBLE_EVENTS")
        self.assertEqual(run([event] * 1001)[1]["coverage"], "TRUNCATED")
        for rows in [[["private"]], [[start, "private@example.test", target, 0]],
                     [[start, review.ADMIN, target, False]], {}, [[end.replace("17T","18T"), review.ADMIN, target, 0]]]:
            self.assertEqual(run(rows)[0], 1)
        self.assertEqual(run([event], "2026-12-18T07:40:34Z")[0], 1)
        self.assertEqual(run([event], start)[0], 1)
        self.assertEqual(run([event], "2026-12-18T07:40:33Z")[0], 0)
        self.assertEqual(run([[end[:-1]+".000000001Z", review.ADMIN, target, 0]])[0], 1)
        self.assertEqual(run([[start, review.ADMIN, target, 7]])[0], 1)
        self.assertEqual(run([event]*1001)[0], 1)
        self.assertEqual(run([])[0], 1)


    def test_requested_signing_chain_is_separate_from_runtime_delegation(self):
        start, end = "2026-12-15T07:40:33Z", "2026-12-15T09:40:33Z"
        prefix = "projects/-/serviceAccounts/"
        middle = "relay@example.iam.gserviceaccount.com"

        def collect(chain, caller=review.ADMIN, delegation=None):
            auth = {"principalEmail": caller}
            if delegation is not None:
                auth["serviceAccountDelegationInfo"] = [delegation]
            payload = {"serviceName": "iamcredentials.googleapis.com", "methodName": "SignBlob",
                       "authenticationInfo": auth, "resourceName": prefix + review.WRITER,
                       "request": {"delegates": chain, "payload": "PRIVATE"}}
            entry = {"timestamp": start, "protoPayload": payload, "logName": DATA_LOG}
            report = review.audit(lambda *_: (200, {"entries": [entry]}), start, end)
            self.assertNotIn("PRIVATE", json.dumps(report))
            return report

        valid = collect([prefix + middle])
        self.assertTrue(review.signing_observed(valid))
        self.assertEqual(valid["events"][0]["requestedDelegates"], [middle])
        self.assertEqual(valid["events"][0]["delegates"], [])
        requested = collect([prefix + review.ADMIN], middle)
        self.assertFalse(review.signing_observed(requested))
        self.assertTrue(requested["events"][0]["adminRequestedDelegate"])
        for chain in (None, {}, "PRIVATE", ["PRIVATE"], [middle], [prefix + middle] * 2,
                      [prefix + review.WRITER], [prefix + "serviceAccount:" + middle]):
            self.assertFalse(review.signing_observed(collect(chain)))
        ambiguous = {"firstPartyPrincipal": {"principalEmail": review.ADMIN},
                     "thirdPartyPrincipal": {"thirdPartyClaims": {"sub": "PRIVATE"}}}
        self.assertFalse(review.signing_observed(collect([], middle, ambiguous)))

    def test_signing_rejects_conflicting_payload_sources(self):
        payload = {"serviceName": "iamcredentials.googleapis.com", "methodName": "SignBlob",
                   "@type": "type.googleapis.com/google.cloud.audit.AuditLog",
                   "request": {"@type": "type.googleapis.com/google.iam.credentials.v1.SignBlobRequest"},
                   "authenticationInfo": {"principalEmail": review.ADMIN},
                   "resourceName": "projects/-/serviceAccounts/" + review.WRITER}
        valid = dict(logName=DATA_LOG, timestamp="2026-12-15T07:50:00Z", protoPayload=payload)

        def collect(*rows):
            return review.audit(lambda *_: (200, {"entries": list(rows)}),
                                "2026-12-15T07:40:33Z", "2026-12-15T08:00:00Z")

        self.assertTrue(review.signing_observed(collect(valid)))
        response = {"@type": "type.googleapis.com/google.iam.credentials.v1.SignBlobResponse"}
        matching = dict(valid, protoPayload={**payload, "response": response})
        self.assertTrue(review.signing_observed(collect(matching)))
        for bad in (dict(valid, protoPayload={**payload, "response": "PRIVATE"}),
                    dict(valid, protoPayload={**payload, "response": {"@type": None}}),
                    dict(valid, protoPayload={**payload, "response": {
                        "@type": "type.googleapis.com/google.iam.credentials.v1.SignJwtResponse"}}),
                    dict(valid, textPayload="PRIVATE"), dict(valid, jsonPayload={}),
                    dict(valid, jsonPayload=None),
                    dict(valid, protoPayload={**payload, "@type": None}),
                    dict(valid, protoPayload={**payload, "@type": "PRIVATE"}),
                    dict(valid, protoPayload={**payload, "request": {"@type": []}}),
                    dict(valid, protoPayload={**payload, "request": {
                        "@type": "type.googleapis.com/google.iam.credentials.v1.SignJwtRequest"}})):
            for rows in ((bad,), (valid, bad)):
                with self.subTest(keys=list(bad), count=len(rows)):
                    report = collect(*rows)
                    self.assertFalse(review.signing_observed(report))
                    self.assertEqual(report["coverage"], "UNVERIFIED")
                    self.assertNotIn("PRIVATE", json.dumps(report))

    def test_review_response_requires_one_complete_unambiguous_object(self):
        # No network or reviewer identity is used. Exercise the HTTP decoding
        # boundary before any evidence can be counted or exported.
        def decode(raw):
            with patch.object(review.urllib.request, "build_opener") as build:
                response = io.BytesIO(raw)
                response.status = 200
                build.return_value.open.return_value = response
                return review.client("synthetic")(review.LOGS, {})

        valid = b'{"entries":[{"status":{"code":0}},{"status":{"code":7}}]}'
        self.assertEqual(decode(valid), (200, json.loads(valid)))
        limit = 8 * 1024 * 1024
        exact = valid.ljust(limit)
        self.assertEqual(decode(exact), (200, json.loads(valid)))
        for raw in (b'{"entries":[],"entries":[]}',
                    b'{"status":{"code":7,"code":0}}',
                    b'{"entries":[],"score":NaN}', b'[]', b'null',
                    b'{"entries":', exact + b' ', b'[' * 2000 + b']' * 2000):
            with self.subTest(size=len(raw)):
                self.assertEqual(decode(raw), ("REQUEST_FAILED", {}))

    def test_policy_pages_and_hierarchy_require_consistent_evidence(self):
        project = {"resourceId": {"type": "project", "id": review.PROJECT}}
        folder = {"resourceId": {"type": "folder", "id": "123"}}
        org = {"resourceId": {"type": "organization", "id": "456"}}
        ancestry = {"ancestor": [project, folder, org]}
        deny = {}
        parent = {"etag": "parent"}
        service = {"service": "iam.googleapis.com", "auditLogConfigs": [{"logType": "DATA_READ"}]}

        def fixture(url, body):
            if url == review.ANCESTRY:
                return 200, ancestry
            if url == review.LOG_ACCESS:
                return 200, {}
            if url.endswith("denypolicies"):
                return 200, deny
            self.assertTrue(url.endswith("getIamPolicy"))
            return 200, {"etag": "project", "auditConfigs": [service]} if review.ROOT in url else parent

        self.assertTrue(review.static_review(fixture)["unexemptedDataReadObserved"])
        for token, expected in (("", "NONE_LISTED"), ("private-token", "REVIEW_REQUIRED"),
                                (False, "UNVERIFIED"), (None, "UNVERIFIED"), ([], "UNVERIFIED")):
            deny["nextPageToken"] = token
            result = review.static_review(fixture)
            self.assertNotIn("private-token", json.dumps(result))
            with self.subTest(token=type(token).__name__):
                self.assertTrue(all(scope["denyReview"] == expected for scope in result["scopes"]))
        deny.clear()
        for patch in ({"etag": "  "}, {"etag": True}, {"nextPageToken": "private-token"}):
            parent = {"etag": "parent", **patch}
            with self.subTest(fields=list(patch)):
                result = review.static_review(fixture)
                self.assertFalse(result["unexemptedDataReadObserved"])
                self.assertEqual(result["scopes"][1]["writerBinding"], "UNVERIFIED")
        parent = {"etag": "parent"}
        for chain in ([folder, project], [project, org, folder],
                      [project, org, {"resourceId": {"type": "organization", "id": "789"}}]):
            ancestry["ancestor"] = chain
            with self.subTest(length=len(chain)):
                result = review.static_review(fixture)
                self.assertFalse(result["hierarchyReturned"])
                self.assertFalse(result["unexemptedDataReadObserved"])
