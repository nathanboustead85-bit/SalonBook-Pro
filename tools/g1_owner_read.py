"""Read-only Boustio staging owner check. No IAM writes or credential export."""
import datetime
import hashlib
import json
import subprocess
import sys

PROJECT = 'boustio-staging'
NUMBER = '1035453677284'
POOL = 'boustio-review-v1'
BASE = f'projects/{NUMBER}/locations/global/workloadIdentityPools/{POOL}'
PROVIDER = 'github-review'
ACCOUNT = f'boustio-review-reader@{PROJECT}.iam.gserviceaccount.com'
ROLE = f'projects/{PROJECT}/roles/BoustioReviewMetadata'
PERMISSIONS = sorted(['cloudfunctions.functions.list', 'firebaseappcheck.services.get',
                      'firebaserules.releases.get', 'firebaserules.releases.list',
                      'firebaserules.rulesets.get', 'resourcemanager.projects.getIamPolicy'])
# SHA-256 of the exact reviewed ten-condition string in reviewer_trust_plan.json.
CONDITION = '4cf91b0bf3fd152d8cb704ce402c514d6c9b0883887eb67aac8c87b1e0c46847'


def read(*args):
    result = subprocess.run(['gcloud', *args, '--project=' + PROJECT, '--quiet', '--format=json'],
                            capture_output=True, timeout=90, check=True)
    return json.loads(result.stdout)


def require(ok, label):
    if not ok:
        raise SystemExit('REVIEW REQUIRED · ' + label)


def inspect(call=read):
    project = call('projects', 'describe', PROJECT)
    require(project['projectId'] == PROJECT and str(project['projectNumber']) == NUMBER
            and project['lifecycleState'] == 'ACTIVE' and not project.get('parent'), 'project')
    chain = call('projects', 'get-ancestors', PROJECT)
    if isinstance(chain, dict):
        chain = chain['ancestor']
    require(isinstance(chain, list) and len(chain) == 1, 'ancestry')
    node = chain[0].get('resourceId', chain[0])
    require(node.get('type') == 'project' and str(node.get('id')) in (PROJECT, NUMBER)
            and (node is chain[0] or not {'id', 'type'}.intersection(chain[0])), 'ancestry')
    print('Standalone staging project matched')
    iam = ('iam', 'service-accounts')
    account = call(*iam, 'describe', ACCOUNT)
    require(account['email'] == ACCOUNT and account['projectId'] == PROJECT and
            account.get('uniqueId') and not account.get('disabled'), 'account')
    require(call(*iam, 'keys', 'list', '--iam-account=' + ACCOUNT, '--managed-by=user') == [],
            'user key inventory')
    role = call('iam', 'roles', 'describe', 'BoustioReviewMetadata')
    require(role['name'] == ROLE and role['stage'] == 'GA' and not role.get('deleted')
            and sorted(role['includedPermissions']) == PERMISSIONS, 'role')
    policy = call('projects', 'get-iam-policy', PROJECT)
    member = 'serviceAccount:' + ACCOUNT
    direct = [b for b in policy['bindings'] if b['role'] == ROLE or member in b['members']]
    require(policy.get('etag') and direct == [{'role': ROLE, 'members': [member]}], 'direct role')
    require(not any(b['role'] == 'roles/editor' and
                    f'serviceAccount:{PROJECT}@appspot.gserviceaccount.com' in b['members']
                    for b in policy['bindings']), 'App Engine direct Editor grant')
    print('Reader direct role matched, no user keys, App Engine direct Editor absent')
    pools = ('iam', 'workload-identity-pools')
    loc = '--location=global'
    scope = '--workload-identity-pool=' + POOL
    pool = call(*pools, 'describe', POOL, loc)
    require(pool['name'] == BASE and pool['state'] == 'ACTIVE' and not pool.get('disabled'), 'pool')
    providers = call(*pools, 'providers', 'list', loc, scope, '--show-deleted')
    name = BASE + '/providers/' + PROVIDER
    require(isinstance(providers, list) and len(providers) == 1 and providers[0]['name'] == name,
            'provider inventory')
    p = call(*pools, 'providers', 'describe', PROVIDER, loc, scope)
    require(p['name'] == name and p['state'] == 'ACTIVE' and not p.get('disabled')
            and p['oidc']['issuerUri'] == 'https://token.actions.githubusercontent.com'
            and not p['oidc'].get('allowedAudiences') and not p['oidc'].get('jwksJson')
            and p['attributeMapping'] == {'google.subject': "assertion.repository_id + '-metadata-review'"}
            and hashlib.sha256(p['attributeCondition'].encode()).hexdigest() == CONDITION, 'provider')
    binding = {'role': 'roles/iam.workloadIdentityUser',
               'members': ['principal://iam.googleapis.com/' + BASE + '/subject/1438383994-metadata-review']}
    require(call(*iam, 'get-iam-policy', ACCOUNT)['bindings'] == [binding], 'direct caller policy')
    print('Provider, ten conditions and direct reader caller matched')
    print('G1 OPEN · configuration only, effective access and runtime checks outstanding')


if __name__ == '__main__':
    print('Boustio staging G1', datetime.datetime.now(datetime.timezone.utc).isoformat(), flush=True)
    try:
        inspect()
    except (OSError, subprocess.SubprocessError, ValueError, KeyError, TypeError, AttributeError):
        sys.exit('UNVERIFIED · incomplete response or unavailable read. No changes requested.')
