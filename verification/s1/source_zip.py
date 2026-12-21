"""Reproduce the Functions source ZIP with no local SDK or job files."""
from io import BytesIO
from zipfile import ZipFile, ZipInfo
from prepare import assemble, digest
from pathlib import Path
import sys


def review_zip():
    tar, files = assemble()
    if digest(tar) != '850fe21de1006d55acb22cfd05c8c62e83868818c3fa8271659ddfd8aaf1c8d2':
        raise ValueError('Review archive changed')
    stream = BytesIO()
    with ZipFile(stream, 'w') as archive:
        for name, data in sorted(files.items()):
            info = ZipInfo(name)
            info.external_attr = 0o100644 << 16
            archive.writestr(info,data)
    return stream.getvalue()


if __name__ == '__main__':
    raw = review_zip()
    with Path(sys.argv[1]).open('xb') as f:
        f.write(raw)
    print('Disabled review ZIP',digest(raw))
