"""Firebase Support 10480510. Fixed staging targets, no policy or data writes."""
import argparse
import datetime as dt
import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request

PROJECT = "boustio-staging"
DOMAIN = "@" + PROJECT + ".iam.gserviceaccount.com"
WRITER = "boustio-staging-booking-writer" + DOMAIN
ADMIN = "firebase-adminsdk-fbsvc" + DOMAIN
TROUBLESHOOT = "https://policytroubleshooter.googleapis.com/v3/iam:troubleshoot"
LOGS = "https://logging.googleapis.com/v2/entries:list"
SYNTHETIC = "boustio-synthetic"
PERMISSIONS = ("datastore.entities.create", "datastore.entities.update",
               "datastore.entities.delete", "datastore.entities.get",
               "datastore.entities.list", "datastore.databases.get")


def utc():
    return dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


CRM = "https://cloudresourcemanager.googleapis.com"
ROOT = "projects/" + PROJECT
WRITER_ROLE = ROOT + "/roles/BoustioStagingBookingWriter"
FULL = "//cloudresourcemanager.googleapis.com/" + ROOT
IAM = "https://iam.googleapis.com"
ANCESTRY = CRM + "/v1/" + ROOT + ":getAncestry"
LOG_ACCESS = CRM + "/v1/" + ROOT + ":testIamPermissions"
PRIVATE = ["logging.logEntries.list", "logging.privateLogEntries.list"]
CEL = ('resource.type == "firestore.googleapis.com/Database" && '
       'resource.name == "projects/boustio-staging/databases/boustio-synthetic"')
EXPECTED = {"datastore.entities.create", "datastore.entities.update",
            "datastore.entities.get", "datastore.databases.get"}


def readonly(url, body):
    if url in (TROUBLESHOOT, LOGS, ANCESTRY, LOG_ACCESS):
        return body is not None
    if body is None:
        return bool(re.fullmatch(re.escape(IAM) + r"/v1/projects/boustio-staging/roles/[A-Za-z0-9_.]+", url)
                    or re.fullmatch(re.escape(IAM) + r"/v2/policies/cloudresourcemanager.googleapis.com%2F"
                                    r"(projects|folders|organizations)%2F[0-9]+/denypolicies", url))
    return bool(re.fullmatch(re.escape(CRM) + r"/v3/(projects/boustio-staging|folders/[0-9]+|organizations/[0-9]+):getIamPolicy", url))


def audit_summary(configs):
    # Retain counts only. A malformed exemption list is never an empty one.
    summary = {service: [] for service in ("iam.googleapis.com", "iamcredentials.googleapis.com", "allServices")}
    if not isinstance(configs, list):
        return "UNVERIFIED"
    for config in configs:
        service = field(config, "service")
        if not isinstance(service, str) or not service:
            return "UNVERIFIED"
        if service not in summary:
            continue
        logs = config.get("auditLogConfigs")
        if not isinstance(logs, list) or not logs:
            return "UNVERIFIED"
        for log in logs:
            kind = field(log, "logType")
            if kind not in ("ADMIN_READ", "DATA_READ", "DATA_WRITE"):
                return "UNVERIFIED"
            exemptions = log.get("exemptedMembers", [])
            if not isinstance(exemptions, list):
                return "UNVERIFIED"
            summary[service].append({"type": kind, "exemptions": len(exemptions)})
    return summary


