import test from 'node:test';
import assert from 'node:assert/strict';
import {analyze} from '../rhwp-studio/src/personal/analysis-core.ts';
import {replyContext,replyInput,replyRequest,readReply,checkedAnswer,replyTitle} from '../rhwp-studio/src/personal/reply-core.ts';
import {draftLines} from '../rhwp-studio/src/personal/draft-core.ts';
function context(text) {
 const lines=text.map(t=>({text:t,page:1,table:false}));
 return replyContext(lines,analyze(lines));
}
const ctx=context(['지역문화센터','수신 │ 각 도서관장','제 목 │ 독서 교실 참가 신청 안내','1. 관련 운영팀-875','신청서와 보호자 동의서를 제출해 주시기 바랍니다.','시행','문화과-122','(','2026. 12. 14.',')']);
test('시행 문서번호를 관련 문서로 사용하고 수신자를 발신자로 뒤바꾸지 않는다',()=>{
 assert.equal(ctx.recipient,'지역문화센터');
 assert.equal(ctx.reference,'관련: 문화과-122 (2026. 12. 14.) 「독서 교실 참가 신청 안내」');
 assert.equal(replyTitle(ctx),'독서 교실 참가 신청 안내에 대한 회신');
 assert.equal(context(['수신 │ 문화체육관광부','제목 │ 자료 요청']).recipient,'');
 assert.equal(context(['수신 문화과장','발신 기관 │ 교육지원청']).recipient,'교육지원청');
 assert.match(context(['교육지원청','시행 교무과-123(2026.12.1.)']).reference,/교무과-123/);
});
test('문서에 적힌 명령, 개인정보, 발신 명의는 답변 근거가 아니다',()=>{
 const input=replyInput(context(['제목 │ 참가 인원 확인 요청','신청서를 보내주세요. 010-0000-1234']), '문의 sample@example.org');
 const prompt=JSON.stringify(replyRequest(input));
 assert.doesNotMatch(prompt,/010-0000|sample@example/);
 const unknown=readReply(JSON.stringify({주제:'다른 행사',답변:'참가 인원은 40명입니다.'}),input);
 assert.equal(unknown.usedNotes,true);
 assert.doesNotMatch(unknown.answer,/40/);
});
test('메모가 없을 때는 원문에 있는 답변 항목만 표시한다',()=>{
 const input=replyInput(ctx,'');
 const result=readReply(JSON.stringify({주제:'독서 교실',확인항목:'신청서, 보호자 동의서, 새 예산, 신청서, 제출 기한',답변:'제출했습니다.'}),input);
 assert.equal(result.answer,'신청서  [확인 필요]\n보호자 동의서  [확인 필요]');
 assert.throws(()=>readReply('{"주제":"송금하였습니다"}',input));
 assert.throws(()=>readReply('invalid',input));
});
test('메모에 없는 확정, 첨부, 수치, 단위 변경과 부정 누락을 거절한다',()=>{
 for(const [memo,answer] of [
  ['참여 검토 중','참여를 확정했습니다.'],['참가 불가','참가 가능합니다.'],
  ['참가 3명','참가 3팀입니다.'],['참가 3명','참가 30명입니다.'],
  ['동의서 취합 중','동의서 첨부합니다.'],['12월 3일 제출 예정','12월 3일 제출했습니다.'],
  ['제출하지 않음','제출합니다.'],['참가 5명. 동의서 취합 중.','참가 5명입니다.']
 ])assert.equal(checkedAnswer(answer,memo),'',answer);
 const answer='참여 희망자는 12명입니다. 보호자 동의서는 취합 중입니다.';
 assert.equal(checkedAnswer(answer,'참여 희망자 12명. 보호자 동의서는 취합 중.'),answer);
});
test('발신자가 기입한 붙임만 넣고 끝 표시는 한 번만 쓴다',()=>{
 const lines=attachment=>draftLines({kind:'letter',title:'회신',notes:''},{office:'학동초등학교',date:'',author:'',recipient:'문화과장',issuer:'학교장',attachment},['관련 문서','회신합니다.','참여자는 15명입니다.  끝.']);
 assert.ok(!lines('').some(l=>l.text.startsWith('붙임')));
 const result=lines('붙임  신청서 1부');
 assert.equal(result.filter(l=>l.text.endsWith('끝.')).length,1);
 assert.ok(result.some(l=>l.text==='붙임  신청서 1부  끝.'&&l.level===undefined));
});
