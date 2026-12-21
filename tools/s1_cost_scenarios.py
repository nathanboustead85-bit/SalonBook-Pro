"""Illustrations in USD, never an admission record. No API calls or credits."""
from decimal import Decimal as D, ROUND_CEILING

# Retain the existing session estimate (includes the 1200s stop controller).
# Replace its cloud build with a prebuilt, independently reviewed control image.
# Same image, different least-privilege jobs. One additional producer image-day
# and control operations are provisioned within the extra storage allowance.
def lines(scans):
    if type(scans) is not int or scans < 0:
        raise ValueError('nonnegative integer scan count required')
    second = D('0.0000216') + D('0.5') * D('0.0000024')
    return {
        'other existing session quantities': D('0.389') - 5*10*D('0.006'),
        'four serial builds, ten minutes each': 4*10*D('0.006'),
        'build margin': D('0.030'),
        'independent build observer, 3600 seconds': 3600*second,
        'usage producer, 4500 seconds': 4500*second,
        '10000 time series returned': 10000*D('0.50')/1000000,
        '0.25 GiB single-copy logs': D('0.25')*D('0.50'),
        '1 GiB transfer sensitivity': D('0.12'),
        'additional storage and object operations allowance': D('0.055'),
        'standard image scanning': scans*D('0.26')
    }


def pence(scans):
    # Illustrative GBP 1 per USD, 20 percent tax. Replace with actual GBP SKUs.
    return int((sum(lines(scans).values())*120).to_integral_value(rounding=ROUND_CEILING))


def workflow_steps(internal, external, *, internal_left=0, external_left=0):
    """Upper planning increment for one month, excluding API effects.
    Only use independently verified remaining account allowances. A missing
    allocation receives no credit. A price of zero is never an admission.
    """
    amounts = internal, external, internal_left, external_left
    if any(type(value) is not int or value < 0 for value in amounts):
        raise ValueError('whole nonnegative step counts required')
    if internal_left > 5000 or external_left > 2000:
        raise ValueError('monthly free usage exceeded')
    def blocks(steps, left):
        return (max(0, steps-left)+999)//1000
    usd = blocks(internal,internal_left)*D('0.01') + blocks(external,external_left)*D('0.025')
    gross = int((usd*120).to_integral_value(rounding=ROUND_CEILING))
    return dict(usd=usd, illustrativePence=gross)


if __name__ == '__main__':
    for k,v in lines(5).items():
        print(k, 'USD', v)
    for n in (0,5,9,10):
        print(n,'scans, routine pence',pence(n),'with initial margin',pence(n)+100)
    for internal, external in ((1000,0),(1000,1),(5000,2000)):
        print('Steps only, no allowance assumed',internal,external,workflow_steps(internal,external))
    print('HOLD. Scenario only. No verified upper bound or deployment authority.')
