"""One redacted staging metadata check. No secret, metric, log or customer reads."""
from datetime import datetime, timezone
import json
import os
import subprocess
import sys

P = 'boustio-staging'
NUMBER = '1035453677284'
SERVICES = ('run cloudbuild artifactregistry secretmanager monitoring logging storage '
            'policytroubleshooter iam containerscanning containeranalysis ondemandscanning').split()
ROLES = ('meter', 'observer', 'controller')


def read(*args):
    result = subprocess.run(['gcloud', *args, '--project='+P, '--format=json'],
        stdin=subprocess.DEVNULL, capture_output=True, timeout=40, check=True,
        env=dict(os.environ, CLOUDSDK_CORE_DISABLE_PROMPTS='1', CLOUDSDK_AUTO_ENABLE_APIS='false',
                 CLOUDSDK_CORE_DISABLE_USAGE_REPORTING='true'))
    return json.loads(result.stdout)


def identity(role):
    return P+'-s1-'+role+'@'+P+'.iam.gserviceaccount.com'


def build_access(call, permission):
    # Project scope is relevant to Cloud Build. Never substitute for Run job evidence.
    principal = identity('observer')
    target = '//cloudresourcemanager.googleapis.com/projects/'+P
    try:
        r = call('policy-intelligence','troubleshoot-policy','iam',target,
                 '--principal-email='+principal,'--permission='+permission)
        t = r['accessTuple']
        if (t['principal'], t['permission'], t['fullResourceName']) != (principal,permission,target):
            return 'unknown'
        a = r['allowPolicyExplanation']['allowAccessState']
        d = r['denyPolicyExplanation']['denyAccessState']
        if a not in ('ALLOW_ACCESS_STATE_GRANTED','ALLOW_ACCESS_STATE_NOT_GRANTED') or d not in (
                'DENY_ACCESS_STATE_DENIED','DENY_ACCESS_STATE_NOT_DENIED'):
            return 'unknown'
        granted = a == 'ALLOW_ACCESS_STATE_GRANTED' and d == 'DENY_ACCESS_STATE_NOT_DENIED'
        if r['overallAccessState'] == ('CAN_ACCESS' if granted else 'CANNOT_ACCESS'):
            return 'allowed' if granted else 'denied'
    except Exception:
        pass
    return 'unknown'


def inspect(call=read):
    project = call('projects','describe',P)
    if (project['projectId'],str(project['projectNumber']),project['lifecycleState']) != (P,NUMBER,'ACTIVE'):
        raise ValueError()
    services = {s['config']['name'].split('.')[0] for s in call('services','list','--enabled')
                if s['config']['name'].endswith('.googleapis.com') and s['config']['name'].count('.')==2}
    if not {'iam','cloudresourcemanager','serviceusage'} <= services:
        raise ValueError()
    policy = ('projects','get-iam-policy',P)
    before = call(*policy)
    if not before.get('etag') or not before.get('bindings'):
        raise ValueError()
    lines = ['S1 controls '+datetime.now(timezone.utc).isoformat(timespec='seconds'),
             'Listed '+' '.join(k for k in SERVICES if k in services),
             'Unlisted '+' '.join(k for k in SERVICES if k not in services)]
    # Avoid optional reads when audit routing or inherited context needs a separate cost review.
    if project.get('parent') or before.get('auditConfigs'):
        return lines+['HOLD: parent or audit configuration requires cost review.']
    rows = call('iam','service-accounts','list')
    if not isinstance(rows,list):
        raise ValueError()
    active = set()
    for role in ROLES:
        email = identity(role)
        match = [a for a in rows if a['email']==email]
        if len(match)>1 or (match and match[0]['projectId'] != P):
            raise ValueError()
        state = 'unlisted' if not match else 'disabled' if match[0].get('disabled') else 'enabled'
        if state=='enabled':
            active.add(role)
        bindings = [b for b in before['bindings'] if 'serviceAccount:'+email in b['members']]
        lines.append(f'{role} {state}, direct {len(bindings)}, conditional {sum("condition" in b for b in bindings)}')
    if 'observer' in active and {'cloudbuild','policytroubleshooter'} <= services:
        for action in ('get','update','create'):
            permission = 'cloudbuild.builds.'+action
            lines.append('Observer '+permission+' '+build_access(call,permission))
    else:
        lines.append('Build evaluation unavailable')
    if call(*policy)!=before:
        raise ValueError()
    return lines+['HOLD: no target-level Run, STOP, billing or runtime proof.']


if __name__=='__main__':
    try:
        print(*inspect(),sep='\n')
    except Exception:
        sys.exit('HOLD: incomplete staging metadata. No changes. Do not enable services.')
