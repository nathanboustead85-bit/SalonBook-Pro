"""Read-only staged policy evaluation. No application, document or token calls."""
from datetime import datetime, timezone
import json
import os
import subprocess
import sys

P='boustio-staging'
NUMBER='1035453677284'
DB='boustio-synthetic'
ROLES=('calendar','booking-writer','auth-verifier')
ENTITY=tuple('datastore.entities.'+p for p in ('get','list','create','update','delete'))
DATABASE='datastore.databases.get'
AUTH=('firebaseauth.users.get','firebaseauth.users.update')
EXPECTED=({ENTITY[0],ENTITY[1],DATABASE,AUTH[0]},
          {ENTITY[0],ENTITY[2],ENTITY[3],DATABASE},{AUTH[0]})
CONDITION=('resource.type == "firestore.googleapis.com/Database" && '
           'resource.name == "projects/boustio-staging/databases/boustio-synthetic"')


def read(*args):
    predefined=args[:3]==('iam','roles','describe') and args[3].startswith('roles/')
    scope=[] if predefined else ['--project='+P]
    result=subprocess.run(['gcloud',*args,*scope,'--format=json'],
        env=dict(os.environ,CLOUDSDK_CORE_DISABLE_PROMPTS='1'),
        stdin=subprocess.DEVNULL,capture_output=True,timeout=45,check=True)
    return json.loads(result.stdout)


def account(role):
    return P+'-'+role+'@'+P+'.iam.gserviceaccount.com'


def matrix():
    for role,allowed in zip(ROLES,EXPECTED):
        for db,perms in [(DB,ENTITY+(DATABASE,)),('(default)',ENTITY),('auth',AUTH)]:
            for permission in perms:
                yield role,db,permission,permission in allowed and db!='(default)'


def evaluate(call,role,db,permission):
    ctx=[]
    if db=='auth':
        target='//cloudresourcemanager.googleapis.com/projects/'+P
    else:
        name=f'projects/{P}/databases/{db}'
        target='//firestore.googleapis.com/'+name
        ctx=['--resource-name='+name,'--resource-service=firestore.googleapis.com',
             '--resource-type=firestore.googleapis.com/Database']
    email=account(role)
    result=call('policy-intelligence','troubleshoot-policy','iam',target,
                '--principal-email='+email,'--permission='+permission,*ctx)
    t=result.get('accessTuple',{})
    if (t.get('principal'),t.get('permission'),t.get('fullResourceName'))!=(email,permission,target):
        return None
    allow=result.get('allowPolicyExplanation',{}).get('allowAccessState')
    deny=result.get('denyPolicyExplanation',{}).get('denyAccessState')
    overall=result.get('overallAccessState')
    if allow not in ('ALLOW_ACCESS_STATE_GRANTED','ALLOW_ACCESS_STATE_NOT_GRANTED'):
        return None
    if deny not in ('DENY_ACCESS_STATE_DENIED','DENY_ACCESS_STATE_NOT_DENIED'):
        return None
    permitted=allow=='ALLOW_ACCESS_STATE_GRANTED' and deny=='DENY_ACCESS_STATE_NOT_DENIED'
    if overall!=('CAN_ACCESS' if permitted else 'CANNOT_ACCESS'):
        return None
    return permitted


def direct(call,bindings):
    roles={}
    lines=[]
    for role,expected in zip(ROLES,EXPECTED):
        selected=set()
        other=set()
        condition_ok=True
        for row in bindings:
            if 'serviceAccount:'+account(role) not in row['members']:
                continue
            name=row['role']
            if name not in roles:
                if name.startswith('projects/'+P+'/roles/'):
                    args=(name.split('/')[-1],)
                elif name.startswith('roles/'):
                    args=(name,)
                else:
                    raise ValueError()
                info=call('iam','roles','describe',*args)
                if info['name']!=name or info.get('deleted') or info.get('stage')!='GA' or not info.get('includedPermissions'):
                    raise ValueError()
                roles[name]=set(info['includedPermissions'])
            perms=roles[name]
            db=perms.intersection(ENTITY+(DATABASE,))
            auth=perms.intersection(AUTH)
            if db and row.get('condition',{}).get('expression')!=CONDITION:
                condition_ok=False
            if auth and 'condition' in row:
                condition_ok=False
            selected.update(db|auth)
            other.update(perms-db-auth)
        match='match' if selected==expected and condition_ok else 'REVIEW'
        lines.append(f'{role} direct selected {match}, other permissions {len(other)}')
    return lines


def inspect(call=read):
    project=call('projects','describe',P)
    if project.get('parent') or project['projectId']!=P or str(project['projectNumber'])!=NUMBER or project['lifecycleState']!='ACTIVE':
        raise ValueError()
    enabled={s['config']['name'] for s in call('services','list','--enabled')}
    if not {'iam.googleapis.com','cloudresourcemanager.googleapis.com'}<=enabled:
        raise ValueError()
    args=('projects','get-iam-policy',P)
    policy=call(*args)
    if policy.get('version')!=3 or not policy.get('etag') or not policy.get('bindings'):
        raise ValueError()
    lines=['S1 policy '+datetime.now(timezone.utc).isoformat(timespec='seconds')]
    try:
        lines.extend(direct(call,policy['bindings']))
    except Exception:
        lines.append('Direct role expansion incomplete')
    # No budget or notification changes. Checking enablement makes no call to Billing.
    lines.append('Budget API listed '+str('billingbudgets.googleapis.com' in enabled))
    if 'policytroubleshooter.googleapis.com' not in enabled:
        lines.append('Troubleshooter absent. Effective decisions UNKNOWN. No activation.')
    else:
        print('Evaluating staging policies only. Up to 39 checks.',flush=True)
        checks=list(matrix())
        matched=0
        gaps=[]
        failed=set()
        for role,db,perm,expected in checks:
            if db in failed:
                continue
            try:
                actual=evaluate(call,role,db,perm)
            except Exception:
                failed.add(db)
                continue
            if actual is None:
                continue
            if actual==expected:
                matched+=1
            else:
                gaps.append(role+'/'+db+'/'+perm)
        lines.append(f'Policy model matched {matched}/{len(checks)}, mismatches {len(gaps)}, unknown {len(checks)-matched-len(gaps)}')
        lines.extend('REVIEW '+item for item in gaps)
    if call(*args)!=policy:
        raise ValueError()
    return lines+['Policy evidence only. No runtime or release decision.']


if __name__=='__main__':
    try:
        print(*inspect(),sep='\n')
    except Exception:
        sys.exit('S1 incomplete or changed. No enablement. Share only this status.')
