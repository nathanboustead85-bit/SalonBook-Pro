"""Reproduce the Functions source ZIP with no local SDK or job files."""
from io import BytesIO
from zipfile import ZipFile, ZipInfo
from prepare import assemble, digest
from pathlib import Path
import sys


def review_zip():
    tar, files = assemble()
    if digest(tar) != 'a34acdb2dbef5220f8d2ad0c938358cfc61fccec2b7716c75db80eb55d4964fe':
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
