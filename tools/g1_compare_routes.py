"""Compare a known two-route condition. No generic CEL evaluation or policy writes."""
import datetime
import json
import re
import subprocess
import sys

POOL = 'boustio-github-staging'
PROVIDER = 'github-actions'
NAME = f'projects/1035453677284/locations/global/workloadIdentityPools/{POOL}/providers/{PROVIDER}'
REPO = 'nathanboustead85-bit/SalonBook-Pro'
SUB = 'repo:nathanboustead85-bit@346351662/SalonBook-Pro@1438383994:environment:boustio-staging'
SHARED = dict(repository_id='1438383994', repository_owner_id='346351662',
              repository=REPO, sub=SUB, event_name='workflow_dispatch')
ROUTES = [('boustio-staging-identity', 'boustio-staging-identity'),
          ('boustio-release-integration', 'staging-runtime-iam-probe')]


def clause(key, value):
    literal = re.escape(value)
    return rf"""assertion\.{key}\s*==\s*(?:'{literal}'|"{literal}")"""


def route(branch, workflow):
    ref = 'refs/heads/' + branch
    file = f'{REPO}/.github/workflows/{workflow}.yml@{ref}'
    return r'\(\s*' + clause('ref', ref) + r'\s*&&\s*' + clause('workflow_ref', file) + r'\s*\)'


def matches(provider):
    if (provider['name'] != NAME or provider['state'] != 'ACTIVE' or provider.get('disabled')
            or provider['oidc']['issuerUri'] != 'https://token.actions.githubusercontent.com'
            or provider['oidc'].get('allowedAudiences') or provider['oidc'].get('jwksJson')
            or provider['attributeMapping']['google.subject'] != 'assertion.sub'):
        return False
    common = r'\s*&&\s*'.join(clause(k, v) for k, v in SHARED.items())
    pairs = r'\s*\|\|\s*'.join(route(*pair) for pair in ROUTES)
    pattern = common + r'\s*&&\s*\(\s*' + pairs + r'\s*\)'
    return re.fullmatch(pattern, provider['attributeCondition'].strip()) is not None


if __name__ == '__main__':
    print(datetime.datetime.now(datetime.timezone.utc).isoformat(), flush=True)
    try:
        result = subprocess.run(['gcloud','iam','workload-identity-pools','providers','describe',PROVIDER,
                                 '--location=global','--workload-identity-pool='+POOL,
                                 '--project=boustio-staging','--quiet','--format=json'],
                                check=True, capture_output=True, timeout=90)
        if not matches(json.loads(result.stdout)):
            sys.exit('REVIEW · provider or condition differs from the two recorded routes')
        print('MATCH · staging identity and integration inspector routes only in this condition')
        print('G1 OPEN · configuration only')
    except (ValueError, AttributeError, TypeError, KeyError, OSError, subprocess.SubprocessError):
        sys.exit('UNVERIFIED · incomplete or unavailable metadata')
