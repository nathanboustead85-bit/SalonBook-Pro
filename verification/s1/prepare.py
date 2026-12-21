"""Assemble an offline, disabled review archive. No deploy or network operations."""
import hashlib
import io
import re
import sys
import tarfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
BASE = '9b112a5ea68c6d8e4ca3bbfa3e0335ba52eddaf1e4ac510749c2b59410251f57'


def digest(data):
    return hashlib.sha256(data).hexdigest()


def assemble():
    manifest = (ROOT / 'docs/staging-review-source.sha256').read_bytes()
    if digest(manifest) != BASE:
        raise ValueError('Baseline changed, review required')
    files = {}
    for line in manifest.decode().splitlines():
        expected, name = line.split('  ')
        source = ROOT / 'staging-backend' / name
        if source.is_symlink() or digest(data := source.read_bytes()) != expected:
            raise ValueError('Source mismatch ' + name)
        if name not in ('index.cjs', 'identity-runtime.cjs'):
            files[name] = data
    for name in ('index.cjs', 'window.cjs'):
        source = HERE / name
        if source.is_symlink():
            raise ValueError('No symlinks')
        files[name] = source.read_bytes()
    if b'const permit = null;' not in files['index.cjs'].splitlines():
        raise ValueError('Only disabled packages can be assembled')
    for name, data in files.items():
        if name.endswith('.cjs'):
            for dep in re.findall(rb"""require\(['"]\./([^'"]+)['"]\)""", data):
                if dep.decode() not in files:
                    raise ValueError('Missing dependency in ' + name)
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode='w', format=tarfile.USTAR_FORMAT) as tar:
        for name, data in sorted(files.items()):
            entry = tarfile.TarInfo(name)
            entry.size = len(data)
            tar.addfile(entry, io.BytesIO(data))
    return buf.getvalue(), files


if __name__ == '__main__':
    archive, files = assemble()
    if len(sys.argv) == 2:
        with Path(sys.argv[1]).open('xb') as output:
            output.write(archive)
    print('DISABLED review archive', len(files), 'files', digest(archive))