def inspect_scope(post, scope, number):
    code, policy = post(CRM + "/v3/" + scope + ":getIamPolicy", {"options": {"requestedPolicyVersion": 3}})
    attachment = scope.split("/")[0] + "%2F" + number
    dc, deny = post(IAM + "/v2/policies/cloudresourcemanager.googleapis.com%2F" + attachment + "/denypolicies", None)
    result = {"scope": scope, "policyStatus": code, "denyStatus": dc, "denyReview": "UNVERIFIED",
              "writerBinding": "UNVERIFIED", "auditConfigs": "UNVERIFIED"}
    if scope == ROOT:
        result["writerRoleIdentity"] = "UNVERIFIED"
    if dc == 200 and isinstance(deny, dict) and "error" not in deny and isinstance(deny.get("policies", []), list):
        token = deny.get("nextPageToken", "")
        if isinstance(token, str):
            result["denyReview"] = "REVIEW_REQUIRED" if deny.get("policies") or token else "NONE_LISTED"
    # getIamPolicy returns a single policy. Never treat a fragment as complete.
    if (code != 200 or not isinstance(policy, dict) or "error" in policy or "nextPageToken" in policy
            or not isinstance(policy.get("etag"), str) or not policy["etag"].strip()):
        return result
    bindings = policy.get("bindings", [])
    if not isinstance(bindings, list):
        return result
    for binding in bindings:
        members = field(binding, "members")
        if (not isinstance(members, list) or not members or
                any(not isinstance(member, str) or not member.strip() for member in members)):
            return result
    direct = [b for b in bindings if "serviceAccount:" + WRITER in b["members"]]
    broad = [b for b in bindings if set(b["members"]) & {"allUsers", "allAuthenticatedUsers"}]
    result.update(directBindings=len(direct), publicBindings=len(broad),
                  unconditional=sum(not field(b.get("condition"), "expression") for b in direct + broad),
                  groupBindings=sum(any(m.startswith(("group:", "principalSet:", "domain:"))
                                        for m in b["members"]) for b in bindings))
    result["auditConfigs"] = audit_summary(policy.get("auditConfigs", []))
    if scope != ROOT:
        result["writerBinding"] = "REVIEW_REQUIRED" if direct or broad else "NONE_DIRECT"
        return result
    if len(direct) != 1 or broad:
        result["writerBinding"] = "MISMATCH"
        return result
    binding = direct[0]
    result["exactSyntheticOnly"] = field(binding.get("condition"), "expression") == CEL
    role = binding.get("role", "")
    if not isinstance(role, str) or not re.fullmatch(r"projects/boustio-staging/roles/[A-Za-z0-9_.]+", role):
        result["writerBinding"] = "MISMATCH"
        return result
    rc, definition = post(IAM + "/v1/" + role, None)
    result["roleStatus"] = rc
    if rc != 200 or not isinstance(definition, dict) or "error" in definition or definition.get("name") != role:
        return result
    permissions = definition.get("includedPermissions")
    if (not isinstance(permissions, list) or not all(isinstance(p, str) and p for p in permissions)
            or len(set(permissions)) != len(permissions) or type(definition.get("deleted", False)) is not bool):
        return result
    # The owner-observed role and lifecycle stage are distinct from permission equality.
    stage = state(definition.get("stage"))
    result["roleStage"] = stage
    if role != WRITER_ROLE or definition.get("deleted") or stage == "DISABLED":
        result["writerRoleIdentity"] = "MISMATCH"
    elif stage == "GA":
        result["writerRoleIdentity"] = "MATCH"
    actual = set(permissions)
    result["missing"] = sorted(EXPECTED - actual)
    result["extraCount"] = len(actual - EXPECTED)
    exact = (actual == EXPECTED and not definition.get("deleted") and
             stage != "DISABLED" and result["exactSyntheticOnly"])
    result["writerBinding"] = "MATCH" if exact else "MISMATCH"
    return result


