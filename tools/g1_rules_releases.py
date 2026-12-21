"""Owner Cloud Shell. Read staging Firebase Rules releases and compare source in memory."""
import datetime
import hashlib
import re

PROJECT = 'projects/boustio-staging'
RELEASE = PROJECT + '/releases/cloud.firestore'
EXPECTED = {
    'default': '9b654e3e19a3e582b5157e7786ba9c2e9c321f5394f0883006c29f4a34e86cad',
    'boustio-synthetic': 'ecf30f940747dcc3c5ba4993093e9a11ac9fc5df7e14b2a1512d2446923d84eb',
}


def snapshot(get):
    response = get(PROJECT + '/releases')
    if response.get('nextPageToken'):
        raise ValueError
    result = {}
    for label in EXPECTED:
        name = RELEASE if label == 'default' else RELEASE + '/' + label
        row, = [r for r in response['releases'] if r['name'] == name]
        target, updated = row['rulesetName'], row['updateTime']
        if not re.fullmatch(PROJECT + '/rulesets/[A-Za-z0-9-]+', target):
            raise ValueError
        if not re.fullmatch(r'\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z', updated):
            raise ValueError
        result[label] = target, updated
    return result


def compare(get):
    before = snapshot(get)
    report = []
    for label, (target, updated) in before.items():
        ruleset = get(target)
        if ruleset['name'] != target:
            raise ValueError
        file, = ruleset['source']['files']
        digest = hashlib.sha256(file['content'].encode('utf-8')).hexdigest()
        if digest != EXPECTED[label]:
            raise SystemExit('REVIEW · ' + label + ' source differs · G1 and G3 OPEN')
        report.append(f"{label} MATCH {updated} {target.split('/')[-1]}")
    if snapshot(get) != before:
        raise SystemExit('REVIEW · release changed during comparison')
    return report


def main():
    import google.auth
    from google.auth.transport.requests import AuthorizedSession
    credentials, _ = google.auth.default(scopes=['https://www.googleapis.com/auth/cloud-platform.read-only'])
    with AuthorizedSession(credentials) as session:
        def get(path):
            response = session.get('https://firebaserules.googleapis.com/v1/' + path,
                                   timeout=30, allow_redirects=False)
            if response.status_code != 200:
                raise SystemExit(f'UNVERIFIED · Firebase Rules HTTP {response.status_code} · stop')
            return response.json()
        lines = compare(get)
    print('boustio-staging', datetime.datetime.now(datetime.timezone.utc).isoformat())
    print(*lines, sep='\n')
    print('G1 and G3 OPEN · published sources only, no client or runtime tests')


if __name__ == '__main__':
    try:
        main()
    except ImportError:
        raise SystemExit('UNVERIFIED · Cloud Shell Google library unavailable')
    except Exception:
        raise SystemExit('UNVERIFIED · incomplete owner read or ambiguous metadata')
