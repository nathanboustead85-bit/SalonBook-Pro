"""Run outside the worker. Inject an authenticated operator transport and
trusted observer directory. No credential acquisition or deployment here."""
import json
import os
from pathlib import Path
import signal
import stat
from watchdog import Watch, require

def private_root(root):
    root=Path(root)
    st=root.lstat()
    require(stat.S_ISDIR(st.st_mode) and st.st_uid==os.geteuid() and not st.st_mode & 0o077)
    return root


def read_record(root,name):
    fd=os.open(root/name,os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK)
    with os.fdopen(fd,'rb') as stream:
        s=os.fstat(fd)
        require(stat.S_ISREG(s.st_mode) and s.st_uid==os.geteuid() and
                s.st_nlink==1 and not s.st_mode & 0o077 and 0<s.st_size<=16384)
        data=stream.read(16385)
        require(len(data)==s.st_size)
        return json.loads(data)


class Observer:
    """Inputs published by atomic rename. A separate authenticated owner
    event producer must never renew consent automatically."""
    def __init__(self,root,receipt):
        self.root=private_root(root)
        self.key=(receipt['session'],receipt['executionUid'])
        self.last=-1

    def __call__(self):
        require(not os.path.lexists(self.root/'STOP'))
        sample=read_record(self.root,'telemetry.json')
        owner=read_record(self.root,'presence.json')
        for item in (sample,owner):
            require((item['session'],item['executionUid'])==self.key)
        require(owner['continue'] is True and sample['continue'] is True)
        stamp=owner['ownerAtMs']
        require(type(stamp) is int and stamp>=self.last)
        self.last=stamp
        sample['ownerAtMs']=stamp
        require(not os.path.lexists(self.root/'STOP'))
        return sample


def operate(receipt,client,state_dir,feed_dir,*,observer=None,validate_sample=None):
    state=private_root(state_dir)
    watch=Watch(receipt,client,state)
    stopping=False

    def interrupt(*_):
        nonlocal stopping
        stopping=True

    def observe():
        require(not stopping)
        sample=feed()
        if validate_sample is not None:
            validate_sample(sample)
        require(not stopping)
        return sample

    previous={}
    for sig in (signal.SIGTERM,signal.SIGINT,signal.SIGHUP):
        previous[sig]=signal.signal(sig,interrupt)
    try:
        # Even an absent feed enters the watch's cancellation path.
        feed=observer
        def checked():
            nonlocal feed
            if feed is None:
                feed=Observer(feed_dir,receipt)
            return observe()
        return watch.supervise_and_retire(checked)
    finally:
        for sig,handler in previous.items():
            signal.signal(sig,handler)
