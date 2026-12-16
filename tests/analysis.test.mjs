import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze, readPage } from '../rhwp-studio/src/personal/analysis-core.ts';
import { readSummary } from '../rhwp-studio/src/personal/summary-model.ts';

const passage = (text, page=1) => ({text,page,table:false});
test('셀은 같은 행 안에서만 연결하고 원문 쪽을 보존한다',()=>{
  const runs=['제출 기한','17:00까지','제출 서류','동의서 1부'].map((text,cellIdx)=>
    ({text,cellIdx,secIdx:0,parentParaIdx:5,controlIdx:0,charStart:0,paraIdx:0}));
  const controls=[{type:'table',secIdx:0,paraIdx:5,controlIdx:0,
    cells:runs.map(({cellIdx})=>({cellIdx,row:Math.floor(cellIdx/2)}))}];
  const lines=readPage({getPageTextLayout(i){ assert.equal(i,6);return JSON.stringify({runs}); },
    getPageControlLayout(){ return JSON.stringify({controls}); }},7);
  assert.equal(lines.length,2);
  const {buckets}=analyze(lines);
  assert.deepEqual(buckets[2],[{page:7,table:true,text:'제출 기한  │  17:00까지'}]);
  assert.deepEqual(buckets[3],[lines[1]]);
});
test('연락처와 행사일은 제출 기한에서 제외한다',()=>{
  const lines=['접수 기간 문의 02-1234-5678','행사일 2027. 1. 12.','작성일 2026. 12. 1.','신청 기간','12월 23일까지'];
  const {buckets}=analyze(lines.map(t=>passage(t)));
  assert.deepEqual(buckets[2],[passage('신청 기간  12월 23일까지')]);
  assert.deepEqual(analyze([]).sources,[]);
});
test('긴 문서의 마지막 마감과 요청을 포함하고 AI 입력에서 연락처를 가린다',()=>{
  const lines=[passage('제목 도서관 운영 안내 010-0000-1234 sample@example.com'),
    ...Array.from({length:100},(_,i)=>passage('운영 현황 점검 결과를 안내합니다 '+i,i+2)),
    passage('신청서를 12월 23일까지 제출해 주시기 바랍니다.',102)];
  const {sources,buckets}=analyze(lines);
  assert.ok(sources.length<=16);
  assert.ok(sources.some(p=>p.page===102));
  assert.match(sources[0].text,/도서관/);
  assert.doesNotMatch(JSON.stringify(sources),/010-0000|sample@example/);
  assert.match(buckets[0][0].text,/sample@example/);
});
const source=['제출 2026.12.23. 17:00까지','행사 2027. 1. 12. 10:30'];
const read=요약=>readSummary(JSON.stringify({요약}),source);
test('없는 수치 및 다른 날짜와 시각을 조합한 요약 거절',()=>{
  for(const text of ['참가자는 45명입니다.','제출은 2026년 1월 12일입니다.','마감은 17:30입니다.'])
    assert.throws(()=>read(text),/number/);
  assert.equal(read('기한은 2026년 12월 23일 오후 17:00입니다.'),'기한은 2026년 12월 23일 17:00입니다.');
});
test('잘못된 형식과 외부 링크 거절',()=>{
  assert.throws(()=>readSummary('문서',source));
  for(const value of [null, '','참고 https://example.com'])assert.throws(()=>read(value),/format/);
});