def static_review(post):
    code, ancestry = post(ANCESTRY, {})
    scopes = [inspect_scope(post, ROOT, "1035453677284")]
    ancestors = field(ancestry, "ancestor") if code == 200 and isinstance(ancestry, dict) and "error" not in ancestry else None
    if not isinstance(ancestors, list):
        ancestors = []
    for item in ancestors:
        resource = field(item, "resourceId")
        kind, number = field(resource, "type"), field(resource, "id")
        if kind in ("folder", "organization") and isinstance(number, str) and number.isdigit():
            scopes.append(inspect_scope(post, kind + "s/" + number, number))
    status, access = post(LOG_ACCESS, {"permissions": PRIVATE})
    # Only accept a unique subset of the two requested permissions.
    visible = (access.get("permissions", []) if status == 200 and
               isinstance(access, dict) and "error" not in access else [])
    if (not isinstance(visible, list) or any(p not in PRIVATE for p in visible)
            or len(set(visible)) != len(visible)):
        visible = []
    # getAncestry lists the project first, then folders and at most one
    # organization at the root. Keep partial scope observations for review.
    project = field(ancestors[0], "resourceId") if ancestors else None
    ancestry_complete = (field(project, "type") == "project"
                         and field(project, "id") in (PROJECT, "1035453677284")
                         and len(ancestors) == len(scopes)
                         and len({s["scope"] for s in scopes}) == len(scopes)
                         and all(s["scope"].startswith("folders/") for s in scopes[1:-1]))
    # A service-level grant alone cannot rule out exemptions at another scope.
    reads = [log for scope in scopes if isinstance(scope["auditConfigs"], dict)
             for service in ("iam.googleapis.com", "allServices")
             for log in scope["auditConfigs"][service] if log["type"] == "DATA_READ"]
    audit_visible = (ancestry_complete and all(isinstance(s["auditConfigs"], dict) for s in scopes)
                     and bool(reads) and all(log["exemptions"] == 0 for log in reads))
    return {"hierarchyReturned": ancestry_complete, "unexemptedDataReadObserved": audit_visible,
            "ancestryStatus": code, "scopes": scopes, "loggingAccessStatus": status,
            "loggingPermissionsObserved": [p for p in PRIVATE if p in visible],
            "loggingAccess": "OBSERVED" if status == 200 and set(PRIVATE) <= set(visible) else "UNVERIFIED",
            "indirectAccessAndBoundaries": "INDEPENDENT_REVIEW_REQUIRED", "databaseIsolation": "UNVERIFIED"}


def review_response(response):
    # A truncated page or conflicting fields cannot establish evidence.
    limit = 8 * 1024 * 1024
    raw = response.read(limit + 1)
    if len(raw) > limit:
        raise ValueError

    def unique_object(pairs):
        result = {}
        for key, value in pairs:
            if key in result:
                raise ValueError
            result[key] = value
        return result

    def invalid_constant(_):
        raise ValueError

    data = json.loads(raw, object_pairs_hook=unique_object, parse_constant=invalid_constant)
    if not isinstance(data, dict):
        raise ValueError
    return data


def client(token):
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())

    def post(url, body):
        if not token:
            return "NO_REVIEWER_CREDENTIAL", {}
        if not readonly(url, body):
            raise ValueError("Unexpected endpoint")
        request = urllib.request.Request(url, None if body is None else json.dumps(body).encode(), {
            "Authorization": "Bearer " + token, "Content-Type": "application/json"})
        try:
            with opener.open(request, timeout=15) as response:
                return response.status, review_response(response)
        except urllib.error.HTTPError as exc:
            return exc.code, {}
        except (OSError, ValueError, RecursionError):
            return "REQUEST_FAILED", {}
    return post


def matrix(at):
    for db in (SYNTHETIC, "(default)"):
        name = f"projects/{PROJECT}/databases/{db}"
        resource = {"name": name, "type": "firestore.googleapis.com/Database",
                    "service": "firestore.googleapis.com"}
        for permission in PERMISSIONS:
            allowed = db == SYNTHETIC and permission not in (
                "datastore.entities.delete", "datastore.entities.list")
            yield {"principal": WRITER, "fullResourceName": FULL,
                   "permission": permission, "conditionContext": {
                       "resource": resource, "request": {"receiveTime": at}}}, (
                       "CAN_ACCESS" if allowed else "CANNOT_ACCESS")


def field(data, key):
    return data.get(key) if isinstance(data, dict) else None


def state(value):
    return value if isinstance(value, str) and re.fullmatch("[A-Z_]{1,80}", value) else "MISSING"


