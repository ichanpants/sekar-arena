"""Memasang nomor versi (?v=...) pada semua rujukan ke assets/js dan assets/css.

GitHub Pages menyuruh browser menyimpan berkas 10 menit. Tanpa nomor versi, halaman baru
bisa bertemu skrip lama dan tampil kosong. Satu nomor dipakai untuk semua berkas supaya
tiap modul hanya dimuat sekali.

  python tools/versi.py          pasang nomor versi, jalankan sebelum commit
  python tools/versi.py --cek    hanya memeriksa, gagal bila nomornya tertinggal
"""
import hashlib
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
HTML = sorted(ROOT.glob('*.html'))
ASSETS = sorted([*ROOT.glob('assets/js/*.js'), *ROOT.glob('assets/css/*.css')])
REF = re.compile(r'''(["'])((?:\./)?assets/(?:js|css)/[\w-]+\.(?:js|css)|\./[\w-]+\.js)(?:\?v=\w+)?\1''')


def read(path):
    return path.read_bytes().decode('utf-8').replace('\r\n', '\n')


def stamp(text, query):
    return REF.sub(lambda m: f'{m[1]}{m[2]}{query}{m[1]}', text)


digest = hashlib.sha256()
for path in ASSETS:
    digest.update(path.name.encode() + stamp(read(path), '').encode())
version = digest.hexdigest()[:8]

stale = []
for path in [*HTML, *ASSETS]:
    old = read(path)
    new = stamp(old, f'?v={version}')
    if new != old:
        stale.append(path.name)
        if '--cek' not in sys.argv:
            path.write_bytes(new.encode('utf-8'))

if '--cek' in sys.argv:
    print('Nomor versi tertinggal: ' + ', '.join(stale) if stale else f'Nomor versi cocok ({version})')
    sys.exit(bool(stale))
print(f'Versi {version}, {len(stale)} berkas diperbarui')
