import fs from 'node:fs';
import assert from 'node:assert/strict';
import init,{HwpDocument} from '../pkg/rhwp.js';
await init({module_or_path:fs.readFileSync('pkg/rhwp_bg.wasm')});
const rows=JSON.parse(fs.readFileSync('tests/corpus/sources.json'));
const checks=[];
function tables(d,p) {
  return JSON.parse(d.getPageControlLayout(p)).controls.filter(t=>t.type==='table');
}
function tail(d){
  return [d.pageCount()-2,d.pageCount()-1].map(p=>tables(d,p).map(t=>t.cells.length));
}
for (const [id,cell,expected] of [
  ['seongnam-report',[0,6,0,0,0,0],[12,11,11,10,10]],
  ['seoul-36388711',[0,2,0,28,0,0],[11,9,9,9,9]],
]) {
  const input=fs.readFileSync(rows.find(r=>r.id===id).path);
  for (const [index,kind] of ['body','cell','bodyThenCell','deleteCellText','keystrokes'].entries()){
    const d=new HwpDocument(input);
    try {
      d.convertToEditable();
      const marker='문서 내용이 아래쪽으로 이어지는지 확인합니다. '.repeat(kind==='body'?150:30);
      if(index>=2)for (const ch of '모아글 편집')d.insertText(0,0,0,ch);
      if(kind==='body')d.insertText(0,0,0,marker);
      else if(kind!=='keystrokes')d.insertTextInCell(...cell,marker);
      if(kind==='deleteCellText')d.deleteTextInCell(...cell,marker.length);
      const text=d.getTextFileUnicode();
      assert.equal(text.includes(marker),index<3);
      assert.equal(d.pageCount(),expected[index],id+' '+kind);
      if(id==='seongnam-report')assert.deepEqual(tail(d),[[19],[2,1]],kind);
      for (const format of ['hwp','hwpx']){
        const copy=new HwpDocument(format==='hwp'?d.exportHwp():d.exportHwpx());
        try {
          assert.equal(copy.getSourceFormat(),format);
          assert.equal(copy.pageCount(),d.pageCount());
          assert.equal(copy.getTextFileUnicode(),text);
          assert.equal(copy.getObjectCount(),d.getObjectCount());
          if(id==='seongnam-report')assert.deepEqual(tail(copy),tail(d));
          if(index===1||index===2)assert.ok(copy.getTextInCell(...cell,marker.length).includes(marker));
          checks.push({id,kind,format,pages:d.pageCount()});
        } finally {copy.free()}
      }
    } finally {d.free()}
  }
}
fs.mkdirSync('output/compatibility',{recursive:true});
fs.writeFileSync('output/compatibility/table-pagination.json',JSON.stringify(checks,null,2));
console.log('PASS',checks.length,'table and page-break round trips');
