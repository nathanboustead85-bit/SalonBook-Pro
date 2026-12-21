"""Owner staging IAM metadata only. Never invoke a service or print identities."""
import datetime
import json
import re
import subprocess

PROJECT = 'boustio-staging'
ACCOUNT = 'boustio-staging-auth-verifier@boustio-staging.iam.gserviceaccount.com'
CUSTOM = 'projects/' + PROJECT + '/roles/'


def read(*args):
    result = subprocess.run(['gcloud', *args, '--quiet', '--format=json'],
                            timeout=90, capture_output=True, check=True)
    return json.loads(result.stdout)


def require(ok, label):
    if not ok:
        raise SystemExit('UNVERIFIED · ' + label)


def bindings(policy):
    require(policy.get('etag') and isinstance(policy.get('bindings', []), list), 'policy metadata')
    rows = policy.get('bindings', [])
    for row in rows:
        require(isinstance(row['members'], list) and row['members'] and
                all(isinstance(m, str) and m for m in row['members']) and
                isinstance(row['role'], str), 'binding')
        if 'condition' in row:
            require(policy.get('version') == 3 and row['condition']['expression'], 'condition')
    return rows


def inspect(call=read):
    stage = 'project'
    try:
        p = call('projects', 'describe', PROJECT)
        require(p['projectId'] == PROJECT and str(p['projectNumber']) == '1035453677284'
                and p['lifecycleState'] == 'ACTIVE', stage)
        sa = ('iam', 'service-accounts')
        scope = '--project=' + PROJECT
        stage = 'verifier identity'
        account = call(*sa, 'describe', ACCOUNT, scope)
        require(account['email'] == ACCOUNT and account['projectId'] == PROJECT
                and account.get('uniqueId') and not account.get('disabled'), stage)
        stage = 'project policy'
        policy = ('projects', 'get-iam-policy', PROJECT)
        before = call(*policy)
        rows = bindings(before)
        require(rows and before.get('version') == 3, stage)
        grants = [b for b in rows if 'serviceAccount:' + ACCOUNT in b['members']]
        print('Direct project grants', len(grants))
        # Compare only the observable direct profile from the owner's 21 Dec review.
        matches = len(grants) == 1
        for b in grants:
            role = b['role']
            stage = 'role definition'
            if re.fullmatch(r'roles/[a-zA-Z0-9_.]+', role):
                args = (role,)
                label = 'Auth Viewer' if role == 'roles/firebaseauth.viewer' else 'other predefined'
            else:
                require(re.fullmatch(re.escape(CUSTOM) + r'[a-zA-Z0-9_.]+', role), 'role scope')
                args = (role[len(CUSTOM):], scope)
                label = 'staging custom'
            definition = call('iam', 'roles', 'describe', *args)
            permissions = definition['includedPermissions']
            require(definition['name'] == role and not definition.get('deleted')
                    and definition['stage'] in ('GA', 'BETA', 'ALPHA')
                    and isinstance(permissions, list) and permissions
                    and all(isinstance(item, str) and item for item in permissions), stage)
            matches = (matches and role.startswith(CUSTOM) and 'condition' not in b
                       and permissions == ['firebaseauth.users.get'])
            print(label, 'conditional' if 'condition' in b else 'unconditional',
                  'permissions', len(permissions))
            print('Auth users.get', 'firebaseauth.users.get' in permissions,
                  'other Auth user permissions', sum(x.startswith('firebaseauth.users.')
                  and x != 'firebaseauth.users.get' for x in permissions),
                  'datastore', sum(x.startswith('datastore.') for x in permissions))
        stage = 'user key metadata'
        keys = call(*sa, 'keys', 'list', '--iam-account=' + ACCOUNT, '--managed-by=user', scope)
        require(isinstance(keys, list), stage)
        print('User-managed keys', len(keys))
        stage = 'account policy'
        direct = bindings(call(*sa, 'get-iam-policy', ACCOUNT, scope))
        print('Account policy bindings', len(direct))
        stage = 'project policy readback'
        require(call(*policy).get('etag') == before['etag'], stage)
        if not matches or keys or direct:
            raise SystemExit('REVIEW · verifier direct profile differs · G1 OPEN')
        print('MATCH · verifier direct profile only · G1 OPEN')
    except (OSError, subprocess.SubprocessError, ValueError, KeyError, TypeError, AttributeError):
        raise SystemExit('UNVERIFIED · ' + stage) from None


if __name__ == '__main__':
    print('Staging verifier', datetime.datetime.now(datetime.timezone.utc).isoformat(), flush=True)
    inspect()
