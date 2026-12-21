"""Reproducible private S1 release tooling. No cloud calls or grants.

An approved decision must be pinned by a reviewed change before a permit can
be issued. The digest has no command-line or environment override.
"""
import argparse
from io import BytesIO
from pathlib import Path
import json
import re
import time
from zipfile import ZipFile, ZipInfo
from source_zip import review_zip, digest
from infra import render
from watchdog import require

APPROVED_RECORD_SHA256 = None
APPROVED_CONTROLS_SHA256 = None
HERE=Path(__file__).resolve().parent
FILES=('activation.py','control_drill.py','alarm.py','startup.py','session_source.py','expenditure.py','operations.py','billing_delivery.py','temporary_host.py','supervisor.py','operator-requirements.txt','policy_check.py','watchdog.py','controller.py','retire.py','spend.py','spend.json',
       'fixture.cjs','infra.py','owner_snapshot.py','job/caller.cjs','job/package.json',
       'job/package-lock.json','job/.dockerignore','job/Dockerfile')
REFS=('ownerDecision','governanceReference','stopReference','fixtureReference',
      'iamReference','rollbackReference','notificationReference','residualRiskReference',
      'githubEvidence','externalObligationsReference','costReference')


def code():
    return {name:(HERE/name).read_bytes() for name in FILES if name!='activation.py'}


def archive(files):
    buf=BytesIO()
    with ZipFile(buf,'w') as out:
        for name,data in sorted(files.items()):
            out.writestr(ZipInfo(name),data)
    return buf.getvalue()


def review():
    payload=code()
    payload['activation.py']=(HERE/'activation.py').read_bytes()
    payload['functions-disabled.zip']=review_zip()
    payload['HOLD.txt']=b'Review only. Run activation.py from the reviewed repository. No cloud action.\n'
    payload['SHA256SUMS']=''.join(digest(data)+'  '+key+'\n' for key,data in sorted(payload.items())).encode()
    return archive(payload)


def source_for(record):
    if record.get('billingSequence')=='S1-B1':
        from session_source import bind
        source, planner=bind(record['session'])
        require(record.get('fixturePlanSha256')==digest(planner))
        return source
    return review_zip()


def validate(record,now):
    # R1 is limited to internal decisions. A new or uncertain external
    # obligation stops this path for separate review.
    require(record.get('governance')=='R1' and record.get('externalReviewer')=='none-known'
            and record.get('independentApproval') is False and 'independentDecision' not in record
            and record.get('residualRiskAccepted') is True)
    require(record['project']=='boustio-staging' and record['region']=='europe-west2' and
            record['database']=='boustio-synthetic' and record['scope']=='S1-private')
    require(all(record[k] is True for k in ('deploymentApproved','stopVerified','billingVerified',
            'effectivePolicyReviewed','cleanupApproved','seedApproved','externalRequirementsMet')))
    require(type(record['syntheticWritesApproved']) is bool)
    require(all(type(record[k]) is int for k in ('startMs','endMs','totalUpperPence','routineUpperPence')))
    require(0 < record['routineUpperPence']<=400 and
            record['routineUpperPence']<=record['totalUpperPence']<=500)
    require(now<=record['startMs']<record['endMs']<=record['startMs']+900000)
    require(all(re.fullmatch('[A-Za-z0-9_-]{4,100}',record[k]) for k in REFS))
    require(len({record[k].lower() for k in REFS})==len(REFS))
    from supervisor import notification, controller_identity
    controller_identity(record['controllerEmail'])
    if 'controllerHost' in record:
        from temporary_host import IDENTITY
        require(record['controllerHost']=='temporary-job' and record['controllerEmail']==IDENTITY and
                record.get('temporaryHostApproved') is True)
        if record.get('billingSequence')=='S1-B1':
            from temporary_host import OBSERVER, METER
            require(record.get('observerEmail')==OBSERVER and record.get('meterEmail')==METER)
    # The same release decision pins the owner-approved sequencing amendment.
    # Do not silently fall back to an email if its usage evidence is missing.
    if 'operationalProof' in record or 'billingSequence' in record:
        require(record.get('billingSequence')=='S1-B1' and 'operationalProof' in record)
        from expenditure import validate as validate_usage
        validate_usage(record,now)
    else:
        notification(record['notificationProof'])
        require(record['notificationProof']['receiptRef']==record['notificationReference'])
    require(record['session']!='0'*12)
    require(record['sourceSha256']==digest(source_for(record)))
    require(record['toolingSha256']==digest(archive(code())))
    # Generation and OCI digest exist only after upload and build.
    plan=render(record['session'],record['cidr'],'0'*64,'1')
    return {k:v for k,v in plan.items() if k not in
            ('job','stagingCalendar','stagingBookingWriter','stagingBookingVerifier')}


def activate(raw,build=None):
    require(APPROVED_RECORD_SHA256 is not None and digest(raw)==APPROVED_RECORD_SHA256)
    record=json.loads(raw)
    resources=validate(record,time.time_ns()//1000000)
    disabled=source_for(record)
    require(digest(disabled)==record['sourceSha256'])
    with ZipFile(BytesIO(disabled)) as src:
        files={key:src.read(key) for key in src.namelist()}
    fields=('project','region','database','scope','startMs','endMs','deploymentApproved',
            'stopVerified','billingVerified','effectivePolicyReviewed','cleanupApproved',
            'syntheticWritesApproved','governance','externalReviewer','independentApproval',
            'residualRiskAccepted','externalRequirementsMet','seedApproved',*REFS)
    permit=json.dumps({k:record[k] for k in fields},sort_keys=True,separators=(',',':')).encode()
    marker=b'const permit = null;'
    require(files['index.cjs'].count(marker)==1)
    files['index.cjs']=files['index.cjs'].replace(marker,b'const permit = Object.freeze('+permit+b');')
    source=archive(files)
    phase='bootstrap'
    if build is not None:
        # Supplied by the trusted operator after independent registry and
        # storage readback. Never infer a version from latest.
        require(build['decisionSha256']==digest(raw) and build['sourceSha256']==digest(source))
        require(build['callerToolingSha256']==record['toolingSha256'] and
                build['imageDigest']!='0'*64 and build['session']==record['session'])
        resources=render(record['session'],record['cidr'],build['imageDigest'],build['generation'])
        if record.get('controllerHost')=='temporary-job':
            from temporary_host import job
            require(build['controllerToolingSha256']==record['toolingSha256'] and
                    build['controllerDigest']!=build['imageDigest'])
            resources['controllerJob']=job(record['session'],build['controllerDigest'])
        phase='bound'
    return archive({'source.zip':source,phase+'.json':json.dumps(resources,sort_keys=True).encode(),
                    'decision.sha256':digest(raw).encode()})


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('output',type=Path)
    parser.add_argument('--decision',type=Path)
    parser.add_argument('--build-receipt',type=Path)
    args=parser.parse_args()
    require(not args.build_receipt or args.decision)
    build=json.loads(args.build_receipt.read_text()) if args.build_receipt else None
    data=activate(args.decision.read_bytes(),build) if args.decision else review()
    with args.output.open('xb') as f:
        f.write(data)
    print('Local archive only',digest(data),'tooling',digest(archive(code())))
