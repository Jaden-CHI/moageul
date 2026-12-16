import test from 'node:test';
import assert from 'node:assert/strict';
import { fontFamilyCandidatesForDisplay as chain, resolveFont, withBundledDisplayFonts } from '../src/core/font-substitution.ts';
import { FONT_RULE_WEBFONT_ENTRIES } from '../src/core/font-rule-runtime.ts';

test('문서의 표기 차이가 등록 글꼴과 치환 경로를 바꾸지 않는다', () => {
  for (const [name, target] of [
    ['맑은   고딕', '맑은 고딕'], ['hy신명조', 'HY신명조'],
    ['한양신명조'.normalize('NFD'), 'HY신명조'], [' 휴먼명조 ', 'HY신명조'],
  ]) {
    assert.equal(resolveFont(name, 0, 0), target);
    assert.equal(chain(name)[0], target);
  }
});

test('계열 판별에서 한글 단어와 영문 표기를 함께 처리한다', () => {
  for (const name of ['바탕체','BatangChe','Noto Serif KR','Nanum Myeongjo','AppleMyungjo','-윤명조120'])
    assert.equal(chain(name).at(-1),'serif',name);
  for (const name of ['08서울남산체 EB','조선고딕','Noto Sans Serif','-윤고딕130'])
    assert.equal(chain(name).at(-1),'sans-serif',name);
  for (const name of ['굴림체','나눔고딕코딩','Noto Sans Mono'])
    assert.equal(chain(name).at(-1),'monospace',name);
});

test('원본 목록을 유지하고 대체 글꼴은 로컬 자산에서 한 번씩 준비한다', () => {
  const raw=['휴먼명조','한양신명조','한컴바탕','한컴돋움'];
  const planned=withBundledDisplayFonts(raw);
  assert.deepEqual(planned.slice(0,4),raw);
  assert.deepEqual(planned.slice(4),['HY신명조','Noto Serif KR','Malgun Gothic']);
  for (const name of planned.slice(4)) assert.ok(FONT_RULE_WEBFONT_ENTRIES.some(e=>e.name===name && e.file.startsWith('fonts/')));
  assert.equal(chain('휴먼명조',0,0,{confirmedLocalFonts:['휴먼명조']})[0],'휴먼명조');
});