def evaluate(post, attempt=1, calendar=False):
    results = []
    cooldown_used = False
    for query, expected in matrix(utc()):
        if calendar:
            if query["permission"] == "datastore.databases.get":
                continue
            query["principal"] = "boustio-staging-calendar" + DOMAIN
            synthetic = query["conditionContext"]["resource"]["name"].endswith("/" + SYNTHETIC)
            read = query["permission"] in ("datastore.entities.get", "datastore.entities.list")
            expected = "CAN_ACCESS" if synthetic and read else "CANNOT_ACCESS"
        code, reply = post(TROUBLESHOOT, {"accessTuple": query})
        retried = calendar and code == 429 and not cooldown_used
        if retried:
            # One shared cooldown per calendar batch. Keep the original tuple and timestamp.
            cooldown_used = True
            time.sleep(65)
            code, reply = post(TROUBLESHOOT, {"accessTuple": query})
        actual = state(reply.get("overallAccessState"))
        allow = state(field(reply.get("allowPolicyExplanation"), "allowAccessState"))
        deny = state(field(reply.get("denyPolicyExplanation"), "denyAccessState"))
        echo = reply.get("accessTuple")
        outcome = "UNVERIFIED"
        if (code == 200 and "error" not in reply and
                all(field(echo, k) == v for k, v in query.items()) and
                allow in ("ALLOW_ACCESS_STATE_GRANTED", "ALLOW_ACCESS_STATE_NOT_GRANTED") and
                deny in ("DENY_ACCESS_STATE_DENIED", "DENY_ACCESS_STATE_NOT_DENIED")):
            granted = allow == "ALLOW_ACCESS_STATE_GRANTED" and deny == "DENY_ACCESS_STATE_NOT_DENIED"
            if actual == ("CAN_ACCESS" if granted else "CANNOT_ACCESS"):
                outcome = "MATCH" if actual == expected else "MISMATCH"
        results.append(dict(query, expected=expected, observed=actual, allow=allow,
                            deny=deny, status=code, priorStatuses=[429] if retried else [], outcome=outcome, attempt=attempt, checkedAt=utc()))
    return results


def verify(post, changed=False):
    rows = evaluate(post)
    if changed and any(r["outcome"] != "MATCH" for r in rows):
        time.sleep(300)
        rows.extend(evaluate(post, 2))
    return rows


def identity(value):
    # Never emit log payloads, arbitrary labels, tokens, e-mail addresses of people or URLs.
    if not isinstance(value, str):
        return "UNRESOLVED"
    if "/" in value:
        match = re.fullmatch(r"(?://iam\.googleapis\.com/)?projects/[a-z0-9.-]+/serviceAccounts/([^/]+)", value)
        if not match:
            return "UNRESOLVED"
        value = match.group(1)
    value = value.removeprefix("serviceAccount:")
    if re.fullmatch(r"[a-z0-9.-]+@(?:[a-z0-9-]+\.)+gserviceaccount\.com|[0-9]{10,24}", value):
        return value
    return "UNRESOLVED"


def audit_principal(record, delegated=False):
    # An opaque subject and an email may refer to the same identity, but without
    # a verified mapping that pairing is insufficient evidence for attribution.
    if delegated and "thirdPartyPrincipal" in record:
        return "UNRESOLVED"
    source = record.get("firstPartyPrincipal", {}) if delegated else record
    if not isinstance(source, dict):
        return "UNRESOLVED"
    # A resource path, numeric ID or IAM member may identify an account
    # elsewhere in the log but cannot corroborate a principalEmail.
    if "principalEmail" in source:
        email = source["principalEmail"]
        if not isinstance(email, str) or "@" not in email or identity(email) != email:
            return "UNRESOLVED"
    values = [identity(obj[key]) for obj, key in
              ((source, "principalEmail"), (record, "principalSubject")) if key in obj]
    return values[0] if values and len(set(values)) == 1 else "UNRESOLVED"


