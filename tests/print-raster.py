"""Full page Hancom comparison on a fixed 105 dpi grid, including tables and graphics."""
from pathlib import Path
from PIL import Image,ImageFilter
import subprocess,io,sys,json,os
import numpy as np
samples=Path(os.getenv('RHWP_SAMPLES','../rhwp/samples'))
cases=json.load(open("tests/corpus/print-references.json"))
out=Path(sys.argv[1])
report={}
def render(file,idx):
    data=subprocess.run(['pdftoppm','-gray','-r','105','-singlefile','-f',str(idx),'-l',str(idx),str(file)],capture_output=True,check=True)
    return Image.open(io.BytesIO(data.stdout)).convert('L')
def planes(im):
    return [255-np.asarray(i,dtype=np.float32) for i in (im,im.filter(ImageFilter.GaussianBlur(1.5)))]
for id,name in cases.items():
    file=out/(id+'.pdf')
    if not file.exists(): continue
    ref=(samples/name).with_suffix('.pdf')
    count=int(next(l.split(':')[1] for l in subprocess.check_output(['pdfinfo',ref],text=True).splitlines() if l.startswith('Pages:')))
    rows=[]
    for page in range(1,count+1):
        a=render(ref,page)
        b=render(file,page)
        assert abs(a.width-b.width)<4 and abs(a.height-b.height)<4
        # Keep absolute physical positions from the top left, no page alignment or rescaling.
        w,h=min(a.width,b.width),min(a.height,b.height)
        values=[]
        for x,y in zip(planes(a.crop((0,0,w,h))),planes(b.crop((0,0,w,h)))):
            values.append([int(np.abs(x-y).sum()),int(x.sum()),int(y.sum())])
        rows.append(values)
    report[id]=rows
    print(id,len(rows),[round(sum(r[i][0] for r in rows)/sum(r[i][1] for r in rows),4) for i in (0,1)],flush=True)
(out/'raster.json').write_text(json.dumps(report,indent=1))
