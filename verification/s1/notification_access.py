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


def binding_summary(binding, owner, permissions):
    """Report additive grants without exposing principals or condition text."""
    if not WATCH.intersection(permissions):
        return []
    role = binding['role']
    label = role if role.startswith('roles/') else 'custom'
    condition = 'conditional (unevaluated)' if 'condition' in binding else 'unconditional'
    flags = ','.join(sorted(p.removeprefix('pubsub.') for p in WATCH & permissions))
    identities = {
        owner: 'active user',
        'serviceAccount:service-'+N+'@gcf-admin-robot.iam.gserviceaccount.com': 'Functions agent pattern',
        'serviceAccount:service-'+N+'@firebase-rules.iam.gserviceaccount.com': 'Rules agent pattern',
        'serviceAccount:firebase-rules@system.gserviceaccount.com': 'Rules system pattern',
    }
    return [label+' '+identities.get(member,'unclassified')+' '+condition+' '+flags
            for member in binding['members']]


def inspect(call=read, bindings_only=False):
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
    if not bindings_only:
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
        if bindings_only:
            review.extend(binding_summary(b, owner, perms))
            continue
        others = [m for m in members if m != owner]
        if others and WATCH & perms:
            label = role if role.startswith('roles/') else 'custom'
            review.append(label+' other members '+str(len(others))+' '+
                          ','.join(sorted(p.split('.')[-1] for p in WATCH & perms)))
    if call('projects','get-iam-policy',P)['etag'] != policy['etag']:
        raise ValueError()
    if bindings_only:
        return ['Project grants '+datetime.now(timezone.utc).isoformat(timespec='seconds'),
                *review, 'HOLD. No effective-access or delivery finding. No changes.']
    return ['Staging names unused '+datetime.now(timezone.utc).isoformat(timespec='seconds'),
            'Active user direct Pub/Sub prerequisites missing '+str(len(NEED-grants)),
            'Other relevant project bindings '+str(len(review)), *review,
            'Review only. No effective access, billing rights or setup decision.']


if __name__ == '__main__':
    try:
        if sys.argv[1:] not in ([], ['--bindings-only']):
            raise ValueError()
        print(*inspect(bindings_only=bool(sys.argv[1:])), sep='\n')
    except Exception:
        sys.exit('STOP. Project, services, names or access unresolved. No changes.')
