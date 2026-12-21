"""Staging metadata only. No project switch, IAM writes or customer data."""
import datetime
import hashlib
import json
import os
import subprocess
import sys

PROJECT = 'boustio-staging'
NUMBER = '1035453677284'
SERVICES = ('compute run cloudfunctions cloudbuild artifactregistry secretmanager storage '
            'firestore identitytoolkit logging monitoring iam iamcredentials serviceusage '
            'cloudresourcemanager containerscanning containeranalysis firebaseappcheck firebaserules').split()
ACCOUNTS = 'calendar booking-writer auth-verifier s1-caller s1-builder'.split()


def read(*args):
    # Quiet gcloud can accept a default prompt. Explicitly disable prompting
    # and restrict calls to project metadata and APIs already listed as enabled.
    result = subprocess.run(['gcloud', *args, '--project='+PROJECT, '--format=json'],
                            env=dict(os.environ, CLOUDSDK_CORE_DISABLE_PROMPTS='1',
                                     CLOUDSDK_AUTO_ENABLE_APIS='false'),
                            stdin=subprocess.DEVNULL, capture_output=True, check=True, timeout=45)
    return json.loads(result.stdout)


def check(ok):
    if not ok:
        raise ValueError('incomplete evidence')


def digest(doc):
    return hashlib.sha256(json.dumps(doc, sort_keys=True, separators=(',', ':')).encode()).hexdigest()[:16]


def snapshot(call=read):
    project = call('projects','describe',PROJECT)
    check(project['projectId']==PROJECT and str(project['projectNumber'])==NUMBER and
          project['lifecycleState']=='ACTIVE')
    rows = call('services','list','--enabled')
    check(isinstance(rows,list) and rows)
    names = {r['config']['name'] for r in rows}
    check('serviceusage.googleapis.com' in names)
    enabled = {k for k in SERVICES if k+'.googleapis.com' in names}
    out = ['S1 '+datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds'),
           'Project matched, parent '+('present' if project.get('parent') else 'absent'),
           'Enabled '+' '.join(sorted(enabled)),
           'Absent from list '+' '.join(sorted(set(SERVICES)-enabled))]
    policy = ('projects','get-iam-policy',PROJECT)
    before=call(*policy)
    check(before.get('etag') and before.get('version')==3 and isinstance(before['bindings'],list)
          and before['bindings'])
    bindings=before['bindings']
    for row in bindings:
        check(row['role'] and isinstance(row['members'],list) and row['members'])
    out.append('Project policy '+digest(before)+' bindings '+str(len(bindings))+
               ' public '+str(sum(m in ('allUsers','allAuthenticatedUsers') for r in bindings for m in r['members']))+
               ' audit configs '+str(len(before.get('auditConfigs',[]))))
    if 'iam' in enabled:
        accounts=call('iam','service-accounts','list')
        check(isinstance(accounts,list) and accounts)
        for suffix in ACCOUNTS:
            email=PROJECT+'-'+suffix+'@'+PROJECT+'.iam.gserviceaccount.com'
            found=[a for a in accounts if a['email']==email]
            check(len(found)<=1)
            grants=[r for r in bindings if 'serviceAccount:'+email in r['members']]
            state='unlisted' if not found else ('disabled' if found[0].get('disabled') else 'enabled')
            out.append(f'{suffix} {state} direct {len(grants)} conditional {sum("condition" in g for g in grants)}')
    if 'firestore' in enabled:
        db=call('firestore','databases','describe','--database=boustio-synthetic')
        check(db['name']=='projects/'+PROJECT+'/databases/boustio-synthetic' and
              db['locationId']=='europe-west2' and db.get('freeTier') is False)
        out.append('Synthetic London paid database matched')
    if 'cloudfunctions' in enabled:
        try:
            functions=call('functions','list','--v2','--regions=europe-west2')
            check(isinstance(functions,list))
            targets={'stagingCalendar','stagingBookingWriter','stagingBookingVerifier'}
            hits=sum(f['name'].rsplit('/',1)[-1] in targets for f in functions)
            out.append('London v2 target collisions '+str(hits))
        except Exception:
            out.append('London v2 inventory UNKNOWN')
    check(before==call(*policy))
    out.append('Stable direct snapshot only. No effective access or deployment decision.')
    return out


if __name__=='__main__':
    try:
        print(*snapshot(),sep='\n')
    except Exception:
        sys.exit('S1 incomplete metadata. Stop. Do not enable APIs or send raw errors.')
