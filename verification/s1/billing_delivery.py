"""Validate a private Google Cloud Billing Pub/Sub pull response locally.
No cloud calls. Requires separate trusted topic/IAM and budget scope evidence.
A periodic update can demonstrate delivery but cannot prove a threshold email.
"""
from datetime import datetime, timezone, timedelta
from decimal import Decimal
import base64
import json
import re
from zoneinfo import ZoneInfo
from watchdog import P, require


def check(message,expected,now):
    require(expected['scope']==P and expected['onlyBillingPublisher'] is True and
            expected['budgetScopeVerified'] is True and expected['pullSourceVerified'] is True)
    # Topic bindings alone do not supersede inherited project permissions.
    # These are independently reviewed facts, never supplied by message data.
    require(all(expected.get(key) is True for key in (
        'effectiveAccessReviewed','billingAgentMatched','ownerOnlyConsumption',
        'subscriptionControlRestricted','policyStableThroughReceipt')))
    topic=f'projects/{P}/topics/boustio-s1-budget'
    subscription=f'projects/{P}/subscriptions/boustio-s1-budget-pull'
    require(expected.get('topic')==topic and expected.get('subscriptionTopic')==topic and
            expected.get('subscription')==subscription)
    attrs=message['attributes']
    for key in ('billingAccountId','budgetId'):
        require(isinstance(expected[key],str) and expected[key].strip() and attrs[key]==expected[key])
    require(attrs['schemaVersion']=='1.0' and re.fullmatch('[0-9]+', message['messageId']))
    when=datetime.fromisoformat(message['publishTime'].replace('Z','+00:00'))
    created=expected.get('firstResourceAt')
    require(isinstance(created,datetime) and created.tzinfo and when.tzinfo and
            created<=expected['linkedAt']<=when<=now and now-created<timedelta(hours=24))
    require(isinstance(message['data'],str) and len(message['data'])<16384)
    body=json.loads(base64.b64decode(message['data'],validate=True),parse_float=Decimal)
    require(body['currencyCode']=='GBP' and body['budgetAmountType']=='SPECIFIED_AMOUNT' and
            body['budgetAmount']==10 and type(body['costAmount']) in (int,Decimal))
    start=datetime.fromisoformat(body['costIntervalStart'].replace('Z','+00:00'))
    month=when.astimezone(ZoneInfo('America/Los_Angeles')).replace(day=1,hour=0,minute=0,second=0,microsecond=0)
    require(start==month and now.astimezone(month.tzinfo).date().replace(day=1)==month.date())
    events=[]
    for field,valid,kind in [('alertThresholdExceeded',(Decimal('.5'),Decimal('.9'),1),'actual'),
                             ('forecastThresholdExceeded',(Decimal('.8'),),'forecast')]:
        if field in body:
            value=body[field]
            require(type(value) in (int,Decimal) and value in valid)
            if kind=='actual':
                require(body['costAmount']>=value*10)
            events.append((kind,int(value*1000)))
    return dict(periodicDelivery=True,emailVerified=False,thresholds=events,
                publishedUTC=when.astimezone(timezone.utc).isoformat())
