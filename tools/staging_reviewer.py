"""Run in the owner's Cloud Shell. No credentials, API enablement or caller grants."""
import argparse
import json
import subprocess
import time

PROJECT = "boustio-staging"
NUMBER = "1035453677284"
ACCOUNT = "boustio-review-reader"
EMAIL = f"{ACCOUNT}@{PROJECT}.iam.gserviceaccount.com"
MEMBER = "serviceAccount:" + EMAIL
ROLE_ID = "BoustioReviewMetadata"
ROLE = f"projects/{PROJECT}/roles/{ROLE_ID}"
PERMISSIONS = sorted([
    "resourcemanager.projects.getIamPolicy", "cloudfunctions.functions.list",
    "firebaserules.releases.get", "firebaserules.releases.list",
    "firebaserules.rulesets.get", "firebaseappcheck.services.get",
])


def cloud(*args):
    result = subprocess.run(["gcloud", *args, "--project=" + PROJECT, "--quiet",
                             "--format=json"], capture_output=True, text=True, check=True)
    if not result.stdout.strip() and ("create" in args or "add-iam-policy-binding" in args):
        return None
    return json.loads(result.stdout)


def require(ok, message):
    if not ok:
        raise ValueError(message)


def bindings(policy, member):
    return [b for b in policy["bindings"] if member in b["members"]]


def review(apply=False, call=cloud, pause=time.sleep):
    project = call("projects", "describe", PROJECT)
    require(project["projectId"] == PROJECT and str(project["projectNumber"]) == NUMBER
            and project["lifecycleState"] == "ACTIVE", "wrong or inactive project")
    before = call("projects", "get-iam-policy", PROJECT)
    require(not bindings(before, MEMBER) and not bindings(before, "deleted:" + MEMBER)
            and all(b["role"] != ROLE for b in before["bindings"]), "existing binding")
    accounts = call("iam", "service-accounts", "list")
    roles = call("iam", "roles", "list", "--show-deleted")
    require(all(a["email"] != EMAIL for a in accounts)
            and all(r["name"] != ROLE for r in roles), "name already in use")
    print("No matching account, role or project binding found.")
    available = call("iam", "list-testable-permissions",
                     "//cloudresourcemanager.googleapis.com/projects/" + PROJECT)
    supported = {p["name"] for p in available
                 if p.get("customRolesSupportLevel", "SUPPORTED") == "SUPPORTED"
                 and not p.get("apiDisabled", False)}
    missing = sorted(set(PERMISSIONS) - supported)
    require(not missing, "unconfirmed custom role permissions " + ", ".join(missing))
    print("Target", PROJECT, NUMBER, EMAIL, ROLE, *PERMISSIONS, sep="\n")
    if not apply:
        print("Preflight only. No changes.")
        return
    # Only new resources. A name collision must never adopt or update an account.
    print("Creating dedicated role. If interrupted, inspect state before retrying.")
    call("iam", "roles", "create", ROLE_ID, "--title=Boustio Review Metadata",
         "--permissions=" + ",".join(PERMISSIONS), "--stage=GA")
    role = call("iam", "roles", "describe", ROLE_ID)
    require(role["name"] == ROLE and sorted(role["includedPermissions"]) == PERMISSIONS
            and not role.get("deleted") and role["stage"] == "GA", "role mismatch")
    print("Creating separate service account.")
    created = call("iam", "service-accounts", "create", ACCOUNT,
                   "--display-name=Boustio staging review reader")
    pause(12)
    if created is None:
        created = call("iam", "service-accounts", "describe", EMAIL)
    require(created["email"] == EMAIL and created["uniqueId"], "creation mismatch")
    def verify_identity():
        account = call("iam", "service-accounts", "describe", EMAIL)
        require(account["email"] == EMAIL and account["projectId"] == PROJECT
                and account["uniqueId"] == created["uniqueId"] and not account.get("disabled"),
                "account mismatch")
        require(call("iam", "service-accounts", "keys", "list",
                     "--iam-account=" + EMAIL, "--managed-by=user") == [], "unexpected keys")
        require(not call("iam", "service-accounts", "get-iam-policy", EMAIL).get("bindings"),
                "unexpected direct account access")
    verify_identity()
    require(call("projects", "get-iam-policy", PROJECT)["etag"] == before["etag"],
            "project policy changed during setup")
    print("Adding only the new metadata binding.")
    call("projects", "add-iam-policy-binding", PROJECT, "--member=" + MEMBER,
         "--role=" + ROLE, "--condition=None")
    after = call("projects", "get-iam-policy", PROJECT)
    require(bindings(after, MEMBER) == [{"role": ROLE, "members": [MEMBER]}],
            "unexpected reviewer grants")
    def others(policy):
        return sorted(json.dumps(dict(b, members=sorted(b["members"])), sort_keys=True)
                      for b in policy["bindings"] if b["role"] != ROLE)
    require(others(before) == others(after), "other project bindings differ")
    verify_identity()
    print("VERIFIED direct binding, no user-managed keys, other project bindings unchanged.")
    print("Inherited access and independent review remain unverified. No caller connected.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply", action="store_true", help="create the staging reviewer")
    try:
        review(parser.parse_args().apply)
    except (ValueError, KeyError, TypeError, OSError, subprocess.CalledProcessError) as error:
        reason = str(error) if type(error) is ValueError else type(error).__name__
        if isinstance(error, subprocess.CalledProcessError):
            import re
            codes = re.findall(r"\b(?:INVALID_ARGUMENT|PERMISSION_DENIED|ALREADY_EXISTS|NOT_FOUND|FAILED_PRECONDITION|UNAVAILABLE|RESOURCE_EXHAUSTED)\b", error.stderr or "")
            step = " ".join(error.cmd[1:4])
            reason = step + " failed " + (codes[0] if codes else "exit " + str(error.returncode))
            for permission in PERMISSIONS:
                if permission in (error.stderr or ""):
                    reason += " " + permission
        raise SystemExit("STOP. Inspect any partial changes before retrying. " + reason)
