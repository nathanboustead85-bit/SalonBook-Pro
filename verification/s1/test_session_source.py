"""No Auth users, cloud settings, network access or real credentials."""
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from zipfile import ZipFile
import subprocess

from session_source import bind
from source_zip import review_zip


class SessionSource(TestCase):
    def test_selective_binding(self):
        first = bind('123abc123abc')
        self.assertEqual(first,bind('123abc123abc'))
        second = bind('123abc123abd')
        self.assertNotEqual(first[0],second[0])
        self.assertNotEqual(first[1],second[1])
        with ZipFile(BytesIO(review_zip())) as old, ZipFile(BytesIO(first[0])) as new:
            self.assertEqual(old.namelist(),new.namelist())
            self.assertEqual({f for f in new.namelist() if old.read(f)!=new.read(f)},
                             {'booking-verifier-entry.cjs','synthetic-booking.cjs','runtime-calendar.cjs'})
            self.assertIn(b'const permit = null;',new.read('index.cjs'))

    def test_no_external_identity_argument(self):
        for value in ('0'*12, 'user@example.invalid', '123abc123abc\n', None, '../other'):
            with self.assertRaises(ValueError):
                bind(value)

    def test_two_isolated_sessions(self):
        with TemporaryDirectory() as folder:
            for sid in ('123abc123abc','123abc123abd'):
                target=Path(folder)/sid
                target.mkdir()
                source,planner=bind(sid)
                with ZipFile(BytesIO(source)) as z:
                    z.extractall(target)
                (target/'fixture.cjs').write_bytes(planner)
            subprocess.run(['node',str(Path(__file__).with_name('check-session.cjs').resolve()),folder],
                           check=True,timeout=20)
