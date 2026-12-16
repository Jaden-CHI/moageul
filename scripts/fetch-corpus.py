"""Fetch pinned public fixtures; never silently replace a recorded checksum."""
from pathlib import Path
import json, hashlib, concurrent.futures, subprocess, tempfile

root = Path(__file__).resolve().parents[1]
manifest = root / 'tests/corpus/sources.json'
rows = json.loads(manifest.read_text())

def fetch(row):
    target = root / row['path']
    try:
        if target.exists():
            data = target.read_bytes()
        else:
            with tempfile.TemporaryDirectory() as tmp:
                cookie = str(Path(tmp) / 'cookies')
                subprocess.run(['curl', '-sSL', '--fail', '--max-time', '25', '-c', cookie,
                                '-A', 'Mozilla/5.0', row['page']],
                               stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
                res = subprocess.run(['curl', '-sSL', '--fail', '--max-time', '35', '-b', cookie,
                                      '-e', row['page'], '-A', 'Mozilla/5.0', row['url']],
                                     capture_output=True, check=True)
                data = res.stdout
        if not (data.startswith(b'PK\x03\x04') or data.startswith(bytes.fromhex('d0cf11e0a1b11ae1'))):
            raise ValueError('Response is not a HWP/HWPX file')
        if hashlib.sha256(data).hexdigest() != row['sha256']:
            raise ValueError('Checksum differs from pinned corpus; review provenance before updating manifest')
        if not target.exists():
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(data)
        print(row['id'], len(data), 'SHA256 verified', flush=True)
        return True
    except Exception as error:
        print(row['id'], 'FAILED', str(error)[:200], flush=True)
        return False

with concurrent.futures.ThreadPoolExecutor(max_workers=4) as executor:
    results = list(executor.map(fetch, rows))
raise SystemExit(0 if all(results) else 1)
