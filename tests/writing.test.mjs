import test from 'node:test';
import assert from 'node:assert/strict';
import {review,revised,personal} from '../rhwp-studio/src/personal/writing-review.ts';
import {classify} from '../rhwp-studio/src/personal/korean-context.ts';

const examples=[
 ['정기 회의에 와 주세요.', '정기 회의에 참석해 주시기 바랍니다.'],
 ['보건소로 와주세요.', '보건소로 방문해 주시기 바랍니다.'],
 ['기안문을 결제해 주세요.', '기안문을 결재해 주시기 바랍니다.'],
 ['카드 대금을 결재합니다.', '카드 대금을 결제합니다.'],
 ['출장비는 법인카드로 결재해 주세요.', '출장비는 법인카드로 결제해 주시기 바랍니다.'],
 ['기한내에 신청서를 보내 주세요.', '기한 내에 신청서를 제출해 주시기 바랍니다.'],
 ['참석 여부를 알려줘요.', '참석 여부를 회신해 주시기 바랍니다.'],
 ['오늘 바로 보내 줘.', '오늘 바로 보내 주시기 바랍니다.'],
 ['금일 사전에 미리 검토해 주세요.', '오늘 미리 검토해 주시기 바랍니다.'],
 ['몇일 후에 신청할수있어요.', '며칠 후에 신청할 수 있습니다.'],
 ['내일까지 제출할 수없어요.', '내일까지 제출할 수 없습니다.'],
 ['회의를 진행할 예정에 있습니다.', '회의를 진행할 예정입니다.'],
 ['검토를 실시하여 알려 주세요.', '검토를 실시하여 알려 주시기 바랍니다.'],
 ['예산 12,300,000원 중 4.5%를 지출했어요.', '예산 12,300,000원 중 4.5%를 지출했습니다.'],
 ['“몇일”과 ‘금일’ https://example.org/금일', '“몇일”과 ‘금일’ https://example.org/금일'],
 ['📌 몇일 후 몇일 뒤','📌 며칠 후 며칠 뒤'],
 ['2026. 12. 16.(금)까지', '2026. 12. 16.(수)까지'],
 ['2024년 2월 29일(수요일)', '2024년 2월 29일(목요일)'],
 ['2026-02-29(목)', '2026-02-29(목)'],
 ['2026. 12. 16.(수)', '2026. 12. 16.(수)'],
 ['부서장 결재 후 카드로 결제합니다.', '부서장 결재 후 카드로 결제합니다.'],
 ['변경하지 않습니다.', '변경하지 않습니다.'],
];
for(const [input,expected] of examples) test(input,()=>{
 const changes=review(input);
 assert.equal(revised(input,changes),expected);
 for(let i=1;i<changes.length;i++)assert.ok(changes[i].start>=changes[i-1].end);
});
test('문맥 단서가 없으면 보류',()=>{
 for(const value of ['자료를','협력 요청을','예정일','목요일'])assert.equal(classify(value,['approval','payment']),undefined);
 assert.equal(classify('검토를 실시하여',['reply','submit']),undefined);
});
test('개인정보 후보 7종과 부분 적용',()=>{
 const input='900101-1234567 010-0000-1234 담당자@기관 a+1@example.org 1111-2222-3333-4444 11-11-111111-11 계좌번호 123-456-789012 여권번호 M12345678';
 const changes=review(input);
 assert.equal(changes.length,7);
 assert.ok(changes.every(c=>c.kind===personal));
 assert.equal(revised(input,changes),'[주민·외국인등록번호] [전화번호] 담당자@기관 [이메일] [카드번호] [운전면허번호] 계좌번호 [계좌번호] 여권번호 [여권번호]');
 assert.equal(revised(input,[changes[1]]),input.replace('010-0000-1234','[전화번호]'));
});
test('날짜, 단축번호, 일반 금액은 유지',()=>{
 assert.deepEqual(review('2026-12-16, 2026. 12. 16. 민원 120, 50,000원'),[]);
});
