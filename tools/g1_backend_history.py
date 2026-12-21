"""Count staging backend lifecycle audit entries. No raw logs or resource names in output."""
import datetime
import json
import re
import subprocess
from collections import Counter

PROJECT = 'boustio-staging'
SERVICES = {'cloudfunctions.googleapis.com': 'Functions', 'run.googleapis.com': 'Run'}
METHOD = re.compile(r'(CreateFunction|UpdateFunction|DeleteFunction|CreateService|UpdateService|ReplaceService|DeleteService)$')
LIMIT = 1000


def read(*args):
    output = subprocess.run(['gcloud', *args, '--project=' + PROJECT, '--quiet'],
                            timeout=120, capture_output=True, check=True)
    return json.loads(output.stdout)


def inspect(call=read):
    project = call('projects', 'describe', PROJECT, '--format=json(projectId,projectNumber,lifecycleState)')
    if (project['projectId'] != PROJECT or str(project['projectNumber']) != '1035453677284'
            or project['lifecycleState'] != 'ACTIVE'):
        raise SystemExit('STOP · staging identity mismatch')
    end = datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0)
    start = end - datetime.timedelta(days=399)
    window = [value.strftime('%Y-%m-%dT%H:%M:%SZ') for value in (start, end)]
    query = (f'logName="projects/{PROJECT}/logs/cloudaudit.googleapis.com%2Factivity" '
             f'AND timestamp>="{window[0]}" AND timestamp<"{window[1]}" '
             'AND (protoPayload.serviceName="cloudfunctions.googleapis.com" '
             'OR protoPayload.serviceName="run.googleapis.com") '
             f'AND protoPayload.methodName=~"{METHOD.pattern}"')
    rows = call('logging', 'read', query, '--limit=' + str(LIMIT),
                '--format=json(protoPayload.serviceName,protoPayload.methodName,protoPayload.status.code,operation.first,operation.last)')
    if not isinstance(rows, list) or len(rows) >= LIMIT:
        raise SystemExit('UNVERIFIED · missing or capped history')
    counts = Counter()
    for row in rows:
        payload = row['protoPayload']
        service = SERVICES[payload['serviceName']]
        method = METHOD.search(payload['methodName'])
        if not method:
            raise SystemExit('UNVERIFIED · unexpected method')
        code = payload.get('status', {}).get('code')
        op = row.get('operation', {})
        if code is not None and type(code) is not int:
            raise SystemExit('UNVERIFIED · malformed status')
        if code:
            label = 'error'
        elif op.get('last') is True:
            label = 'final/no-error-reported'
        elif op.get('first') is True:
            label = 'start'
        else:
            label = 'other/unknown'
        counts[(service, method.group(), label)] += 1
    print(PROJECT, *window)
    print('Visible lifecycle entries', len(rows))
    for key, value in sorted(counts.items()):
        print(*key, value)
    print('G1 OPEN · counts are audit entries only. Coverage and runtime identity unverified.')


if __name__ == '__main__':
    try:
        inspect()
    except (OSError, subprocess.SubprocessError, ValueError, KeyError, TypeError, AttributeError):
        raise SystemExit('UNVERIFIED · incomplete staging history read')
