import init,{HwpDocument} from '../pkg/rhwp.js';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {readPage,analyze} from '../rhwp-studio/src/personal/analysis-core.ts';
await init({module_or_path:readFileSync('pkg/rhwp_bg.wasm')});
const root='output/phase12/examples/';
mkdirSync(root,{recursive:true});
const d=HwpDocument.createEmpty();d.createBlankDocument();
const rows=['지역문화센터','수신    각 분관장','제목    겨울 독서 교실 참가 신청 안내',
 '겨울 방학을 맞아 초등학생을 위한 독서 교실을 운영합니다.',
 '각 분관은 참여 희망자를 모집하고 아래 서류를 제출해 주시기 바랍니다.',
 '행사 일시    2027. 1. 12.(화) 10:00', '문의    010-0000-1234 / sample@example.org',
 '신청 방법 및 제출 서류','', '※ 위 내용은 모아글 연습용으로 작성한 가상 공문입니다.'];
for(const [i,s] of rows.entries()){
 if(i)d.splitParagraph(0,i-1,d.getParagraphLength(0,i-1));
 if(s)d.insertText(0,i,0,s);
}
d.applyParaFormat(0,7,JSON.stringify({pageBreakBefore:true}));
d.createTable(0,8,0,3,2);
for(const [i,label] of ['제출 기한','2026. 12. 23.(수) 17:00까지','제출 서류','참가 신청서 1부, 보호자 동의서 1부','제출 방법','전자문서로 회신'].entries()){
 d.insertTextInCell(0,8,0,i,0,0,label);
}
for(const ext of ['hwp','hwpx']){
 const bytes=ext==='hwp'?d.exportHwp():d.exportHwpx();
 writeFileSync(root+'독서교실-안내.'+ext,bytes);
 const copy=new HwpDocument(bytes);
 assert.equal(copy.pageCount(),2);
 const result=analyze([...readPage(copy,1),...readPage(copy,2)]);
 console.log(ext,JSON.stringify(result.buckets));
 assert.equal(result.buckets[2].length,1);
 assert.ok(result.buckets[2][0].table&&result.buckets[2][0].page===2);
 assert.ok(result.buckets[3].some(p=>p.text.includes('보호자 동의서')));
 assert.ok(result.sources.every(p=>!p.text.includes('010-0000')&&!p.text.includes('@')));
 writeFileSync(root+'evidence.json',JSON.stringify(result,null,2));
 copy.free();
}
d.free();
