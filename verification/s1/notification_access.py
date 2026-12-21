"""Read-only preflight for the two approved staging Pub/Sub names. No payloads."""
from datetime import datetime, timezone
import json
import os
import re
import subprocess
import sys

P = 'boustio-staging'
N = '1035453677284'
T = 'boustio-s1-budget'
NEED = {'pubsub.topics.' + x for x in
        ('create','list','get','getIamPolicy','setIamPolicy','attachSubscription','delete')}
NEED |= {'pubsub.subscriptions.' + x for x in
         ('create','list','get','getIamPolicy','consume','delete')}
WATCH = {'pubsub.topics.publish','pubsub.topics.attachSubscription','pubsub.topics.setIamPolicy',
         'pubsub.subscriptions.consume','pubsub.subscriptions.setIamPolicy',
         'pubsub.subscriptions.update','pubsub.snapshots.seek'}


def read(*args):
    scope = [] if args[:3] == ('iam','roles','describe') and args[3].startswith('roles/') else ['--project='+P]
    result = subprocess.run(['gcloud', *args, *scope, '--format=json'],
        env=dict(os.environ, CLOUDSDK_CORE_DISABLE_PROMPTS='1'),
        check=True, capture_output=True, stdin=subprocess.DEVNULL, timeout=45)
    return json.loads(result.stdout)


def inspect(call=read):
    project = call('projects','describe',P)
    if (project['projectId'] != P or str(project['projectNumber']) != N or
            project['lifecycleState'] != 'ACTIVE' or project.get('parent')):
        raise ValueError()
    active, = call('auth','list','--filter=status:ACTIVE')
    email = active['account']
    if '@' not in email or email.endswith('gserviceaccount.com'):
        raise ValueError()
    owner = 'user:' + email.lower()
    enabled = {s['config']['name'] for s in call('services','list','--enabled')}
    if not {'pubsub.googleapis.com','iam.googleapis.com','cloudresourcemanager.googleapis.com'} <= enabled:
        raise ValueError()
    for kind, name in [('topics', T), ('subscriptions', T+'-pull')]:
        rows = call('pubsub',kind,'list')
        if not isinstance(rows,list) or any(r['name'].split('/')[-1] == name for r in rows):
            raise ValueError()
    policy = call('projects','get-iam-policy',P)
    if not policy.get('etag') or not policy['bindings']:
        raise ValueError()
    grants = set()
    review = []
    cache = {}
    for b in policy['bindings']:
        role = b['role']
        if role not in cache:
            if re.fullmatch(r'roles/[A-Za-z0-9_.]+', role):
                key = role
            elif re.fullmatch('projects/'+P+r'/roles/[A-Za-z0-9_.]+',role):
                key = role.split('/')[-1]
            else:
                raise ValueError()
            data = call('iam','roles','describe',key)
            if data['name'] != role or data.get('deleted') or data.get('stage') == 'DISABLED':
                raise ValueError()
            cache[role] = set(data['includedPermissions'])
        perms = cache[role]
        members = b['members']
        if not members or not isinstance(members,list):
            raise ValueError()
        if owner in members and 'condition' not in b:
            grants.update(perms)
        others = [m for m in members if m != owner]
        if others and WATCH & perms:
            label = role if role.startswith('roles/') else 'custom'
            review.append(label+' other members '+str(len(others))+' '+
                          ','.join(sorted(p.split('.')[-1] for p in WATCH & perms)))
    if call('projects','get-iam-policy',P)['etag'] != policy['etag']:
        raise ValueError()
    return ['Staging names unused '+datetime.now(timezone.utc).isoformat(timespec='seconds'),
            'Active user direct Pub/Sub prerequisites missing '+str(len(NEED-grants)),
            'Other relevant project bindings '+str(len(review)), *review,
            'Review only. No effective access, billing rights or setup decision.']


if __name__ == '__main__':
    try:
        print(*inspect(), sep='\n')
    except Exception:
        sys.exit('STOP. Project, services, names or access unresolved. No changes.')
