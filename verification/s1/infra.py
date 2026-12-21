"""Render Google REST request bodies for review only. No SDK, upload or apply."""
import ipaddress
import json
import re
from pathlib import Path

PROJECT = 'boustio-staging'
REGION = 'europe-west2'
RUNTIMES = {'stagingCalendar': 'calendar', 'stagingBookingWriter': 'booking-writer',
            'stagingBookingVerifier': 'auth-verifier'}


def account(suffix):
    return f'boustio-staging-{suffix}@{PROJECT}.iam.gserviceaccount.com'


def render(session, cidr, digest, generation):
    if not re.fullmatch('[a-f0-9]{12}', session) or not re.fullmatch('[a-f0-9]{64}', digest):
        raise ValueError('Invalid review identifiers')
    if not re.fullmatch('[1-9][0-9]{0,18}', generation):
        raise ValueError('Require versioned source')
    block = ipaddress.ip_network(cidr)
    if block.prefixlen != 26 or not block.subnet_of(ipaddress.ip_network('10.0.0.0/8')):
        raise ValueError('Require reviewed 10/8 subnet of size /26')
    name = 's1-' + session
    network = f'projects/{PROJECT}/global/networks/{name}'
    repo = f'projects/{PROJECT}/locations/{REGION}/repositories/{name}'
    labels = {'s1': session}
    result = {
        'network': dict(name=name, autoCreateSubnetworks=False, routingConfig={'routingMode':'REGIONAL'}),
        'subnet': dict(name=name, network=network, ipCidrRange=cidr, privateIpGoogleAccess=True),
        'repository': dict(format='DOCKER', labels=labels),
        'controlBucket': dict(name=f'{PROJECT}-{name}', location=REGION, labels=labels,
            storageClass='STANDARD', iamConfiguration={'uniformBucketLevelAccess':{'enabled':True},
            'publicAccessPrevention':'enforced'}),
        'fixtureSecret': dict(replication={'userManaged':{'replicas':[{'location':REGION}]}},labels=labels)
    }
    # No NAT, external address, peer, connector, ingress rule or VM. Default
    # Internet gateway is required for Private Google Access to Google APIs.
    for rule, priority, action, destinations, protocol in [
        ('internal', 800, 'denied', ['10.0.0.0/8','172.16.0.0/12','192.168.0.0/16'], {'IPProtocol':'all'}),
        ('https', 900, 'allowed', ['0.0.0.0/0'], {'IPProtocol':'tcp','ports':['443']}),
        ('other', 1000, 'denied', ['0.0.0.0/0'], {'IPProtocol':'all'})]:
        result['firewall-'+rule] = dict(name=name+'-'+rule, direction='EGRESS',network=network,
            priority=priority,destinationRanges=destinations, **{action:[protocol]})
    interface = {'network':name,'subnetwork':name}
    for entry, suffix in RUNTIMES.items():
        service = dict(serviceAccountEmail=account(suffix), ingressSettings='ALLOW_INTERNAL_ONLY',
                       availableCpu='1',availableMemory='256Mi',timeoutSeconds=15,
                       minInstanceCount=0,maxInstanceCount=1,maxInstanceRequestConcurrency=1)
        if entry == 'stagingBookingWriter':
            service.update(directVpcNetworkInterface=[interface],directVpcEgress='VPC_EGRESS_ALL_TRAFFIC')
        result[entry] = dict(environment='GEN_2',labels=labels,serviceConfig=service,
            buildConfig=dict(runtime='nodejs22',entryPoint=entry,dockerRepository=repo,
                serviceAccount=f'projects/{PROJECT}/serviceAccounts/{account("s1-builder")}',
                source={'storageSource':dict(bucket=f'{PROJECT}-{name}',object='source.zip',generation=generation)}))
    container = dict(image=f'{REGION}-docker.pkg.dev/{PROJECT}/{name}/caller@sha256:{digest}',
        resources={'limits':{'cpu':'1','memory':'512Mi'}},env=[dict(name='S1_SESSION',value=session)],
        volumeMounts=[dict(name='fixture',mountPath='/var/run/s1')])
    task = dict(serviceAccount=account('s1-caller'),timeout='900s',maxRetries=0,containers=[container],
        vpcAccess={'networkInterfaces':[interface],'egress':'ALL_TRAFFIC'},
        volumes=[dict(name='fixture',secret=dict(secret=name,items=[dict(version='1',path='fixture.json')]))])
    result['job'] = dict(labels=labels,template=dict(labels=labels,parallelism=1,taskCount=1,template=task))
    return result


def validate(schema_dir, plan):
    # Check request shapes against independently downloaded discovery documents.
    refs = {'job':('run','GoogleCloudRunV2Job'), 'network':('compute','Network'),
            'subnet':('compute','Subnetwork'),'repository':('artifactregistry','Repository'),
            'controlBucket':('storage','Bucket'),'fixtureSecret':('secretmanager','Secret')}
    def walk(data, desc, schemas):
        if '$ref' in desc:
            desc = schemas[desc['$ref']]
        if desc.get('readOnly'):
            raise ValueError('Output-only field')
        if 'enum' in desc and data not in desc['enum']:
            raise ValueError('Unknown enum '+str(data))
        kind = desc['type']
        if type(data) is not {'boolean':bool,'array':list,'object':dict,'integer':int,'string':str}[kind]:
            raise ValueError('Type mismatch '+str(data))
        if kind == 'object':
            for key, value in data.items():
                d = desc.get('properties',{}).get(key,desc.get('additionalProperties'))
                if not d:
                    raise ValueError('Unknown property '+key)
                walk(value,d,schemas)
        if kind == 'array':
            for item in data:
                walk(item,desc['items'],schemas)
    for key, data in plan.items():
        api, ref = refs.get(key, ('compute','Firewall') if key.startswith('firewall-') else ('cloudfunctions','Function'))
        schemas = json.loads((Path(schema_dir)/(api+'.json')).read_text())['schemas']
        walk(data,schemas[ref],schemas)


if __name__ == '__main__':
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument('--schemas')
    args = parser.parse_args()
    example = render('000000000000','10.240.0.0/26','0'*64,'1')
    if args.schemas:
        validate(args.schemas,example)
    print(json.dumps({'reviewOnly':True,'example':example},indent=2,sort_keys=True))
