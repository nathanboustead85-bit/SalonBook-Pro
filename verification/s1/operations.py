"""S1 links between authenticated producers and controller. No auto-start.
Only a trusted observer may originate telemetry. Never derive owner presence
from machine activity. All network operations require a pinned decision.
"""
from datetime import datetime, timezone
import re
import time

import activation
from spend import assess
from expenditure import Stream
from supervisor import build_state, cancel_build, notification, TERMINAL
from watchdog import P, ROOT, GCS, milliseconds, require


def approved(raw, decision):
    import json
    require(activation.APPROVED_RECORD_SHA256 is not None and
            activation.digest(raw)==activation.APPROVED_RECORD_SHA256 and
            json.loads(raw)==decision)
    activation.validate(decision,decision['startMs'])


def check_sample(sample,decision,uid,now,stream=None):
    require(sample['executionUid']==uid and sample['session']==decision['session'])
    require(sample['continue'] is True and sample['inventoryMatched'] is True and
            sample['alertDeliveryVerified'] is True)
    require(type(sample['observedMs']) is int and 0<=now-sample['observedMs']<10000)
    require(sample['notificationRef']==decision['notificationReference'])
    if 'operationalProof' in decision:
        require(isinstance(stream,Stream))
        stream.check(decision,sample,now)
        return
    notification(decision['notificationProof'])
    billing=sample['billing']
    require(billing['reviewedThroughPence']==0)
    report=assess(billing,datetime.fromtimestamp(now/1000,timezone.utc))
    require(report['decision']=='Within planning limits only')
    require(report['projectedPence']<=decision['routineUpperPence'] and
            report['projectedPence']+billing['cleanupUpperPence']<=decision['totalUpperPence'])


def build_window(receipt,decision,raw):
    require(receipt['decisionSha256']==activation.digest(raw) and
            receipt['session']==decision['session'] and receipt['cancelApproved'] is True)
    require(receipt['component'] in ('caller','controller','stagingCalendar','stagingBookingWriter','stagingBookingVerifier'))
    name=receipt['name']
    build_prefix(name)
    created=datetime.fromisoformat(receipt['created'].replace('Z','+00:00'))
    require(created.tzinfo is not None)
    start=int(created.timestamp()*1000)
    end=min(start+600000,decision['startMs'])
    return name,start,end


def build_prefix(name):
    require(re.fullmatch(ROOT+r'/builds/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}',name))
    return 'build-'+name.rsplit('/',1)[1]+'-'


class Publisher:
    """Use separate authenticated processes and separate object IAM bindings.
    Conditional creates prevent two publishers assuming ownership on restart."""
    def __init__(self,client,raw,decision,uid,channel,*,build_receipt=None):
        approved(raw,decision)
        require(channel in ('telemetry','presence','STOP'))
        require(isinstance(uid,str) and uid.strip())
        self.client,self.raw,self.decision,self.uid=client,raw,decision,uid
        self.start,self.end,self.prefix=decision['startMs'],decision['endMs'],''
        if build_receipt is not None:
            require(decision.get('billingSequence')=='S1-B1' and channel!='STOP')
            name,self.start,self.end=build_window(build_receipt,decision,raw)
            require(name==uid and decision['operationalProof']['armedMs']<=self.start<self.end)
            self.prefix=build_prefix(name)
        self.channel=channel
        self.bucket=P+'-s1-'+decision['session']
        self.generation='0'
        self.meter=Stream()
        self.last=-1

    def send(self,signal):
        d=self.decision
        approved(self.raw,d)
        now=milliseconds()
        body=dict(session=d['session'],executionUid=self.uid)
        if self.channel=='STOP':
            require(signal=='STOP' and self.generation=='0')
            name='STOP'
        else:
            require(self.start<=now<self.end-20000)
            name=self.prefix+self.channel+'.json'
            body['continue']=True
            if self.channel=='presence':
                # Pass only a new timestamp from an explicit owner event.
                require(type(signal) is int and self.start<=signal<=now and now-signal<10000)
                body['ownerAtMs']=stamp=signal
            else:
                if self.prefix:
                    require(signal['usage']['measuredMs']>=self.start)
                check_sample(signal,d,self.uid,now,self.meter)
                if 'operationalProof' in d:
                    body['usage']=signal['usage']
                stamp=signal['observedMs']
                body.update({k:signal[k] for k in ('observedMs','alertDeliveryVerified','inventoryMatched','billing','notificationRef')})
            require(stamp>self.last)
            self.last=stamp
        self._write(name,body)

    def _write(self,name,body):
        response=self.client.request('POST',GCS+'upload/storage/v1/b/'+self.bucket+'/o',
            params={'ifGenerationMatch':self.generation,'uploadType':'media','name':name},
            json=body,timeout=2,allow_redirects=False)
        require(response.status_code in (200,201))
        item=response.json()
        require(item['bucket']==self.bucket and item['name']==name and
                re.fullmatch('[1-9][0-9]*',item['generation']) and item['generation']!=self.generation)
        self.generation=item['generation']


def guard_build(client,receipt,read_pair,decision,raw,clock=time.monotonic,sleep=time.sleep):
    """Run independently of the submitting process for one registered build.
    No re-submission. A poll failure requests cancellation and propagates."""
    approved(raw,decision)
    name,start,end=build_window(receipt,decision,raw)
    meter=Stream()
    anchor=clock()
    now=milliseconds()
    deadline=anchor+(end-now)/1000
    trigger=min(deadline,anchor-max(0,now-start)/1000)
    try:
        if 'operationalProof' in decision:
            require(decision['operationalProof']['armedMs']<=start<=milliseconds())
        while True:
            tick=clock()
            require(trigger<=tick<deadline)
            state=build_state(client,name,receipt['created'])
            if state in TERMINAL and state!='SUCCESS':
                return state
            require(state in ('PENDING','QUEUED','WORKING','SUCCESS'))
            owner,sample=read_pair()
            now=milliseconds()
            if 'operationalProof' in decision:
                require(sample['usage']['measuredMs']>=start)
            check_sample(sample,decision,name,now,meter)
            require(owner['session']==decision['session'] and owner['executionUid']==name and
                    owner['continue'] is True and type(owner['ownerAtMs']) is int and
                    start<=owner['ownerAtMs']<=now<end and now-owner['ownerAtMs']<30000)
            elapsed=clock()-tick
            require(0<=elapsed<5 and clock()<deadline)
            if state=='SUCCESS':
                return state
            # The last independently clear poll bounds a subsequent stop.
            trigger=tick
            sleep(min(5-elapsed,max(0,deadline-clock())))
    except BaseException:
        cancel_build(client,receipt,clock,sleep,trigger=trigger)
        raise