# Cloud Logging timestamps use RFC 3339 with at most nanosecond precision.
# datetime.fromisoformat also accepts abbreviated and compact forms.
LOG_TIMESTAMP = re.compile(
    r"[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}"
    r"(?:\.[0-9]{1,9})?(?:Z|[+-](?:[01][0-9]|2[0-3]):[0-5][0-9])"
)


def audit(post, start, end):
    # Include other callers so a target, delegated identity and actual caller remain distinguishable.
    log_name = f"projects/{PROJECT}/logs/cloudaudit.googleapis.com%2Fdata_access"
    query = {"resourceNames": ["projects/" + PROJECT], "pageSize": 200,
             "orderBy": "timestamp desc", "filter":
             f'timestamp >= "{start}" AND timestamp < "{end}" AND '
             'protoPayload.serviceName="iamcredentials.googleapis.com" AND '
             f'logName="{log_name}" AND '
             '(protoPayload.methodName="SignBlob" OR '
             'protoPayload.methodName="google.iam.credentials.v1.IAMCredentials.SignBlob")'}
    report = {"from": start, "until": end, "admin": ADMIN, "events": [],
              "coverage": "UNVERIFIED", "dependencyReview": "REQUIRED"}
    seen = set()
    for _ in range(100):
        code, page = post(LOGS, query.copy())
        report["status"] = code
        if not isinstance(page, dict):
            return report
        entries = page.get("entries", [])
        if code != 200 or "error" in page or not isinstance(entries, list):
            break
        for entry in entries:
            # A split LogEntry can omit status or delegation fields. Without
            # reassembly even an apparently successful fragment is inconclusive.
            # LogEntry permits only one payload. Reject ambiguous source data
            # even when another entry on this page looks valid.
            if isinstance(entry, dict) and any(k in entry for k in ("split", "jsonPayload", "textPayload")):
                return report
            payload = field(entry, "protoPayload") or {}
            if (not isinstance(payload, dict) or not payload or not field(entry, "timestamp")
                    or entry.get("logName") != log_name
                    or ("@type" in payload and payload["@type"] != "type.googleapis.com/google.cloud.audit.AuditLog")):
                return report
            auth = field(payload, "authenticationInfo") or {}
            target = identity(field(payload, "resourceName"))
            request = payload.get("request", {})
            if not isinstance(request, dict):
                return report
            if ("@type" in request and request["@type"] !=
                    "type.googleapis.com/google.iam.credentials.v1.SignBlobRequest"):
                return report
            # A response may be omitted or redacted. If typed, it must
            # describe the same operation. Never include its contents in reports.
            response = payload.get("response", {})
            if not isinstance(response, dict) or ("@type" in response and response["@type"] !=
                    "type.googleapis.com/google.iam.credentials.v1.SignBlobResponse"):
                return report
            fallback = identity(request.get("name"))
            if "resourceName" not in payload:
                target = fallback
            elif "name" in request and target != fallback:
                target = "UNRESOLVED"
            if not isinstance(auth, dict):
                return report
            caller = audit_principal(auth)
            # SignBlob request delegates are intermediate signers, distinct from
            # the delegation history of the credential making this request.
            requested = request.get("delegates", [])
            if not isinstance(requested, list):
                return report
            intermediates = []
            for resource in requested:
                account = identity(resource)
                if (account == "UNRESOLVED" or resource != "projects/-/serviceAccounts/" + account
                        or account == target or account in intermediates):
                    return report
                intermediates.append(account)
            chain = auth.get("serviceAccountDelegationInfo", [])
            if not isinstance(chain, list) or any(not isinstance(d, dict) for d in chain):
                return report
            delegates = [audit_principal(d, delegated=True) for d in chain]
            status = field(payload, "status")
            result = status.get("code", None if status else 0) if isinstance(status, dict) else (
                0 if "status" not in payload else None)
            if isinstance(status, dict) and result == 0 and (
                    status.get("message", "") != "" or status.get("details", []) != []):
                # A conflicting error payload makes success inconclusive. Never export it.
                return report
            # A nominally successful status cannot override contrary IAM evidence.
            # Preserve denied attempts for review without counting them as success.
            if "authorizationInfo" in payload:
                checks = payload["authorizationInfo"]
                if not isinstance(checks, list) or not all(isinstance(c, dict) for c in checks):
                    return report
                signing = [c for c in checks if c.get("permission") == "iam.serviceAccounts.signBlob"]
                if not signing or any(identity(c.get("resource")) != target for c in signing):
                    return report
                if any(type(c.get("granted")) is not bool for c in checks):
                    return report
                if result == 0 and not all(c["granted"] for c in checks):
                    return report
            stamp = field(entry, "timestamp")
            report["events"].append({
                "timestamp": stamp if isinstance(stamp, str) and LOG_TIMESTAMP.fullmatch(stamp) else None,
                "signingMethod": payload.get("serviceName") == "iamcredentials.googleapis.com"
                and payload.get("methodName") in ("SignBlob", "google.iam.credentials.v1.IAMCredentials.SignBlob"),
                "caller": caller, "target": target, "delegates": delegates,
                "requestedDelegates": intermediates, "adminRequestedDelegate": ADMIN in intermediates,
                "adminCaller": caller == ADMIN, "adminDelegate": ADMIN in delegates,
                "adminTarget": target == ADMIN, "statusCode": result if type(result) is int else None})
        token = page.get("nextPageToken")
        if "nextPageToken" not in page or token == "":
            report["coverage"] = "VISIBLE_PAGES_ONLY" if report["events"] else "NO_VISIBLE_EVENTS"
            break
        if not isinstance(token, str) or token in seen:
            break
        seen.add(token)
        query["pageToken"] = token
    return report


