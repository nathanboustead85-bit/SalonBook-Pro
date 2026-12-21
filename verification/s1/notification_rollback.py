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
                        for v in ('create','get','list','delete')},
    'tag bindings': {'resourcemanager.tagValueBindings.'+v for v in ('create','delete')},
    'Pub/Sub tags': {'pubsub.'+k+'.'+v for k in ('topics','subscriptions')
                     for v in ('createTagBinding','deleteTagBinding','listTagBindings','listEffectiveTags')}
}


def read(*args):
    proc = subprocess.run(['gcloud', *args, '--format=json'], capture_output=True,
                          env=dict(os.environ, CLOUDSDK_CORE_DISABLE_PROMPTS='1'),
                          check=True, timeout=45, stdin=subprocess.DEVNULL)
    return json.loads(proc.stdout)


PARENT = 'policies/cloudresourcemanager.googleapis.com%2Fprojects%2F'+NUMBER+'/denypolicies'
CHECK = {'iam.denypolicies.create','iam.denypolicies.delete'}


def body(response):
    if response.status_code != 200:
        raise ValueError('HTTP '+str(response.status_code))
    if response.headers.get('Content-Type','').split(';')[0].strip() != 'application/json':
        raise ValueError()
    data = response.json()
    if not isinstance(data,dict):
        raise ValueError()
    return data


def remaining(session):
    # Cloud Shell ADC can differ from gcloud. Do not merge identities or infer
    # permissions on a future policy from a project-level response.
    lines = []
    try:
        data = body(session.get('https://iam.googleapis.com/v2/'+PARENT,
                                timeout=30,allow_redirects=False))
        rows = data.get('policies',[])
        if (set(data)-{'policies','nextPageToken'} or data.get('nextPageToken','') != ''
                or not isinstance(rows,list)):
            raise ValueError()
        names = [r['name'] for r in rows]
        if len(set(names)) != len(rows) or any(not re.fullmatch(
                re.escape(PARENT)+'/[a-zA-Z0-9_-]+',name) for name in names):
            raise ValueError()
        lines.append('IAM v2 attached policies '+str(len(names)))
    except Exception as exc:
        lines.append('IAM v2 unknown '+safe_error(exc))
    try:
        data = body(session.post('https://cloudresourcemanager.googleapis.com/v1/projects/'
                                 +PROJECT+':testIamPermissions',json={'permissions':sorted(CHECK)},
                                 timeout=30,allow_redirects=False))
        returned = data.get('permissions',[])
        if set(data)-{'permissions'} or not isinstance(returned,list) or set(returned)-CHECK:
            raise ValueError()
        lines.append('ADC project context only '+', '.join(
            k.split('.')[-1]+' '+str(k in returned) for k in sorted(CHECK)))
    except Exception as exc:
        lines.append('Project permission test unknown '+safe_error(exc))
    return lines


def safe_error(exc):
    return str(exc) if re.fullmatch('HTTP [0-9]{3}',str(exc)) else 'incomplete'


def inspect(call=read, gaps=False):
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
        if not gaps or group == 'tag bindings':
            lines.append(group+' missing '+(', '.join(sorted(expected-grants)) or 'none'))
    return lines


def main():
    if sys.argv[1:] not in ([], ['--remaining']):
        raise ValueError()
    print(*inspect(gaps=bool(sys.argv[1:])),sep='\n')
    from google.auth import default
    from google.auth.transport.requests import AuthorizedSession
    credentials, _ = default(scopes=['https://www.googleapis.com/auth/cloud-platform'])
    with AuthorizedSession(credentials) as session:
        print(*remaining(session),sep='\n')
    print('HOLD. No policy change or rollback proof.')


if __name__ == '__main__':
    try:
        main()
    except Exception:
        sys.exit('Incomplete read. Leave permissions and services unchanged.')
