"""Check direct project grants and deny baseline. Never creates or edits a policy."""
from datetime import datetime, timezone
import json
import os
import re
import subprocess
import sys

PROJECT = 'boustio-staging'
NUMBER = '1035453677284'
REQUIRED = {
    'deny policy': {'iam.denypolicies.'+v for v in ('list','get','create','delete')},
    'tag definitions': {'resourcemanager.'+k+'.'+v for k in ('tagKeys','tagValues')
                        for v in ('create','get','list','delete')} | {'resourcemanager.tagValues.use'},
    'Pub/Sub tags': {'pubsub.'+k+'.'+v for k in ('topics','subscriptions')
                     for v in ('createTagBinding','deleteTagBinding','listTagBindings','listEffectiveTags')}
}


def read(*args):
    proc = subprocess.run(['gcloud', *args, '--format=json'], capture_output=True,
                          env=dict(os.environ, CLOUDSDK_CORE_DISABLE_PROMPTS='1'),
                          check=True, timeout=45, stdin=subprocess.DEVNULL)
    return json.loads(proc.stdout)


def inspect(call=read):
    project = call('projects','describe',PROJECT)
    if (project['projectId'] != PROJECT or str(project['projectNumber']) != NUMBER
            or project['lifecycleState'] != 'ACTIVE' or project.get('parent')):
        raise ValueError()
    user, = call('auth','list','--filter=status:ACTIVE')
    if '@' not in user['account'] or user['account'].endswith('gserviceaccount.com'):
        raise ValueError()
    member = 'user:'+user['account'].lower()
    policy = call('projects','get-iam-policy',PROJECT)
    grants = set()
    for binding in policy['bindings']:
        if member not in binding['members'] or 'condition' in binding:
            continue
        name = binding['role']
        if re.fullmatch(r'roles/[A-Za-z0-9_.]+',name):
            args = [name]
        elif re.fullmatch('projects/'+PROJECT+r'/roles/[A-Za-z0-9_.]+',name):
            args = [name.split('/')[-1],'--project='+PROJECT]
        else:
            raise ValueError()
        role = call('iam','roles','describe',*args)
        if role['name'] != name or role.get('deleted') or role.get('stage') == 'DISABLED':
            raise ValueError()
        grants.update(role['includedPermissions'])
    if not grants or not policy.get('etag') or call('projects','get-iam-policy',PROJECT)['etag'] != policy['etag']:
        raise ValueError()
    lines = ['Staging direct grants '+datetime.now(timezone.utc).isoformat(timespec='seconds')]
    for group, expected in REQUIRED.items():
        lines.append(group+' missing '+(', '.join(sorted(expected-grants)) or 'none'))
    count = 'unknown'
    if 'iam.denypolicies.list' in grants:
        try:
            rows = call('iam','policies','list','--kind=denypolicies','--project='+PROJECT,
                        '--attachment-point=cloudresourcemanager.googleapis.com/projects/'+NUMBER)
            if isinstance(rows,list):
                count = str(len(rows))
        except Exception:
            pass
    return lines+['Attached deny policies '+count,'Direct grants only. No setup or policy changes.']


if __name__ == '__main__':
    try:
        print(*inspect(),sep='\n')
    except Exception:
        sys.exit('Incomplete read. Leave permissions and services unchanged.')
