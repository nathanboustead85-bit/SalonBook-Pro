"""Read-only staging IAM comparison for the owner. Print no member names or policy text."""
from datetime import datetime, timezone
import json
import re
import subprocess
import sys

PROJECT = 'boustio-staging'
ROOT = 'projects/1035453677284/locations/global/workloadIdentityPools/'
SUBJECT = 'repo:nathanboustead85-bit@346351662/SalonBook-Pro@1438383994:environment:boustio-staging'
INSPECTOR = 'projects/boustio-staging/roles/BoustioStagingIamInspector'
VIEWER = 'roles/iam.serviceAccountViewer'
USER = 'roles/iam.workloadIdentityUser'
POOLS = {
    'inspector': ('boustio-github-staging', 'github-actions', 'staging-runtime-iam-probe'),
    'calendar': ('boustio-github-calendar-staging', 'github-calendar-reader', 'staging-calendar-reader-verification'),
    'writer': ('boustio-github-writer-staging', 'github-booking-writer', 'staging-booking-writer-verification')
}


def read(*args):
    project = [] if args == ('iam', 'roles', 'describe', VIEWER) else ['--project=' + PROJECT]
    response = subprocess.run(['gcloud', *args, *project, '--quiet', '--format=json'],
                              timeout=90, capture_output=True, check=True)
    return json.loads(response.stdout)


def member(label):
    return 'principal://iam.googleapis.com/' + ROOT + POOLS[label][0] + '/subject/' + SUBJECT


def require(condition):
    if not condition:
        raise ValueError()


def direct(policy, label):
    require(policy.get('etag') and isinstance(policy.get('bindings'), list))
    expected = [{'role': USER, 'members': [member(label)]}]
    if label == 'calendar':
        expected.append({'role': VIEWER, 'members': [member('inspector')]})
    return len(policy['bindings']) == len(expected) and all(b in policy['bindings'] for b in expected)


def inspector(policy):
    require(policy.get('etag') and isinstance(policy.get('bindings'), list))
    rows = [b for b in policy['bindings'] if member('inspector') in b['members']]
    return len(rows) == 1 and rows[0]['role'] == INSPECTOR and 'condition' not in rows[0]


def viewer(role):
    permissions = role['includedPermissions']
    require(role['name'] == VIEWER and isinstance(permissions, list) and permissions)
    return 'iam.serviceAccounts.get' in permissions and set(permissions) <= {
        'iam.serviceAccounts.get', 'iam.serviceAccounts.getIamPolicy', 'iam.serviceAccounts.list',
        'resourcemanager.projects.get', 'resourcemanager.projects.list'}


def restrictions(expression, workflow):
    repo = 'nathanboustead85-bit/SalonBook-Pro'
    ref = 'refs/heads/boustio-release-integration'
    wanted = dict(repository_id='1438383994', repository_owner_id='346351662', ref=ref,
                  environment=PROJECT, event_name='workflow_dispatch',
                  workflow_ref=f'{repo}/.github/workflows/{workflow}.yml@{ref}')
    optional = dict(repository=repo, sub=SUBJECT, runner_environment='github-hosted')
    seen = {}
    for clause in expression.split('&&'):
        match = re.fullmatch(r"""assertion\.([a-z_]+)\s*==\s*(['"])([^'"]+)\2""", clause.strip())
        if not match or match[1] in seen:
            return 'manual condition review'
        seen[match[1]] = match[3]
    if any(k not in wanted and optional.get(k) != v for k, v in seen.items()):
        return 'manual condition review'
    gaps = [key for key, value in wanted.items() if seen.get(key) != value]
    return 'review ' + ', '.join(gaps) if gaps else 'six scope comparisons matched'


def provider(label, call):
    pool, provider_id, workflow = POOLS[label]
    args = ('iam','workload-identity-pools')
    loc = '--location=global'
    scope = '--workload-identity-pool=' + pool
    info = call(*args, 'describe', pool, loc)
    require(info['name'] == ROOT + pool and info['state'] == 'ACTIVE' and not info.get('disabled'))
    providers = call(*args, 'providers', 'list', loc, scope, '--show-deleted')
    name = ROOT + pool + '/providers/' + provider_id
    require(isinstance(providers, list) and len(providers) == 1 and providers[0]['name'] == name)
    p = call(*args, 'providers', 'describe', provider_id, loc, scope)
    require(p['name'] == name and p['state'] == 'ACTIVE' and not p.get('disabled')
            and p['oidc']['issuerUri'] == 'https://token.actions.githubusercontent.com'
            and not p['oidc'].get('allowedAudiences') and not p['oidc'].get('jwksJson')
            and p['attributeMapping']['google.subject'] == 'assertion.sub')
    return restrictions(p.get('attributeCondition',''), workflow)


def main(call=read):
    print(datetime.now(timezone.utc).isoformat(), flush=True)
    project = call('projects','describe', PROJECT)
    require(project['projectId'] == PROJECT and str(project['projectNumber']) == '1035453677284'
            and project['lifecycleState'] == 'ACTIVE')
    checks = {
        'Calendar including exact inspector Viewer': lambda: direct(call('iam','service-accounts','get-iam-policy',
            'boustio-staging-calendar@boustio-staging.iam.gserviceaccount.com'), 'calendar'),
        'Writer exact caller': lambda: direct(call('iam','service-accounts','get-iam-policy',
            'boustio-staging-booking-writer@boustio-staging.iam.gserviceaccount.com'), 'writer'),
        'Same inspector principal at project': lambda: inspector(call('projects','get-iam-policy',PROJECT)),
        'Viewer metadata read allowlist': lambda: viewer(call('iam','roles','describe',VIEWER))
    }
    for label, check in checks.items():
        try:
            print(label, 'MATCH' if check() else 'REVIEW')
        except ERRORS:
            print(label, 'UNVERIFIED')
    for label in POOLS:
        try:
            print(label, provider(label, call))
        except ERRORS:
            print(label, 'provider unavailable or different, review')
    print('G1 OPEN · configuration comparison only')


ERRORS = (ValueError, KeyError, TypeError, AttributeError, OSError, subprocess.SubprocessError)
if __name__ == '__main__':
    try:
        main()
    except ERRORS:
        sys.exit('STOP · staging project identity unavailable or different')
