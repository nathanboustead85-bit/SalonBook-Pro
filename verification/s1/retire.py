"""Final network retirement only. Requires exclusive operator change freeze.

Compute DELETE lacks an immutable-ID precondition. Never run without the
freeze, independently attested inventory and explicit cleanup approval.
"""
import re
import time

BASE = 'https://compute.googleapis.com/compute/v1/projects/boustio-staging/'
REGION = 'regions/europe-west2/'


def check(ok):
    if not ok:
        raise ValueError('Stop network retirement and reconcile inventory')


def paths(sid):
    check(re.fullmatch('[a-f0-9]{12}', sid) and sid != '0'*12)
    name = 's1-'+sid
    return [REGION+'subnetworks/'+name,
            *['global/firewalls/'+name+'-'+s for s in ('https','other','internal')],
            'global/networks/'+name]


def retire_network(receipt, request, independent_clear, sleep=time.sleep):
    """request(method,url) returns (status, dict), timeout bounded, no redirects.
    independent_clear rechecks freeze, no attachments, exclusive ownership and
    the exact remaining inventory on every step. Refuse partial auto-resume.
    """
    remaining = paths(receipt['session'])
    ids = dict(receipt['createdIds'])
    check(receipt['cleanupApproved'] is True and set(ids) == set(remaining))
    check(all(re.fullmatch('[1-9][0-9]{0,19}', v) for v in ids.values()))

    def same(path):
        status, doc = request('GET', BASE+path)
        check(status == 200 and doc['id'] == ids[path] and doc['name'] == path.split('/')[-1])

    for path in remaining:
        same(path)
    while remaining:
        path = remaining[0]
        check(independent_clear(tuple(remaining)) is True)
        same(path)
        status, op = request('DELETE', BASE+path)
        check(status in (200, 202))
        scope = REGION if path.startswith(REGION) else 'global/'
        name = op['name']
        check(re.fullmatch('[A-Za-z0-9_-]+', name))
        for _ in range(60):
            check(op['name'] == name and op['targetId'] == ids[path] and not op.get('error'))
            if op['status'] == 'DONE':
                break
            sleep(2)
            status, op = request('GET', BASE+scope+'operations/'+name)
            check(status == 200)
        else:
            raise TimeoutError('Reconcile pending Compute operation')
        check(request('GET', BASE+path)[0] == 404)
        remaining.pop(0)
    check(independent_clear(()) is True)
