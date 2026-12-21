"""Boustio S1 metadata only. No log entries, document or billing-account reads."""
from datetime import datetime, timezone
import json
import os
import subprocess
import sys

P='boustio-staging'
N='1035453677284'


def read(*args):
    result=subprocess.run(['gcloud',*args,'--project='+P,'--format=json'],
        env=dict(os.environ,CLOUDSDK_CORE_DISABLE_PROMPTS='1'),
        stdin=subprocess.DEVNULL,capture_output=True,timeout=45,check=True)
    return json.loads(result.stdout)


def inspect(call=read):
    project=call('projects','describe',P)
    if project['projectId']!=P or str(project['projectNumber'])!=N or project['lifecycleState']!='ACTIVE':
        raise ValueError()
    enabled={s['config']['name'] for s in call('services','list','--enabled')}
    if 'serviceusage.googleapis.com' not in enabled:
        raise ValueError()
    names=['pubsub','billingbudgets','logging','monitoring','cloudbuild','compute','run',
           'artifactregistry','secretmanager','containerscanning','containeranalysis','ondemandscanning']
    lines=['S1 cost scope '+datetime.now(timezone.utc).isoformat(timespec='seconds'),
           'Listed '+' '.join(k for k in names if k+'.googleapis.com' in enabled),
           'Unlisted '+' '.join(k for k in names if k+'.googleapis.com' not in enabled)]
    if 'logging.googleapis.com' in enabled:
        try:
            sinks=call('logging','sinks','list')
            if not isinstance(sinks,list) or not sinks:
                raise ValueError()
            active=[r for r in sinks if not r.get('disabled')]
            extra=[r for r in active if r['name'] not in ('_Default','_Required')]
            lines.append('Active project sinks '+str(len(active))+', additional '+str(len(extra)))
        except Exception:
            lines.append('Project sinks UNKNOWN')
        try:
            buckets=call('logging','buckets','list','--location=global')
            default,=[r for r in buckets if r['name'].endswith('/buckets/_Default')]
            lines.append('Global default retention days '+str(int(default['retentionDays'])))
        except Exception:
            lines.append('Global default retention UNKNOWN')
    if 'pubsub.googleapis.com' in enabled:
        try:
            topics=call('pubsub','topics','list','--filter=name:projects/boustio-staging/topics/boustio-s1-budget')
            subs=call('pubsub','subscriptions','list','--filter=name:projects/boustio-staging/subscriptions/boustio-s1-budget-pull')
            if not isinstance(topics,list) or not isinstance(subs,list):
                raise ValueError()
            lines.append('Proposed notification names '+('REVIEW' if topics or subs else 'unlisted'))
        except Exception:
            lines.append('Proposed notification names UNKNOWN')
    return lines+['No changes. Account-wide pricing and delivery remain unverified.']


if __name__=='__main__':
    try:
        print(*inspect(),sep='\n')
    except Exception:
        sys.exit('S1 scope incomplete. No changes. Do not enable services.')
