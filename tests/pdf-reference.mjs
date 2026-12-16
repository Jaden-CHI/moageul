import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import init,{HwpDocument} from '../pkg/rhwp.js';
await init({module_or_path:readFileSync('pkg/rhwp_bg.wasm')});
const rows=JSON.parse(readFileSync('tests/corpus/sources.json'));
const dir=process.env.RHWP_SAMPLES || '../rhwp/samples';
const out='output/compatibility-focus';
mkdirSync(out,{recursive:true});
const report=[];
for(const [id,name] of [['archive-2022','2022년 국립국어원 업무계획'],['archive-21868765','21868765_별표2_보건소_분장사무']]){
  const pdf=join(dir,name+'.pdf');
  const doc=new HwpDocument(readFileSync(rows.find(r=>r.id===id).path));
  const reference=execFileSync('pdftotext',['-layout',pdf,'-'],{encoding:'utf8'}).split('\f');
  if(!reference.at(-1).trim())reference.pop();
  assert.equal(doc.pageCount(), reference.length, id+' PDF page count');
  execFileSync('pdftoppm',['-scale-to','700','-f','1','-l','1','-singlefile','-png',pdf,join(out,id+'-reference')]);
  const norm=s=>s.normalize('NFC').replace(/[^가-힣0-9A-Za-z]/g,'');
  const pages=reference.map((text,p)=>{
    let rendered='';
    function walk(n) {
      if(n.type==='TextRun' && n.text)rendered+=n.text;
      n.children?.forEach(walk);
    }
    walk(JSON.parse(doc.getPageRenderTree(p)));
    // Use line fragments so multi-column reading order need not be identical.
    const target=norm(rendered);
    const anchors=text.split('\n').map(norm).filter(x=>x.length>=6).map(s=>s.slice(0,10));
    return {page:p+1,anchors:anchors.length,matched:anchors.filter(s=>target.includes(s)).length};
  });
  doc.free();
  report.push({id,pages});
  console.log(id,pages.length,'pages',pages.reduce((s,p)=>s+p.matched,0),'of',pages.reduce((s,p)=>s+p.anchors,0),'anchors matched',pages.filter(p=>!p.matched).map(p=>p.page));
}
writeFileSync(join(out,'pdf-results.json'),JSON.stringify(report,null,2));
