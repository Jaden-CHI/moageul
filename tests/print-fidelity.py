"""Measure PDF glyph origins using a unique five-character context per page."""
from pathlib import Path
from collections import defaultdict, Counter
import json,os,sys,statistics as st,math
import pymupdf as fitz

samples=Path(os.getenv("RHWP_SAMPLES","../rhwp/samples"))
cases=json.load(open("tests/corpus/print-references.json"))
out=Path(sys.argv[1])
def anchors(page):
    result=defaultdict(list)
    data=page.get_text("rawdict",flags=fitz.TEXTFLAGS_RAWDICT & ~fitz.TEXT_PRESERVE_IMAGES)
    for block in data["blocks"]:
        for line in block.get("lines",[]):
            if line["dir"]!=(1,0):continue
            chars=[(c["c"],*c["origin"],span["font"],span["size"]) for span in line["spans"] for c in span["chars"] if c["c"].isalnum()]
            for i in range(2,len(chars)-2):
                key=''.join(c[0] for c in chars[i-2:i+3])
                result[key].append(chars[i])
    return {k:v[0] for k,v in result.items() if len(v)==1}
def stats(rows):
    return {axis: dict(median=round(st.median(d),3),p90=round(sorted(d)[int(.9*len(d))],3),within1=sum(x<=1 for x in d)) for axis in ('x','y','advance') if (d:=[abs(r[axis]) for r in rows if r[axis]!=None])}
report={}
for id,name in cases.items():
    if not (out/(id+'.pdf')).is_file():continue
    a,b=fitz.open((samples/name).with_suffix('.pdf')),fitz.open(out/(id+'.pdf'))
    assert 'Hancom PDF' in a.metadata['producer']
    print(id,len(a),len(b))
    assert len(a)==len(b)
    matches={};total=0;fonts=Counter()
    for i in range(len(a)):
        pa,pb=a[i],b[i]
        assert max(abs(pa.rect.width-pb.rect.width),abs(pa.rect.height-pb.rect.height))<2,(id,i,pa.rect,pb.rect)
        x,y=anchors(pa),anchors(pb)
        total+=len(x)
        for k,c in x.items():
            if k not in y:continue
            v=y[k]
            fonts[v[3]]+=1
            matches[str(i+1)+'-'+k]=dict(page=i+1,x=v[1]-c[1],y=v[2]-c[2],font=v[3],advance=None,refx=c[1],refy=c[2])
    # Compare intervals only within a line, for consecutive unique anchors.
    last=None
    for m in matches.values():
        if last and last['page']==m['page'] and abs(last['refy']-m['refy'])<.2 and 0<m['refx']-last['refx']<20:
            m['advance']=m['x']-last['x']
        last=m
    print(len(matches),total,stats(matches.values()),fonts.most_common(3))
    report[id]=dict(pages=len(a),expected=total,found=len(matches),metrics=stats(matches.values()),fonts=fonts)
    (out/(id+'-points.json')).write_text(json.dumps(matches,ensure_ascii=False))
(out/'fidelity.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))
