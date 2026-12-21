"""Offline S1-B1 source binding. No account, network, credential or permit operations."""
from io import BytesIO
from pathlib import Path
import re
from zipfile import ZipFile, ZipInfo

from source_zip import review_zip, digest


def one(data, pattern):
    matches = re.findall(pattern, data)
    if len(matches) != 1:
        raise ValueError('Unexpected identity pin layout')
    return matches[0]


def bind(session):
    if not isinstance(session, str) or not re.fullmatch('[0-9a-f]{12}', session) or session == '0'*12:
        raise ValueError('Invalid session')
    # Always start from the unchanged, manifest-verified disabled package.
    with ZipFile(BytesIO(review_zip())) as z:
        files = {name: z.read(name) for name in z.namelist()}
    planner = Path(__file__).with_name('fixture.cjs').read_bytes()
    calendar = files['runtime-calendar.cjs']
    old = one(calendar, rb"const OWNER='([A-Za-z0-9_-]+)';")
    address = one(calendar, rb"claims\.email!=='([^']+)'")
    uid = ('s1-'+session+'-owner').encode('ascii')
    email = uid+b'@example.invalid'
    if old == uid or address == email or planner.count(old) != 1:
        raise ValueError('Unexpected original identity')
    for name in ('booking-verifier-entry.cjs','synthetic-booking.cjs','runtime-calendar.cjs'):
        if files[name].count(old) != 1:
            raise ValueError('Inconsistent owner binding')
        files[name] = files[name].replace(old,uid)
    files['runtime-calendar.cjs'] = files['runtime-calendar.cjs'].replace(address,email)
    planner = planner.replace(old,uid)
    marker = b'function plan(session,date,write,baseline){'
    if planner.count(marker) != 1:
        raise ValueError('Missing fixture boundary')
    planner = planner.replace(marker,marker+b"\n check(session==='"+session.encode('ascii')+b"');")
    if any(old in data or address in data for data in [planner,*files.values()]):
        raise ValueError('Previous pin retained')
    stream = BytesIO()
    with ZipFile(stream, 'w') as z:
        for name, data in sorted(files.items()):
            info = ZipInfo(name)
            info.external_attr = 0o100644 << 16
            z.writestr(info,data)
    return stream.getvalue(), planner


if __name__ == '__main__':
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument('session')
    parser.add_argument('new_directory',type=Path)
    args = parser.parse_args()
    source, planner = bind(args.session)
    args.new_directory.mkdir(mode=0o700, exist_ok=False)
    for name, payload in [('functions-disabled.zip',source),('fixture.cjs',planner)]:
        with (args.new_directory/name).open('xb') as f:
            f.write(payload)
        print(digest(payload),name)
