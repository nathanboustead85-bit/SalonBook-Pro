"""Owner-only metadata diagnostics. No changes, claims, raw expressions or gate decisions."""
from datetime import datetime, timezone
import json
import re
import subprocess

PROJECT = 'boustio-staging'
POOL_ROOT = 'projects/1035453677284/locations/global/workloadIdentityPools/'
PROVIDERS = {'inspector': ('boustio-github-staging', 'github-actions'),
             'calendar': ('boustio-github-calendar-staging', 'github-calendar-reader')}
VIEWER = 'roles/iam.serviceAccountViewer'
BASELINE = {'iam.serviceAccounts.get', 'iam.serviceAccounts.getIamPolicy',
            'iam.serviceAccounts.list', 'resourcemanager.projects.get', 'resourcemanager.projects.list'}
REPO = 'nathanboustead85-bit/SalonBook-Pro'
BRANCH = 'refs/heads/boustio-release-integration'
LABELS = {
    REPO: 'REPO', '1438383994':'REPO_ID', '346351662':'OWNER_ID',
    'nathanboustead85-bit':'OWNER', PROJECT:'STAGING', BRANCH:'BRANCH',
    'workflow_dispatch':'MANUAL', 'push':'PUSH', 'github-hosted':'HOSTED',
    'repo:nathanboustead85-bit@346351662/SalonBook-Pro@1438383994:environment:boustio-staging':'SUB_WITH_IDS',
    'repo:' + REPO + ':environment:' + PROJECT:'SUB_WITHOUT_IDS',
}
for workflow, label in [('staging-runtime-iam-probe','INSPECTOR'), ('shared-staging-hosting-inventory','HOSTING'),
                        ('staging-calendar-reader-verification','CALENDAR')]:
    LABELS[f'{REPO}/.github/workflows/{workflow}.yml@{BRANCH}'] = label + '_WORKFLOW'

# Only emit known labels. Never evaluate CEL or infer that a condition is satisfied.
FIELDS = set('repository repository_id repository_owner repository_owner_id ref environment event_name '
             'workflow_ref job_workflow_ref runner_environment sub aud'.split())
TOKEN = re.compile(r"""\s+|'[^'\\]*'|"[^"\\]*"|(?:assertion|attribute)\.[a-zA-Z_0-9]+|&&|\|\||==|!=|[()!,\[\]]|in\b""")


def structure(expr):
    if not expr:
        return 'no condition returned'
    tokens = []
    pos = 0
    while pos < len(expr):
        match = TOKEN.match(expr, pos)
        if not match or len(tokens) >= 100:
            return 'unsupported syntax, manual review'
        pos = match.end()
        token = match.group()
        if token.isspace():
            continue
        if token[0] in ('"', "'"):
            token = LABELS.get(token[1:-1], 'OTHER_VALUE')
        elif '.' in token:
            source, field = token.split('.')
            token = ('attr.' if source == 'attribute' else '') + field if field in FIELDS else 'OTHER_FIELD'
        tokens.append(token)
    return ' '.join(tokens) or 'empty condition'


def read(*args):
    project = [] if args == ('iam','roles','describe',VIEWER) else ['--project=' + PROJECT]
    result = subprocess.run(['gcloud', *args, *project, '--quiet', '--format=json'],
                            timeout=90, check=True, capture_output=True)
    return json.loads(result.stdout)


def details(label, call):
    if label == 'Viewer':
        role = call('iam','roles','describe',VIEWER)
        perms = role['includedPermissions']
        if role['name'] != VIEWER or not isinstance(perms,list) or not perms or not all(
                re.fullmatch(r'[A-Za-z][A-Za-z0-9.]+', p) for p in perms):
            raise ValueError()
        return ('get present=' + str('iam.serviceAccounts.get' in perms) +
                ', outside earlier list=' + (', '.join(sorted(set(perms)-BASELINE)) or 'none'))
    pool, provider = PROVIDERS[label]
    p = call('iam','workload-identity-pools','providers','describe',provider,
             '--location=global','--workload-identity-pool=' + pool)
    if p['name'] != POOL_ROOT + pool + '/providers/' + provider:
        raise ValueError()
    mapped = p['attributeMapping'].get('google.subject') == 'assertion.sub'
    return 'subject from sub=' + str(mapped) + ', condition shape: ' + structure(p.get('attributeCondition',''))


if __name__ == '__main__':
    print(datetime.now(timezone.utc).isoformat(), flush=True)
    for label in ['Viewer', *PROVIDERS]:
        try:
            print(label, details(label, read))
        except (OSError, subprocess.SubprocessError, KeyError, TypeError, AttributeError, ValueError):
            print(label, 'unavailable, review')
    print('G1 OPEN · diagnostic only')
