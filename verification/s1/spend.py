"""Read a redacted cumulative snapshot in GBP pence. Never authorises a run."""
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

REVIEWS = (500, 1000, 1500)


def assess(s, now):
    def hold(reason):
        return {'decision': 'HOLD', 'reason': reason}

    if not isinstance(s, dict) or s.get('scope') != 'boustio-staging' or s.get('currency') != 'GBP':
        return hold('Wrong scope or currency')
    fields = ('postedPence', 'unpostedUpperPence', 'nextActionUpperPence',
              'cleanupUpperPence', 'reviewedThroughPence')
    if any(type(s.get(k)) is not int or s[k] < 0 for k in fields):
        return hold('Missing or invalid exposure estimate')
    posted, pending, action, cleanup, reviewed = (s[k] for k in fields)
    if s.get('telemetryVerified') is not True:
        return hold('Monitoring unverified')
    try:
        observed = datetime.strptime(s['billingAsOfUTC'], '%Y-%m-%dT%H:%M:%SZ').replace(tzinfo=timezone.utc)
    except (ValueError, TypeError, KeyError):
        return hold('Missing billing observation')
    if not 0 <= (now - observed).total_seconds() <= 900:
        return hold('Refresh observation and allowance for delayed charges')
    refs = s.get('reviewReferences')
    if (reviewed not in (0, *REVIEWS) or not isinstance(refs, list)
            or len(refs) != reviewed // 500
            or not all(isinstance(v, str) and v.strip() == v and v.isprintable() and v for v in refs)
            or len(set(refs)) != len(refs)):
        return hold('Check cumulative review references')
    used = posted + pending
    forecast = used + action
    protected = max(300, cleanup)
    ceiling = next((x for x in REVIEWS if x > reviewed), 1700)
    if forecast + protected > 2000 or used + protected >= 2000:
        status = 'STOP routine spend — preserve cleanup'
    elif reviewed == 0 and (forecast > 400 or forecast + cleanup > 500):
        status = 'HOLD for initial allocation and cleanup margin'
    elif used >= ceiling or forecast > ceiling:
        status = 'HOLD for expenditure review'
    elif forecast == ceiling:
        status = 'Checkpoint reached by proposal — review before dispatch'
    else:
        status = 'Within planning limits only'
    return dict(decision=status, exposurePence=used, projectedPence=forecast,
                protectedPence=protected, reviewOrStopPence=ceiling,
                remainingRoutinePence=max(0, 2000 - protected - forecast))


if __name__ == '__main__':
    path = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).with_name('spend.json')
    result = assess(json.loads(path.read_text()), datetime.now(timezone.utc))
    print(json.dumps(result, ensure_ascii=False))
    sys.exit(0 if result['decision'] == 'Within planning limits only' else 1)
