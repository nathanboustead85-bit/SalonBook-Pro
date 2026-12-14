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


def client(token):
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())

    def post(url, body):
        if not token:
            return "NO_REVIEWER_CREDENTIAL", {}
        if url not in (TROUBLESHOOT, LOGS):
            raise ValueError("Unexpected endpoint")
        request = urllib.request.Request(url, json.dumps(body).encode(), {
            "Authorization": "Bearer " + token, "Content-Type": "application/json"})
        try:
            with opener.open(request, timeout=15) as response:
                data = json.loads(response.read(8 * 1024 * 1024))
                return response.status, data if isinstance(data, dict) else {}
        except urllib.error.HTTPError as exc:
            return exc.code, {}
        except (OSError, ValueError):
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
            yield {"principal": WRITER, "fullResourceName": "//firestore.googleapis.com/" + name,
                   "permission": permission, "conditionContext": {
                       "resource": resource, "request": {"receiveTime": at}}}, (
                       "CAN_ACCESS" if allowed else "CANNOT_ACCESS")


def field(data, key):
    return data.get(key) if isinstance(data, dict) else None


def state(value):
    return value if isinstance(value, str) and re.fullmatch("[A-Z_]{1,80}", value) else "MISSING"


def evaluate(post, attempt=1):
    results = []
    for query, expected in matrix(utc()):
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
                            deny=deny, status=code, outcome=outcome, attempt=attempt, checkedAt=utc()))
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
    value = value.rsplit("/", 1)[-1].removeprefix("serviceAccount:")
    if re.fullmatch(r"[a-z0-9.-]+@[a-z0-9.-]*gserviceaccount\.com|[0-9]{10,24}", value):
        return value
    return "UNRESOLVED"


def audit(post, start, end):
    # Include other callers so a target, delegated identity and actual caller remain distinguishable.
    query = {"resourceNames": ["projects/" + PROJECT], "pageSize": 200,
             "orderBy": "timestamp desc", "filter":
             f'timestamp >= "{start}" AND timestamp < "{end}" AND '
             'protoPayload.serviceName=("iamcredentials.googleapis.com" OR "iam.googleapis.com") AND '
             '(protoPayload.methodName=~"(?i)(^|[.])signblob$" OR '
             'protoPayload.authorizationInfo.permission="iam.serviceAccounts.signBlob")'}
    report = {"from": start, "until": end, "admin": ADMIN, "events": [],
              "coverage": "UNVERIFIED", "dependencyReview": "REQUIRED"}
    seen = set()
    for _ in range(100):
        code, page = post(LOGS, query.copy())
        report["status"] = code
        entries = page.get("entries", [])
        if code != 200 or "error" in page or not isinstance(entries, list):
            break
        for entry in entries:
            payload = field(entry, "protoPayload") or {}
            auth = field(payload, "authenticationInfo") or {}
            caller = identity(field(auth, "principalEmail") or field(auth, "principalSubject"))
            target = identity(field(payload, "resourceName"))
            fallback = identity(field(field(payload, "request"), "name"))
            if target == "UNRESOLVED":
                target = fallback
            chain = field(auth, "serviceAccountDelegationInfo")
            delegates = [identity(field(field(d, "firstPartyPrincipal"), "principalEmail")
                                  or field(d, "principalSubject"))
                         for d in chain if isinstance(d, dict)] if isinstance(chain, list) else []
            status = field(payload, "status")
            result = field(status, "code") if status else 0
            stamp = field(entry, "timestamp")
            report["events"].append({
                "timestamp": stamp if isinstance(stamp, str) and re.fullmatch(r"[0-9TZ:.+-]+", stamp) else None,
                "caller": caller, "target": target, "delegates": delegates,
                "adminCaller": caller == ADMIN, "adminDelegate": ADMIN in delegates,
                "adminTarget": target == ADMIN, "statusCode": result if type(result) is int else None})
        token = page.get("nextPageToken")
        if not token:
            report["coverage"] = "VISIBLE_PAGES_ONLY" if report["events"] else "NO_VISIBLE_EVENTS"
            break
        if not isinstance(token, str) or token in seen:
            break
        seen.add(token)
        query["pageToken"] = token
    return report


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--recent-condition-change", action="store_true")
    args = parser.parse_args()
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
    rows = verify(post, args.recent_condition_change)
    end = utc()
    start = (dt.datetime.fromisoformat(end.replace("Z", "+00:00")) -
             dt.timedelta(days=90)).isoformat().replace("+00:00", "Z")
    signing = audit(post, start, end)
    evidence = {"case": "10480510", "project": PROJECT, "revision": os.getenv("GITHUB_SHA"),
                "run": os.getenv("GITHUB_RUN_ID"), "attempt": os.getenv("GITHUB_RUN_ATTEMPT"),
                "reviewerCredential": auth, "checks": rows, "signBlob": signing, "activationApproved": False}
    print(json.dumps(evidence, indent=2))
    last = rows[-2*len(PERMISSIONS):]
    return 0 if (all(r["outcome"] == "MATCH" for r in last)
                 and signing["coverage"] == "VISIBLE_PAGES_ONLY") else 1


if __name__ == "__main__":
    sys.exit(main())
