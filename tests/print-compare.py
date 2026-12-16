"""Keep the comparison panel fixed across the two Chromium PDF captures."""
from pathlib import Path
import sys, json, math, statistics
read=lambda p:json.loads(p.read_text())
old,new=map(Path,sys.argv[1:3])
cases=read(Path("tests/corpus/print-references.json"))
out={}
def compare(names):
    results=[]
    for path in (old,new):
        docs=read(path/'fidelity.json')
        pairs=[]
        expected=0
        raw=ref=0
        for name in names:
            pts=read(path/(name+'-points.json'))
            common=set(pts)&set(read((new if path==old else old)/(name+'-points.json')))
            pairs.extend(pts[k] for k in common)
            expected+=docs[name]['expected']
            for page in read(path/'raster.json')[name]:
                raw+=page[0][0]
                ref+=page[0][1]
        errors=sorted(math.hypot(m['x'],m['y']) for m in pairs)
        results.append(dict(pages=sum(docs[n]['pages'] for n in names), anchors=expected,
         matched=len(errors),medianPt=round(statistics.median(errors),4),p90Pt=round(errors[int(.9*len(errors))],4),
         withinOnePt=sum(d<=1 for d in errors),inkError=round(raw/ref,5)))
    return dict(before=results[0],after=results[1])
for id in cases:out[id]=compare([id])
out['total']=compare(list(cases))
print(out['total'])
(new/'comparison.json').write_text(json.dumps(out,indent=2))
for name,pair in out.items():
    a,b=pair['before'],pair['after']
    assert b['matched']>=0.95*b['anchors'],name
    assert b['medianPt']<=a['medianPt'] and b['inkError']<=a['inkError'],name
