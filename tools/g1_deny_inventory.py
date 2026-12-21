"""Owner Cloud Shell. Count only direct staging IAM v2 deny policies."""
import datetime
import re

PARENT = 'policies/cloudresourcemanager.googleapis.com%2Fprojects%2F1035453677284/denypolicies'
URL = 'https://iam.googleapis.com/v2/' + PARENT


def count(get):
    response = get(URL, allow_redirects=False, timeout=30)
    if response.status_code != 200:
        raise SystemExit(f'UNVERIFIED · IAM HTTP {response.status_code}')
    if response.headers.get('Content-Type', '').split(';')[0].strip() != 'application/json':
        raise SystemExit('UNVERIFIED · unexpected content type')
    data = response.json()
    if not isinstance(data, dict) or set(data) - {'policies', 'nextPageToken'}:
        raise SystemExit('UNVERIFIED · unexpected IAM response')
    if data.get('nextPageToken', '') != '':
        raise SystemExit('REVIEW · multiple pages or incomplete response')
    # The IAM v2 ListPoliciesResponse omits empty repeated fields in proto JSON.
    rows = data.get('policies', [])
    if not isinstance(rows, list):
        raise SystemExit('UNVERIFIED · malformed policy list')
    names = set()
    for row in rows:
        name = row.get('name') if isinstance(row, dict) else None
        if (not isinstance(name, str) or name in names or
                not re.fullmatch(re.escape(PARENT) + '/[a-zA-Z0-9_-]+', name)):
            raise SystemExit('UNVERIFIED · unexpected policy metadata')
        names.add(name)
    return len(names), 'explicit list' if 'policies' in data else 'empty IAM response object'


def main():
    import google.auth
    from google.auth.transport.requests import AuthorizedSession
    credentials, _ = google.auth.default(scopes=['https://www.googleapis.com/auth/cloud-platform'])
    with AuthorizedSession(credentials) as session:
        total, shape = count(session.get)
    print('boustio-staging', datetime.datetime.now(datetime.timezone.utc).isoformat())
    print('Project deny policies', total, '·', shape)
    print('G1 OPEN · direct attachment only' if not total else 'G1 OPEN · private policy review needed')


if __name__ == '__main__':
    try:
        main()
    except Exception:
        raise SystemExit('UNVERIFIED · owner read unavailable')
