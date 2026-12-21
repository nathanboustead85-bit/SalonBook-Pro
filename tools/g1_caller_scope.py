"""Summarise only the direct IAM policies of two staging service accounts."""
from datetime import datetime, timezone
import json
import subprocess
import sys

PROJECT = 'boustio-staging'
ACCOUNTS = {'calendar': 'calendar', 'booking-writer': 'writer'}
POOL = 'principal://iam.googleapis.com/projects/1035453677284/locations/global/workloadIdentityPools/'
SUBJECTS = {
    'repo:nathanboustead85-bit/SalonBook-Pro:environment:boustio-staging': 'repo+environment',
    'repo:nathanboustead85-bit@346351662/SalonBook-Pro@1438383994:environment:boustio-staging':
        'repo+IDs+environment',
}
ROLES = {'roles/iam.' + role for role in (
    'workloadIdentityUser', 'serviceAccountUser', 'serviceAccountTokenCreator',
    'serviceAccountOpenIdTokenCreator', 'serviceAccountAdmin', 'serviceAccountKeyAdmin',
    'serviceAccountViewer', 'securityReviewer')}


def classify(member, account):
    if member in ('allUsers', 'allAuthenticatedUsers'):
        return 'public'
    if member == 'serviceAccount:' + account:
        return 'self'
    for prefix in ('user:', 'group:', 'domain:', 'serviceAccount:', 'deleted:', 'principalSet://',
                   'principal://'):
        if member.startswith(prefix):
            return prefix.rstrip(':/')
    return 'other'


def summarise(policy, name):
    if not isinstance(policy, dict) or not policy.get('etag') or not isinstance(policy.get('bindings', []), list):
        raise ValueError()
    account = f'boustio-staging-{name}@{PROJECT}.iam.gserviceaccount.com'
    prefix = POOL + 'boustio-github-' + ACCOUNTS[name] + '-staging/subject/'
    result = []
    for binding in policy.get('bindings', []):
        role = binding['role']
        if not isinstance(role, str) or not isinstance(binding['members'], list) or not binding['members']:
            raise ValueError()
        for member in binding['members']:
            if not isinstance(member, str) or not member:
                raise ValueError()
            kind = classify(member, account)
            if member.startswith(prefix):
                kind = 'dedicated pool / ' + SUBJECTS.get(member[len(prefix):], 'other subject')
            label = role if role in ROLES else ('custom role' if role.startswith(('projects/', 'organizations/'))
                                               else 'other role')
            scope = 'condition present' if 'condition' in binding else 'unconditional'
            result.append(f'{label} | {kind} | {scope}')
    return sorted(result)


def main():
    print(datetime.now(timezone.utc).isoformat(), flush=True)
    for name in ACCOUNTS:
        print(name, flush=True)
        raw = subprocess.run(['gcloud', 'iam', 'service-accounts', 'get-iam-policy',
                              f'boustio-staging-{name}@{PROJECT}.iam.gserviceaccount.com',
                              '--project=' + PROJECT, '--quiet', '--format=json'],
                             check=True, capture_output=True, timeout=90)
        rows = summarise(json.loads(raw.stdout), name)
        for row in rows:
            print(row)
        print('Direct grants:', len(rows))
    print('G1 OPEN · direct policy only')


if __name__ == '__main__':
    try:
        main()
    except (OSError, subprocess.SubprocessError, ValueError, KeyError, TypeError):
        sys.exit('UNVERIFIED · read unavailable or incomplete. No change requested.')
