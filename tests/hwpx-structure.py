"""Check original and saved HWPX package contents independently of rhwp."""
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
import re
from xml.etree import ElementTree as ET
from zipfile import ZipFile

def profile(path):
    objects, spans, cells = Counter(), [], []
    with ZipFile(path) as package:
        media = sorted(sha256(package.read(name)).hexdigest() for name in package.namelist()
                       if name.startswith('BinData/') and not name.endswith('/'))
        sections = sorted((int(m[1]), name) for name in package.namelist()
                           if (m := re.fullmatch(r'Contents/section(\d+)\.xml', name)))
        if not sections:
            raise ValueError('Missing HWPX sections')
        for _, name in sections:
            for node in ET.fromstring(package.read(name)).iter():
                tag = node.tag.split('}')[-1]
                if tag in ('tbl', 'tc', 'pic', 'img', 'equation', 'ole', 'rect', 'ellipse', 'line', 'polygon'):
                    objects[tag] += 1
                if tag in ('cellAddr', 'cellSpan'):
                    spans.append((tag, sorted(node.attrib.items())))
                if tag == 'tc':
                    text = ''.join(''.join(t.itertext()) for t in node.iter() if t.tag.endswith('}t'))
                    cells.append(sha256(text.encode()).hexdigest())
    return dict(sections=len(sections), objects=objects, cellSpans=spans, cellText=cells, media=media)

results = []
out = Path('output/compatibility')
for row in json.loads(Path('tests/corpus/sources.json').read_text()):
    if row['format'] != 'hwpx':
        continue
    original = profile(row['path'])
    for mode in ('edited', 'roundtrip'):
        saved = profile(out / row['id'] / (mode+'.hwpx'))
        changes = [key for key in original if original[key] != saved[key]]
        results.append(dict(id=row['id'], mode=mode, differences=changes))
        if changes:
            print(row['id'], mode, changes)
(out / 'hwpx-structure.json').write_text(json.dumps(results, indent=2))
print('HWPX package checks', len(results), 'differences', sum(bool(r['differences']) for r in results))
raise SystemExit(1 if not results or any(r['differences'] for r in results) else 0)
