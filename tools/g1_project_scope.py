"""Owner-only static staging allow-policy review. Print aggregate findings only."""
import datetime
import json
import subprocess
import sys
from collections import Counter

PROJECT = 'boustio-staging'
NUMBER = '1035453677284'
PREFIX = 'projects/' + PROJECT + '/roles/'
SYNTHETIC = ('resource.type == "firestore.googleapis.com/Database" && '
             'resource.name == "projects/boustio-staging/databases/boustio-synthetic"')
EXPECTED = {
    'calendar': ('boustio-staging-calendar', [('roles/datastore.viewer', SYNTHETIC),
                                              ('roles/firebaseauth.viewer', None)]),
    'writer': ('boustio-staging-booking-writer', [(PREFIX + 'BoustioStagingBookingWriter', SYNTHETIC)]),
    'reviewer': ('boustio-review-reader', [(PREFIX + 'BoustioReviewMetadata', None)]),
}
FIELDS = ('datastore.entities.get', 'datastore.entities.list', 'datastore.entities.create',
          'datastore.entities.update', 'datastore.entities.delete', 'datastore.databases.get',
          'firebaseauth.users.get', 'firebaseauth.users.update')


def read(*args):
    data = subprocess.run(['gcloud', *args, '--quiet', '--format=json'],
                          capture_output=True, timeout=90, check=True)
    return json.loads(data.stdout)


def require(ok, label):
    if not ok:
        raise SystemExit('STOP · ' + label + ' · G1 OPEN')


def inspect(call=read):
    project = call('projects', 'describe', PROJECT)
    require(project['projectId'] == PROJECT and str(project['projectNumber']) == NUMBER
            and project['lifecycleState'] == 'ACTIVE' and not project.get('parent'), 'project or parent')
    policy = ('projects', 'get-iam-policy', PROJECT)
    before = call(*policy)
    require(before.get('etag') and before.get('version') == 3
            and isinstance(before['bindings'], list), 'policy incomplete')
    direct = {key: [] for key in EXPECTED}
    indirect = Counter()
    for row in before['bindings']:
        members = row['members']
        require(isinstance(members, list) and members and all(isinstance(m, str) and m for m in members)
                and isinstance(row['role'], str) and row['role'], 'binding incomplete')
        condition = None
        if 'condition' in row:
            condition = row['condition']['expression']
            require(isinstance(condition, str) and condition.strip(), 'condition incomplete')
        for key, (name, _) in EXPECTED.items():
            member = f'serviceAccount:{name}@{PROJECT}.iam.gserviceaccount.com'
            if member in members:
                direct[key].append((row['role'], condition))
        for member in members:
            if member in ('allUsers', 'allAuthenticatedUsers'):
                indirect['public'] += 1
            elif member.startswith(('group:', 'domain:', 'principalSet://')):
                indirect['collective'] += 1
            elif not member.startswith(('user:', 'serviceAccount:', 'principal://')):
                indirect['other'] += 1

    lines = []
    for key, (_, expected) in EXPECTED.items():
        require(Counter(direct[key]) == Counter(expected), key + ' direct grants changed')
        for role, condition in expected:
            args = (role,) if role.startswith('roles/') else (role[len(PREFIX):], '--project=' + PROJECT)
            definition = call('iam', 'roles', 'describe', *args)
            permissions = definition['includedPermissions']
            require(definition['name'] == role and definition['stage'] == 'GA'
                    and not definition.get('deleted') and isinstance(permissions, list) and permissions
                    and all(isinstance(p, str) and p for p in permissions), key + ' role incomplete')
            flags = ', '.join(p.split('.', 1)[1] for p in FIELDS if p in permissions) or 'none selected'
            scope = 'synthetic condition' if condition else 'unconditional'
            lines.append(f'{key} {scope} {flags} ({len(permissions)} total)')
    require(call(*policy).get('etag') == before['etag'], 'policy changed')
    print('Selected permissions · entity get/list/create/update/delete, DB get, Auth get/update')
    print(*lines, sep='\n')
    print('Project member occurrences · public {public}, collective {collective}, other {other}'.format(
        public=indirect['public'], collective=indirect['collective'], other=indirect['other']))
    if indirect:
        print('REVIEW · resolve possible indirect grants separately')
    print('G1 OPEN · role contents only. No effective denial or runtime proof.')


if __name__ == '__main__':
    print('G1 staging', datetime.datetime.now(datetime.timezone.utc).isoformat(), flush=True)
    try:
        inspect()
    except (OSError, subprocess.SubprocessError, ValueError, KeyError, TypeError, AttributeError):
        sys.exit('UNVERIFIED · incomplete metadata read · G1 OPEN')
