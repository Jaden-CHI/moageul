import type { CommandServices } from '../command/types';
import { hyperlinkRange } from '../core/hyperlink';
import { revised, type Change } from './writing-review';

export function writingTarget(services: CommandServices) {
  const { wasm } = services;
  const input = services.getInputHandler();
  if (!input?.isActive() || !input.canEditHyperlink() || input.isFormMode())
    throw Error('개체 선택이나 양식 모드를 해제하고 본문 또는 표 안에 커서를 놓아 주세요.');
  const selection = input.hasSelection() ? input.getSelection() : null;
  const {target, pos, start, end} = hyperlinkRange(input.getCursorPosition(), selection);
  const {section,para,cellPath} = target;
  if (pos.isTextBox || cellPath.length > 1) throw Error('일반 본문 또는 한 단계 표의 셀에서 사용해 주세요.');
  const cell = cellPath[0];
  if (cell && wasm.getCellProperties(section,para,cell[0],cell[1]).cellProtect)
    throw Error('보호된 셀은 수정하지 않습니다.');
  const {text,links} = wasm.getHyperlinkContext(target);
  const length = Array.from(text).length;
  // Avoid ambiguous coordinate spaces (inline objects, generated field guides, links).
  const fields = wasm.getFieldList();
  if (links.length || (!cell && wasm.getLogicalLength(section,para) !== length) ||
      fields.some(f => !f.cellField && f.location.sectionIndex === section &&
        f.location.paraIndex === para && (cell ? f.location.path?.some(p =>
          p.controlIndex === cell[0] && p.cellIndex === cell[1] && p.paraIndex === cell[2]) : !f.location.path?.length))) {
    throw Error('누름틀·링크·인라인 개체가 없는 일반 문단에서 사용해 주세요.');
  }
  const first = selection ? start : 0, last = selection ? end : length;
  if (first < 0 || last > length || last < first) throw Error('선택한 범위를 다시 확인해 주세요.');
  if (last - first > 2000) throw Error('한 문단 안에서 2,000자 이하로 선택해 주세요.');
  const value = Array.from(text).slice(first,last).join('');
  const key = JSON.stringify([wasm.documentGeneration,target,first,last,text]);
  return {key, value, first, pos, target, text, label: (cell ? '표 안 ' : '') + (selection ? '선택 영역' : '현재 문단')};
}

export function applyWriting(services: CommandServices, before: ReturnType<typeof writingTarget>, changes: Change[]) {
  const current = writingTarget(services);
  if (current.key !== before.key || !changes.length) return false;
  const {value,first,pos,target,text} = current;
  const {section,para,cellPath} = target;
  const cell = cellPath[0];
  const after = revised(value,changes);
  const expected = Array.from(text);
  expected.splice(first,Array.from(value).length,...after);
  // JS uses UTF-16 indices. HWP text offsets count Unicode scalar values.
  const offsets = changes.map(c => ({
    at:first + Array.from(value.slice(0,c.start)).length,
    size:Array.from(value.slice(c.start,c.end)).length,
    to:c.to,
  })).sort((a,b)=>b.at-a.at);
  return services.getInputHandler()?.applyWritingReview(wasm => {
    for (const {at,size,to} of offsets) {
      if (cell) {
        wasm.deleteTextInCell(section,para,...cell,at,size);
        wasm.insertTextInCell(section,para,...cell,at,to);
      } else {
        const result = wasm.replaceText(section,para,at,size,to);
        if (!result.ok) throw Error('본문 교체 실패');
      }
    }
    if (wasm.getHyperlinkContext(target).text !== expected.join('')) throw Error('변경 결과 불일치');
    return {...pos, charOffset:first + Array.from(after).length};
  });
}
