"""Owner Cloud Shell only. Refuse existing pools and unverified project authorities."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import urllib.request
import sys

ROOT = Path(__file__).resolve().parent
def verified(name, digest):
    data = (ROOT/name).read_bytes()
    if hashlib.sha256(data).hexdigest() != digest:
        sys.exit("STOP component checksum " + name)
    return data

verified('reviewer_scope.py','cda69b113c8542ab813f0719feb84f243a3cb769e0819b08cce615f3b1e33515')
sys.path.insert(0,str(ROOT))
import reviewer_scope as s
from reviewer_scope import check

PLAN=json.loads(verified('reviewer_trust_plan.json','1ecdd4276bf1a942254bc2a7d3d1dc6dfc9c8b7db12682c00fc104d8685a7867'))
POOL=PLAN['pool'].split('/')[-1]
PROVIDER=PLAN['provider']
P=('iam','workload-identity-pools')
LOC='--location=global'
SCOPE='--workload-identity-pool='+POOL
PROVIDERS=(*P,'providers')
ADMIN='firebase-adminsdk-fbsvc@boustio-staging.iam.gserviceaccount.com'
AGENT='service-'+s.NUMBER+'@gcf-admin-robot.iam.gserviceaccount.com'
GITHUB='https://api.github.com/repos/nathanboustead85-bit/SalonBook-Pro'

def public(path):
    with urllib.request.urlopen(GITHUB+path,timeout=20) as response:
        check(response.geturl()==GITHUB+path,'unexpected repository redirect')
        return json.load(response)

def github(get=public):
    repo=get('')
    check(str(repo['id'])=='1438383994' and str(repo['owner']['id'])=='346351662','repository identity')
    path='/environments/boustio-staging'
    env=get(path)
    check(env['can_admins_bypass'] is False and env['deployment_branch_policy']['custom_branch_policies']
          and any(r['type']=='required_reviewers' and r.get('reviewers') for r in env['protection_rules']),
          'review controls unavailable')
    check(any(row['type']=='branch' and row['name']=='boustio-release-integration'
              for row in get(path+'/deployment-branch-policies')['branch_policies']),'branch control')
    print('Required staging reviewers and integration branch rule verified')

FIREBASE_ROLE='roles/firebase.managementServiceAgent'
FIREBASE_MEMBER='serviceAccount:service-'+s.NUMBER+'@gcp-sa-firebase.iam.gserviceaccount.com'
POLICY_EDIT='resourcemanager.projects.setIamPolicy'

def authorities(policy, roles, owner):
    remaining={'owner','creator','functions','firebase'}
    unexpected=False
    known={
        'user:'+owner:'active-user',
        'serviceAccount:'+ADMIN:'staging-admin-sdk',
        'serviceAccount:'+AGENT:'functions-agent',
        FIREBASE_MEMBER:'firebase-agent',
        'serviceAccount:service-'+s.NUMBER+'@firebase-rules.iam.gserviceaccount.com':'rules-agent',
    }
    for b in policy['bindings']:
        name=b['role']
        if name==s.ROLE or not (roles[name] & (s.USE | {'resourcemanager.projects.setIamPolicy'})):
            continue
        if name==FIREBASE_ROLE:
            # Existing project agent only. No account-use authority in the observed role.
            check(roles[name] & (s.USE | {POLICY_EDIT}) == {POLICY_EDIT},
                  'Firebase agent authority changed')
            kind,expected='firebase',FIREBASE_MEMBER
        elif name=='roles/owner':
            kind,expected='owner','user:'+owner
        elif name=='roles/iam.serviceAccountTokenCreator':
            kind,expected='creator','serviceAccount:'+ADMIN
        elif name in ('roles/cloudfunctions.serviceAgent','roles/cloudfunctions.standardServiceAgent'):
            kind,expected='functions','serviceAccount:'+AGENT
        else:
            # Include project policy editors even when they have no account rights.
            # Classification is for diagnosis only and cannot authorize a new grant.
            unexpected=True
            category=name if name.startswith('roles/') else 'custom'
            impact=[]
            if 'resourcemanager.projects.setIamPolicy' in roles[name]:
                impact.append('project-policy')
            if roles[name] & s.USE:
                impact.append('service-account')
            labels=sorted({known.get(m,'other-'+m.split(':',1)[0]) for m in b['members']})
            print('REVIEW',category,','.join(impact))
            print('Members',len(b['members']),','.join(labels),
                  'conditional' if 'condition' in b else 'unconditional')
            continue
        check(kind in remaining and b.get('members')==[expected] and 'condition' not in b,
              'unexpected project authority '+kind)
        remaining.remove(kind)
        print('Matched project authority',kind)
    check(not remaining,'unresolved project authority')
    check(not unexpected,'additional project authority requires review')

def preflight(read):
    snapshots=[]
    perms={}
    def observe(*args):
        data=read(*args)
        if args[:2]==('projects','get-iam-policy'):
            snapshots.append(data)
        if args[:3]==('iam','roles','describe'):
            perms[data['name']]=set(data['includedPermissions'])
        return data
    s.inspect(observe)
    users=read('auth','list','--filter=status:ACTIVE')
    check(len(users)==1 and users[0]['status']=='ACTIVE','owner session')
    authorities(snapshots[0],perms,users[0]['account'])
    check(read('iam','service-accounts','keys','list','--iam-account='+ADMIN,'--managed-by=user')==[],
          'Firebase admin user keys')
    check(not read('iam','service-accounts','get-iam-policy',ADMIN).get('bindings'),
          'Firebase admin has direct caller grants')
    check(not any(p['name']==PLAN['pool'] for p in read(*P,'list',LOC,'--show-deleted')),
          'pool already exists, inspect before retry')
    return snapshots[0]['etag']

def verify_pool(read):
    pool=read(*P,'describe',POOL,LOC)
    check(pool['name']==PLAN['pool'] and pool['state']=='ACTIVE' and not pool.get('disabled'),
          'pool mismatch')
    providers=read(*PROVIDERS,'list',LOC,SCOPE,'--show-deleted')
    check(len(providers)==1 and providers[0]['name']==PLAN['pool']+'/providers/'+PROVIDER,
          'unexpected provider inventory')
    p=read(*PROVIDERS,'describe',PROVIDER,LOC,SCOPE)
    check(p['name']==providers[0]['name'] and p['state']=='ACTIVE' and not p.get('disabled')
          and p['oidc']['issuerUri']==PLAN['issuer'] and not p['oidc'].get('allowedAudiences')
          and not p['oidc'].get('jwksJson') and p['attributeMapping']==PLAN['attributeMapping']
          and p['attributeCondition']==PLAN['attributeCondition'],'trust mismatch')

def write(*args):
    subprocess.run(['gcloud',*args,'--project='+s.PROJECT,'--quiet'],check=True,
                   capture_output=True,timeout=120)

def connect(apply=False,read=s.read,change=write,guard=github):
    guard()
    etag=preflight(read)
    check(PLAN['serviceAccount']==s.EMAIL,'reader mismatch')
    if not apply:
        print('Preflight only. No changes.')
        return
    print('Creating isolated review pool')
    change(*P,'create',POOL,LOC,'--display-name=Boustio metadata reviews')
    print('Creating restricted GitHub provider')
    change(*PROVIDERS,'create-oidc',PROVIDER,LOC,SCOPE,'--issuer-uri='+PLAN['issuer'],
           '--attribute-mapping=google.subject='+PLAN['attributeMapping']['google.subject'],
           '--attribute-condition='+PLAN['attributeCondition'])
    verify_pool(read)
    guard()
    check(read('projects','get-iam-policy',s.PROJECT)['etag']==etag,'project bindings changed')
    account=('iam','service-accounts','get-iam-policy',s.EMAIL)
    check(not read(*account).get('bindings'),'unexpected existing caller')
    grant=PLAN['binding']
    print('Binding restricted subject to staging reader only')
    change('iam','service-accounts','add-iam-policy-binding',s.EMAIL,
           '--member='+grant['members'][0],'--role='+grant['role'],'--condition=None')
    check(read(*account)['bindings']==[grant],'binding mismatch')
    verify_pool(read)
    check(read('projects','get-iam-policy',s.PROJECT)['etag']==etag,'project bindings changed')
    print('VERIFIED separate provider and reader binding. Project bindings unchanged.')
    print('Protected workflow test pending. Independent review still required.')

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--apply',action='store_true')
    try:
        connect(parser.parse_args().apply)
    except subprocess.CalledProcessError as e:
        import re
        reason=re.search(rb'\b(PERMISSION_DENIED|INVALID_ARGUMENT|NOT_FOUND|ALREADY_EXISTS|FAILED_PRECONDITION|UNAVAILABLE)\b',e.stderr or b'')
        sys.exit('STOP '+ ' '.join(e.cmd[1:4])+' '+(reason.group().decode() if reason else 'exit '+str(e.returncode))+' inspect state before retrying')
    except (OSError,subprocess.SubprocessError,KeyError,TypeError,ValueError,AttributeError) as e:
        sys.exit('STOP '+type(e).__name__+' inspect state before retrying')
