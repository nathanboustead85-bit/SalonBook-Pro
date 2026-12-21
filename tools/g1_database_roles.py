"""Owner Cloud Shell. Read staging IAM metadata only, with redacted output."""
import datetime
import json
import subprocess
import sys

PROJECT = 'boustio-staging'
NUMBER = '1035453677284'
READER = 'boustio-staging-calendar@boustio-staging.iam.gserviceaccount.com'
WRITER = 'boustio-staging-booking-writer@boustio-staging.iam.gserviceaccount.com'
ROLE = 'projects/boustio-staging/roles/BoustioStagingBookingWriter'
EXPRESSION = ('resource.type == "firestore.googleapis.com/Database" && '
              'resource.name == "projects/boustio-staging/databases/boustio-synthetic"')
WRITE = sorted(['datastore.entities.get', 'datastore.entities.create',
                'datastore.entities.update', 'datastore.databases.get'])


def read(*args):
    result = subprocess.run(['gcloud', *args, '--project=' + PROJECT, '--quiet', '--format=json'],
                            check=True, timeout=90, capture_output=True)
    return json.loads(result.stdout)


def require(condition, label):
    if not condition:
        raise SystemExit('REVIEW REQUIRED · ' + label)


def check_binding(rows, role, title):
    require(len(rows) == 1 and rows[0]['role'] == role, title + ' role or extra direct grants')
    condition = rows[0].get('condition') or {}
    require(condition.get('title') == title and condition.get('expression') == EXPRESSION,
            title + ' missing or different condition')


def inspect(call=read):
    project = call('projects', 'describe', PROJECT)
    require(project['projectId'] == PROJECT and str(project['projectNumber']) == NUMBER
            and project['lifecycleState'] == 'ACTIVE', 'project')
    for label, email in [('Calendar', READER), ('Writer', WRITER)]:
        account = call('iam', 'service-accounts', 'describe', email)
        require(account['projectId'] == PROJECT and account['email'] == email and
                account.get('uniqueId') and not account.get('disabled'), label + ' identity')
        keys = call('iam', 'service-accounts', 'keys', 'list', '--iam-account=' + email,
                    '--managed-by=user')
        require(keys == [], label + ' user key inventory')
        print(label, 'account enabled, zero user-managed keys')
    role = call('iam', 'roles', 'describe', 'BoustioStagingBookingWriter')
    require(role['name'] == ROLE and role['stage'] == 'GA' and not role.get('deleted')
            and sorted(role['includedPermissions']) == WRITE, 'writer permissions')
    policy = call('projects', 'get-iam-policy', PROJECT)
    require(policy.get('version') == 3 and policy.get('etag') and
            isinstance(policy.get('bindings'), list), 'incomplete project policy')
    def direct(email):
        return [b for b in policy['bindings'] if 'serviceAccount:' + email in b['members']]
    writer = direct(WRITER)
    check_binding(writer, ROLE, 'SyntheticBookingWriterOnly')
    require(writer[0]['members'] == ['serviceAccount:' + WRITER] and
            sum(b['role'] == ROLE for b in policy['bindings']) == 1, 'writer role sharing')
    print('Writer direct synthetic condition and four permissions matched')
    reader = direct(READER)
    auth = [b for b in reader if b['role'] == 'roles/firebaseauth.viewer']
    if auth:
        print('Calendar Auth Viewer direct grant:', 'conditional' if all(b.get('condition') for b in auth)
              else 'unconditional', '· review need and scope')
    else:
        print('Calendar Auth Viewer direct grant absent · review change and revocation lookup')
    check_binding([b for b in reader if b not in auth], 'roles/datastore.viewer', 'SyntheticCalendarReaderOnly')
    require(len(auth) <= 1, 'multiple Auth Viewer bindings')
    print('Calendar direct synthetic condition matched')
    require(call('projects', 'get-iam-policy', PROJECT).get('etag') == policy['etag'],
            'project policy changed during inspection')
    print('G1 OPEN · direct policy only. Effective access and runtime use unverified.')


if __name__ == '__main__':
    print('G1 database roles', datetime.datetime.now(datetime.timezone.utc).isoformat(), flush=True)
    try:
        inspect()
    except (OSError, subprocess.SubprocessError, ValueError, KeyError, TypeError, AttributeError):
        sys.exit('UNVERIFIED · unavailable or incomplete read. No changes requested.')
