"""Redacted staging runtime metadata inventory. No workload calls or API activation."""
import datetime
import json
import subprocess
from collections import Counter

PROJECT = 'boustio-staging'
REGION = 'europe-west2'
KNOWN = {
    name + '@boustio-staging.iam.gserviceaccount.com': label
    for name, label in [('boustio-staging-calendar', 'calendar'),
                        ('boustio-staging-booking-writer', 'writer'),
                        ('boustio-review-reader', 'metadata-reader')]
}
KNOWN['boustio-staging@appspot.gserviceaccount.com'] = 'app-engine-default'
ERRORS = (OSError, subprocess.SubprocessError, ValueError, KeyError, TypeError, AttributeError)


def read(args, fields):
    result = subprocess.run(['gcloud', *args, '--project=' + PROJECT, '--quiet',
                             '--format=json(' + fields + ')'],
                            timeout=90, check=True, capture_output=True)
    return json.loads(result.stdout)


def inspect(call=read):
    project = call(['projects', 'describe', PROJECT], 'projectId,projectNumber,lifecycleState')
    if (project['projectId'] != PROJECT or str(project['projectNumber']) != '1035453677284'
            or project['lifecycleState'] != 'ACTIVE'):
        raise SystemExit('STOP · project mismatch')
    services = call(['services', 'list', '--enabled'], 'config.name')
    enabled = {row['config']['name'] for row in services}
    if not enabled:
        raise SystemExit('STOP · service visibility incomplete')
    print(PROJECT, REGION, datetime.datetime.now(datetime.timezone.utc).isoformat())
    for label, api, args, field in [
        ('Functions v2', 'cloudfunctions', ['functions', 'list', '--v2', '--regions=' + REGION],
         'serviceConfig.serviceAccountEmail'),
        ('Run services', 'run', ['run', 'services', 'list', '--region=' + REGION, '--platform=managed'],
         'spec.template.spec.serviceAccountName'),
        ('Run revisions', 'run', ['run', 'revisions', 'list', '--region=' + REGION, '--platform=managed'],
         'spec.serviceAccountName'),
    ]:
        if api + '.googleapis.com' not in enabled:
            print(label, 'SKIPPED · API absent from enabled list')
            continue
        try:
            rows = call(args, 'name,metadata.name,' + field)
            if not isinstance(rows, list):
                raise ValueError
            counts = Counter()
            for row in rows:
                value = row
                for part in field.split('.'):
                    value = (value or {}).get(part)
                counts[KNOWN.get(value, 'other') if value else 'unspecified'] += 1
            print(label, len(rows), *(f'{k}={v}' for k, v in sorted(counts.items())))
        except ERRORS:
            print(label, 'UNVERIFIED · inventory unavailable')
    print('G1 OPEN · regional metadata only. Traffic, verifier and effective access unverified.')


if __name__ == '__main__':
    try:
        inspect()
    except ERRORS:
        raise SystemExit('STOP · staging metadata unavailable')
