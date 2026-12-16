import init,{HwpDocument} from '../pkg/rhwp.js';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
const out='output/phase10/examples/';
mkdirSync(out,{recursive:true});
await init({module_or_path:readFileSync('pkg/rhwp_bg.wasm')});
const d=HwpDocument.createEmpty();
d.createBlankDocument();
const lines=[
 '금일 기안문을 결제해 주세요. 몇일 전 안내한 신청서를 사전에 미리 보내 주세요.',
 '',
 '제목    주민 설명회 참석 및 자료 제출 요청  (교정 연습용)',
 '',
 '1. 다음주 보건소에서 열리는 설명회에 와 주세요.',
 '2. 참석 여부를 2026. 12. 16.(금) 18:00까지 알려 주세요.',
 '3. 관련 서류를 기한내에 제출할수있어요.',
 '4. 참가비는 카드로 결재해 주세요.',
 '',
 '문의    010-0000-1234  /  sample@example.org',
 '',
 '연습 방법    한 문단에 커서를 놓고 상단 AI 편집을 선택하세요.',
 '날짜와 요일, 연락처는 해당 제안을 선택해야 바뀝니다.'
];
for(const [idx,line] of lines.entries()){
 if(idx)d.splitParagraph(0,idx-1,d.getParagraphLength(0,idx-1));
 if(line)d.insertText(0,idx,0,line);
}
for(const ext of ['hwp','hwpx']){
 const file=out+'모아글-문장검토-연습.'+ext;
 writeFileSync(file,ext==='hwp'?d.exportHwp():d.exportHwpx());
 const check=new HwpDocument(readFileSync(file));
 assert.equal(check.pageCount(),1);
 assert.deepEqual(JSON.parse(check.getTextFileUnicode()).split(/\r?\n/),lines);
 check.free();
 console.log(file);
}
d.free();
