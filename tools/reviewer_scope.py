"""Read-only owner inspection. Never request credentials or print raw IAM data."""
import json
import subprocess
import sys

PROJECT = 'boustio-staging'
NUMBER = '1035453677284'
EMAIL = 'boustio-review-reader@boustio-staging.iam.gserviceaccount.com'
MEMBER = 'serviceAccount:' + EMAIL
ROLE_ID = 'BoustioReviewMetadata'
ROLE = 'projects/' + PROJECT + '/roles/' + ROLE_ID
EXPECTED = sorted(['cloudfunctions.functions.list','firebaseappcheck.services.get',
                   'firebaserules.releases.get','firebaserules.releases.list',
                   'firebaserules.rulesets.get','resourcemanager.projects.getIamPolicy'])
USE = {'iam.serviceAccounts.actAs','iam.serviceAccounts.getAccessToken',
       'iam.serviceAccounts.getOpenIdToken','iam.serviceAccounts.implicitDelegation',
       'iam.serviceAccounts.signBlob','iam.serviceAccounts.signJwt',
       'iam.serviceAccountKeys.create','iam.serviceAccounts.setIamPolicy'}


def read(*args):
    try:
        scope = [] if args[:3]==('iam','roles','describe') and args[3].startswith('roles/') else ['--project='+PROJECT]
        out = subprocess.run(['gcloud', *args, *scope, '--quiet', '--format=json'],
                             capture_output=True, check=True, timeout=90)
        return json.loads(out.stdout)
    except (OSError, ValueError, subprocess.SubprocessError):
        raise SystemExit('STOP unreadable ' + ' '.join(args[:2]))


def check(condition, message):
    if not condition:
        raise SystemExit('STOP ' + message)


def inspect(call=read):
    project = call('projects','describe',PROJECT)
    check(project['projectId']==PROJECT and str(project['projectNumber'])==NUMBER
          and project['lifecycleState']=='ACTIVE','project mismatch')
    # The project ID and number were independently checked above. Both
    # identify this one project. Never accept an unknown ancestor as absent.
    chain = call('projects','get-ancestors',PROJECT)
    if isinstance(chain,dict):
        chain = chain.get('ancestor')
    check(isinstance(chain,list) and chain, 'ancestry unavailable')
    nodes = []
    for item in chain:
        check(isinstance(item,dict), 'invalid ancestor record')
        node = item.get('resourceId',item)
        check(isinstance(node,dict) and (node is item or not ('type' in item or 'id' in item)),
              'ambiguous ancestor record')
        nodes.append(node)
    kinds = [n.get('type') if n.get('type') in ('project','folder','organization')
             else 'unknown' for n in nodes]
    print('Hierarchy types:', ', '.join(kinds))
    print('Parent field:', 'present' if project.get('parent') else 'absent')
    check(kinds.count('project')==1, 'missing or ambiguous project')
    identifier = str(nodes[kinds.index('project')].get('id'))
    check(identifier in (PROJECT,NUMBER),'unrecognised project identifier')
    print('Project matched by', 'ID' if identifier==PROJECT else 'number')
    check(kinds==['project'] and not project.get('parent'),
          'parent or unknown scope requires separate review')
    print('Hierarchy: standalone staging project')
    account = call('iam','service-accounts','describe',EMAIL)
    check(account['email']==EMAIL and account['projectId']==PROJECT and not account.get('disabled')
          and account.get('uniqueId'),'reader mismatch')
    check(call('iam','service-accounts','keys','list','--iam-account='+EMAIL,
               '--managed-by=user')==[], 'user keys found')
    check(not call('iam','service-accounts','get-iam-policy',EMAIL).get('bindings'),
          'direct caller bindings present')
    role = call('iam','roles','describe',ROLE_ID)
    check(role['name']==ROLE and role['stage']=='GA' and not role.get('deleted')
          and sorted(role['includedPermissions'])==EXPECTED,'role drift')
    policy = call('projects','get-iam-policy',PROJECT)
    check(policy.get('etag') and [b for b in policy['bindings']
          if MEMBER in b['members'] or b['role']==ROLE]==[dict(role=ROLE,members=[MEMBER])],
          'unexpected direct binding')
    print('Reader: six permissions, no direct caller bindings or user keys')
    cache = {}
    for b in policy['bindings']:
        role_name = b['role']
        if role_name==ROLE:
            continue
        if role_name not in cache:
            prefix='projects/'+PROJECT+'/roles/'
            check(role_name.startswith(('roles/',prefix)), 'unresolved role scope')
            arg=role_name.removeprefix(prefix)
            detail=call('iam','roles','describe',arg)
            check(detail['name']==role_name and not detail.get('deleted')
                  and detail.get('includedPermissions'),'incomplete role')
            cache[role_name]=set(detail['includedPermissions'])
        members=b['members']
        check(members and all(m.startswith(('user:','serviceAccount:','principal://'))
              for m in members),'group, public or unresolved membership')
        if cache[role_name] & USE:
            category = role_name if role_name.startswith('roles/') else 'custom'
            condition = 'conditional' if b.get('condition') else 'unconditional'
            print('Account authority:',category,condition,'members',len(members))
    check(call('projects','get-iam-policy',PROJECT)['etag']==policy['etag'],'policy drift')
    print('READ ONLY complete. Review reported project-level authority before connection.')
    print('No grants made. Resource-specific and external access are not certified.')


if __name__=='__main__':
    try:
        inspect()
    except (KeyError,TypeError,ValueError,AttributeError):
        sys.exit('STOP incomplete IAM data')
