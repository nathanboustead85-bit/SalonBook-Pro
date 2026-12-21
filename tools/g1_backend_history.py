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


ACTIVITY = f'logName="projects/{PROJECT}/logs/cloudaudit.googleapis.com%2Factivity"'
CONTROL = '2026-12-20T15:52:00.813288Z'


def read(*args):
    stage = 'project' if args[0] == 'projects' else ('control' if '--limit=1' in args else 'history')
    try:
        result = subprocess.run(['gcloud', *args, '--project=' + PROJECT, '--quiet'],
                                timeout=120, capture_output=True, check=True)
        return json.loads(result.stdout)
    except subprocess.CalledProcessError as err:
        message = (err.stderr or b'').upper()
        reason = next((key for key in ('SERVICE_DISABLED', 'PERMISSION_DENIED', 'INVALID_ARGUMENT',
                                       'RESOURCE_EXHAUSTED', 'UNAUTHENTICATED', 'DEADLINE_EXCEEDED',
                                       'UNRECOGNIZED ARGUMENTS') if key.encode() in message),
                      f'gcloud exit {err.returncode}')
    except subprocess.TimeoutExpired:
        reason = 'timeout'
    except OSError:
        reason = 'gcloud unavailable'
    except ValueError:
        reason = 'invalid JSON'
    raise SystemExit(f'UNVERIFIED · {stage} · {reason}')


def inspect(call=read):
    project = call('projects', 'describe', PROJECT, '--format=json')
    if (not isinstance(project, dict) or project.get('projectId') != PROJECT
            or str(project.get('projectNumber')) != '1035453677284'
            or project.get('lifecycleState') != 'ACTIVE'):
        raise SystemExit('STOP · staging identity mismatch')
    print('Staging project matched', flush=True)
    control = call('logging', 'read', f'{ACTIVITY} AND timestamp>="{CONTROL}" AND timestamp="{CONTROL}" '
                   'AND protoPayload.methodName="SetIamPolicy"', '--limit=1', '--format=json(timestamp)')
    if (not isinstance(control, list) or len(control) != 1 or not isinstance(control[0], dict)
            or control[0].get('timestamp') not in (CONTROL, CONTROL[:-1] + '000Z')):
        raise SystemExit('UNVERIFIED · control · known IAM event unavailable')
    print('Known staging audit event visible', flush=True)
    end = datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0)
    start = end - datetime.timedelta(days=399)
    if project.get('createTime'):
        try:
            created = datetime.datetime.fromisoformat(project['createTime'].replace('Z', '+00:00'))
            start = max(start, created.astimezone(datetime.timezone.utc).replace(microsecond=0))
        except (ValueError, AttributeError):
            raise SystemExit('UNVERIFIED · project creation date')
    if start >= end:
        raise SystemExit('UNVERIFIED · invalid date window')
    window = [value.strftime('%Y-%m-%dT%H:%M:%SZ') for value in (start, end)]
    query = (f'{ACTIVITY} AND timestamp>="{window[0]}" AND timestamp<"{window[1]}" '
             'AND (protoPayload.serviceName="cloudfunctions.googleapis.com" '
             'OR protoPayload.serviceName="run.googleapis.com")')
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
            counts[(service, 'other admin method', 'unclassified')] += 1
            continue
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
    print('Visible admin entries', len(rows))
    print('Visible lifecycle entries', sum(n for (_, _, kind), n in counts.items() if kind != 'unclassified'))
    for key, value in sorted(counts.items()):
        print(*key, value)
    print('G1 OPEN · counts are audit entries only. Coverage and runtime identity unverified.')


if __name__ == '__main__':
    try:
        inspect()
    except (OSError, subprocess.SubprocessError, ValueError, KeyError, TypeError, AttributeError):
        raise SystemExit('UNVERIFIED · history · unexpected record format')
