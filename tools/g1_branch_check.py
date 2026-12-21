"""Verify the owner's integration history ruleset with public GitHub GETs only."""
import datetime
import json
import sys
from urllib.request import urlopen
from pathlib import Path

ROOT = 'https://api.github.com/repos/nathanboustead85-bit/SalonBook-Pro'
BRANCH = 'boustio-release-integration'
TEMPLATE = Path(__file__).resolve().parents[1] / 'docs/github/boustio-release-integration.json'


def read(path):
    with urlopen(ROOT + path, timeout=20) as response:
        if response.geturl() != ROOT + path or response.headers.get('Link'):
            raise ValueError('Unexpected redirect or paginated response')
        return json.load(response)


def check(get=read):
    repo = get('')
    if repo['id'] != 1438383994 or repo['owner']['id'] != 346351662:
        return 'REVIEW · repository identity mismatch'
    branch = get('/branches/' + BRANCH)
    if branch['name'] != BRANCH:
        return 'REVIEW · unexpected branch'
    rules = get('/rules/branches/' + BRANCH)
    if not isinstance(rules, list):
        raise ValueError('Unknown rules')
    if not rules and branch['protected'] is False:
        return 'OPEN · unprotected, no active rules'
    template = json.loads(TEMPLATE.read_text())
    needed = {'deletion', 'non_fast_forward'}
    by_id = {}
    for row in rules:
        if row['type'] in needed and type(row.get('ruleset_id')) is int:
            by_id.setdefault(row['ruleset_id'], set()).add(row['type'])
    matches = [key for key, types in by_id.items() if types == needed]
    if branch['protected'] is not True or len(matches) != 1:
        return 'REVIEW · expected active history rules not uniquely confirmed'
    rule = get('/rulesets/' + str(matches[0]))
    if rule['id'] != matches[0] or any(rule.get(k) != template[k] for k in (
            'target', 'enforcement', 'conditions', 'bypass_actors')):
        return 'REVIEW · check active status, exact target and visibility of bypass actors'
    if len(rule['rules']) != 2 or {r['type'] for r in rule['rules']} != needed or len(rules) != 2:
        return 'REVIEW · additional or unexpected protections, preserve them'
    return 'MATCH · deletion and force pushes blocked, no listed bypass actors. G1 remains open.'


if __name__ == '__main__':
    print(datetime.datetime.now(datetime.timezone.utc).isoformat())
    try:
        result = check()
    except (OSError, ValueError, KeyError, TypeError, AttributeError):
        sys.exit('UNVERIFIED · incomplete GitHub response or local template')
    print(result)
    sys.exit(0 if result.startswith('MATCH') else 1)