def log_instant(value):
    # Cloud Logging timestamps carry up to nine fractional digits. Keep all
    # nine while comparing offset-aware whole seconds without floating point.
    if not isinstance(value, str) or not LOG_TIMESTAMP.fullmatch(value):
        raise ValueError
    fraction = re.search(r"\.([0-9]+)", value)
    nanos = int(fraction.group(1).ljust(9, "0")) if fraction else 0
    seconds = dt.datetime.fromisoformat(value.replace("Z", "+00:00")).replace(microsecond=0)
    return seconds, nanos


def signing_observed(report):
    # A failed attempt is useful evidence but cannot demonstrate a working dependency.
    if report["coverage"] != "VISIBLE_PAGES_ONLY":
        return False
    try:
        start, end = (log_instant(report[k]) for k in ("from", "until"))
        observed = False
        for event in report["events"]:
            stamp = log_instant(event["timestamp"])
            if (not start <= stamp < end or not event["signingMethod"]
                    or event["statusCode"] is None or not 0 <= event["statusCode"] <= 16
                    or "UNRESOLVED" in (event["caller"], event["target"], *event["delegates"])):
                return False
            if event["statusCode"] == 0 and (event["adminCaller"] or event["adminDelegate"]):
                observed = True
        return observed
    except (TypeError, ValueError, AttributeError, KeyError):
        return False


