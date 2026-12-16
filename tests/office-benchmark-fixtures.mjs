import init,{HwpDocument} from '../pkg/rhwp.js';
import {PNG} from '../rhwp-studio/node_modules/pngjs/lib/png.js';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
await init({module_or_path:readFileSync('pkg/rhwp_bg.wasm')});
const out='output/phase9/fixtures';mkdirSync(out,{recursive:true});
const seal=new PNG({width:72,height:72});
for(let y=0;y<72;y++)for(let x=0;x<72;x++){
  const m=Math.min(x,71-x,y,71-y),idx=(y*72+x)*4;
  seal.data.set([178,42,30,(m>1&&m<6)||(m>11&&(Math.abs(x-y)<3||Math.abs(x+y-71)<3))?255:0],idx);
}
const png=PNG.sync.write(seal);
let doc;
function ok(s){const r=JSON.parse(s);assert.notEqual(r.ok,false,s);return r}
let p=-1;
function row(text,split=false){
 if(p>=0)doc.splitParagraph(0,p,doc.getParagraphLength(0,p));p++;
 if(text)doc.insertText(0,p,0,text);
 ok(doc.applyParaFormat(0,p,JSON.stringify({pageBreakBefore:split})));
}
for(const variant of ['form','long']){
 doc=HwpDocument.createEmpty();doc.createBlankDocument();p=-1;
row('시설 사용 신청서   [호환성 시험]');
row('행사명    ');
row('신청 구분    시험 자료');
row('');
row('첨부 표시 (시험용)    ');
row('두 번째 쪽 · 행사 계획',true);
row('계획명    ');
row('이 문서는 자동 생성한 비교용 자료입니다.');
if(variant==='long')for(let i=3;i<=12;i++){row('사업 계획 · '+i+'쪽',true);for(let j=1;j<16;j++)row('항목 '+j+'    공유 공간 사용과 운영 일정에 관한 합성 시험 자료입니다.')}
for (const [idx,key] of [[1,'행사명'],[6,'계획명']]) {
  ok(doc.insertClickHereField(0,idx,doc.getParagraphLength(0,idx),key+' 입력','',key,true));
}
ok(doc.createTable(0,3,0,3,3));ok(doc.mergeTableCells(0,3,0,0,0,0,2));
for (const [i,label] of ['사용 일정','일자','장소','비고','12월 16일','회의실'].entries())doc.insertTextInCell(0,3,0,i,0,0,label);
ok(doc.insertClickHereFieldInCell(0,3,0,6,0,0,false,'비고 입력','','비고',true));
ok(doc.insertPicture(0,4,doc.getParagraphLength(0,4),'',png,3600,3600,72,72,'png','시험용 도형'));
function save(name){
 for(const ext of ['hwp','hwpx']){
  const bytes=ext==='hwp'?doc.exportHwp():doc.exportHwpx();
  writeFileSync(out+'/'+name+'.'+ext,bytes);
  const d=new HwpDocument(bytes);
  console.log(ext,d.pageCount(),d.getObjectCount(),JSON.parse(d.getFieldList()).map(f=>[f.fieldId,f.name,f.guide,f.value,f.startCharIdx,f.endCharIdx]));
  assert.equal(d.pageCount(),name==='form'?2:12);
  assert.deepEqual(JSON.parse(d.getFieldList()).map(f=>f.value),['','','']);
  d.free();
 }
}
save(variant);doc.free();
}
