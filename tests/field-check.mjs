import {compareCopy} from '../rhwp-studio/src/personal/save-compatibility.ts';
import init,{HwpDocument} from '../pkg/rhwp.js';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

await init({module_or_path:readFileSync('pkg/rhwp_bg.wasm')});
const root=resolve('output/phase9');
const out=process.env.MOAGEUL_TEST_OUTPUT ? fileURLToPath(new URL(process.env.MOAGEUL_TEST_OUTPUT,import.meta.url)) : root+'/fields/';
const report=[];
const changed=diff=>diff.changed.some(item=>item.includes('누름틀'));
for(const ext of ['hwp','hwpx']){
  const original=root+'/fixtures/form.'+ext;
  const doc=new HwpDocument(readFileSync(original));
  try {
    const fields=JSON.parse(doc.getFieldList());
    assert.equal(fields.length,3);
    // Faults limited to the field list leave the visible text and layout unchanged.
    function check(list){
      const copy=Object.create(doc);
      copy.getFieldList=()=>JSON.stringify(list);
      return changed(compareCopy(doc,copy,ext));
    }
    assert.equal(check(fields.map(f=>({...f,fieldId:0}))),false);
    assert.equal(check(fields.slice(1)),true);
    for(const k of ['value','name','guide']){
      const altered=structuredClone(fields);
      altered[1][k]+='변경';
      assert.equal(check(altered),true);
    }
    for(const [source,path] of [['원본',original],['모아글',out+'empty-form.'+ext],['다른 편집기',root+'/other-editor/form.'+ext]]){
      if(source==='다른 편집기'&&!existsSync(path))continue;
      const copy=new HwpDocument(readFileSync(path));
      try{
        const list=JSON.parse(copy.getFieldList()).filter(f=>f.fieldType==='clickhere'&&!f.cellField);
        const table=JSON.parse(copy.getPageControlLayout(0)).controls.find(c=>c.type==='table');
        const xmlFields=ext==='hwpx'? (execFileSync('unzip',['-p',path,'Contents/section0.xml'],{encoding:'utf8'}).match(/<\w+:fieldBegin\b[^>]*\btype=["']CLICK_HERE["']/g)||[]).length:undefined;
        const diff=compareCopy(doc,copy,ext);
        const row={source,ext,pages:copy.pageCount(),...JSON.parse(copy.getObjectCount()),colSpan:table?.cells[0].colSpan,
          ids:list.map(f=>f.fieldId),xmlFields,...diff};
        report.push(row);
        if(source!=='다른 편집기'){
          assert.deepEqual(diff.changed,[]);
          assert.equal(row.colSpan,3);
          assert.equal(row.pages,2);
          assert.equal(row.pictures,1);
        }
        if(ext==='hwpx')assert.equal(xmlFields,list.length);
        if(list.length!==fields.length)assert.ok(changed(diff));
      } finally {copy.free()}
    }
  }finally{doc.free()}
}
writeFileSync(out+'comparison.json',JSON.stringify(report,null,2));
console.table(report.map(({source,ext,pages,colSpan,pictures,ids,xmlFields,changed})=>({source,ext,pages,colSpan,pictures,ids:ids.join(','),xmlFields,changed:changed.join(' / ')})));