def summarise_window(start, end):
    # Input is one private boustio72.py snapshot, never a union of overlapping reports.
    # It lacks delegation and original authorisation detail, so is only a count.
    result = {"case": "10480510", "coverage": "UNVERIFIED", "dependencies": "UNVERIFIED",
              "activationApproved": False}
    try:
        lower, upper = log_instant(start), log_instant(end)
        if not all(len(s) == 20 and s.endswith("Z") for s in (start, end)):
            raise ValueError
        if not dt.timedelta(0) < upper[0] - lower[0] <= dt.timedelta(hours=72):
            raise ValueError
        raw = sys.stdin.read(2097153)
        if len(raw) > 2097152:
            raise ValueError
        rows = json.loads(raw)
        if not isinstance(rows, list) or len(rows) > 1001:
            raise ValueError
        pairs, failed = set(), 0
        for row in rows:
            if not isinstance(row, list) or len(row) != 4:
                raise ValueError
            stamp, caller, target, code = row
            # Unlike the API query, the Cloud Shell helper includes its end.
            if not lower <= log_instant(stamp) <= upper:
                raise ValueError
            pair = (identity(caller), identity(target))
            if "UNRESOLVED" in pair or type(code) is not int or not 0 <= code <= 16:
                raise ValueError
            if code:
                failed += 1
            else:
                pairs.add(pair)
        coverage = "TRUNCATED" if len(rows) == 1001 else "VISIBLE_ROWS_ONLY" if rows else "NO_VISIBLE_EVENTS"
        result.update(coverage=coverage, rows=len(rows), failedRows=failed, successfulPairs=len(pairs),
                      adminCallerPairs=sum(caller == ADMIN for caller, _ in pairs),
                      start=start, end=end)
    except (ValueError, TypeError, OverflowError, OSError, RecursionError):
        print(json.dumps(result))
        return 1
    print(json.dumps(result))
    return 0 if coverage == "VISIBLE_ROWS_ONLY" and pairs else 1


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--recent-condition-change", action="store_true")
    parser.add_argument("--calendar", action="store_true")
    parser.add_argument("--summarise-window", nargs=2, metavar=("START_UTC", "END_UTC"),
                        help="Offline counts from one private report on stdin. No cloud access.")
    args = parser.parse_args()
    if args.summarise_window:
        if args.calendar or args.recent_condition_change:
            parser.error("Offline summary cannot be combined with cloud checks")
        return summarise_window(*args.summarise_window)
    token = os.environ.pop("REVIEWER_TOKEN", "")
    if not token and not os.environ.get("GITHUB_ACTIONS"):
        try:
            token = subprocess.check_output(["gcloud", "auth", "print-access-token"],
                                            stderr=subprocess.DEVNULL, text=True, timeout=30).strip()
        except (OSError, subprocess.SubprocessError):
            pass
    auth = "TOKEN_PRESENT" if token else "NO_REVIEWER_CREDENTIAL"
    if os.getenv("GITHUB_ACTIONS"):
        if os.getenv("REVIEWER_AUTH_OUTCOME") != "success":
            auth, token = "FEDERATION_NOT_SUCCESSFUL", ""
        elif not token:
            auth = "MISSING_AUTH_OUTPUT"
    post = client(token)
    if args.calendar:
        rows = evaluate(post, calendar=True)
        print(json.dumps({"calendarContextChecks": rows, "databaseIsolation": "UNVERIFIED"}, indent=2))
        return 0 if len(rows) == 10 and all(r["outcome"] == "MATCH" for r in rows) else 1
    rows = verify(post, args.recent_condition_change)
    checks = static_review(post)
    end = utc()
    start = (dt.datetime.fromisoformat(end.replace("Z", "+00:00")) -
             dt.timedelta(days=90)).isoformat().replace("+00:00", "Z")
    signing = audit(post, start, end)
    evidence = {"case": "10480510", "project": PROJECT, "revision": os.getenv("GITHUB_SHA"),
                "run": os.getenv("GITHUB_RUN_ID"), "attempt": os.getenv("GITHUB_RUN_ATTEMPT"),
                "staticReview": checks, "reviewerCredential": auth, "checks": rows, "signBlob": signing, "activationApproved": False}
    print(json.dumps(evidence, indent=2))
    last = rows[-2*len(PERMISSIONS):]
    scopes = checks["scopes"]
    return 0 if (checks["hierarchyReturned"] and checks["unexemptedDataReadObserved"]
                 and checks["loggingAccess"] == "OBSERVED"
                 and scopes[0]["writerBinding"] == "MATCH"
                 and scopes[0]["writerRoleIdentity"] == "MATCH"
                 and all(scope["denyReview"] == "NONE_LISTED" for scope in scopes)
                 and all(scope["writerBinding"] == "NONE_DIRECT" for scope in scopes[1:])
                 and len(last) == 12 and all(r["outcome"] == "MATCH" for r in last)
                 and signing_observed(signing)) else 1


if __name__ == "__main__":
    sys.exit(main())
