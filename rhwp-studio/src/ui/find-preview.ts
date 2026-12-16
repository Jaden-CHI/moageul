import type { SearchHit, SearchResult } from '@/core/types';
import type { WasmBridge } from '@/core/wasm-bridge';

// The full replace scope also contains nested cells, text boxes and equations.
// Only navigate to hits the single-replacement path can edit safely.
export function previewReplacements(wasm: WasmBridge, panel: HTMLElement, query: string, replacement: string,
  sensitive: boolean, navigate: (hit: SearchResult) => void): void {
  const hits = wasm.searchAllText(query,sensitive,true);
  const pageSize = 8;
  const pages = Math.ceil(hits.length/pageSize);
  function draw(page: number) {
    panel.replaceChildren();
    panel.hidden = false;
    const summary = document.createElement('strong');
    summary.textContent = hits.length ? '모두 바꾸기 대상 ' + hits.length + '건' : '바꿀 내용이 없습니다.';
    panel.append(summary);
    if (!hits.length) return;
    const list = document.createElement('div');
    list.className = 'find-preview-items';
    let includesObject = false;
    for (const hit of hits.slice(page*pageSize,(page+1)*pageSize)) {
      const row = document.createElement('button');
      row.type = 'button';
      const entry = context(wasm,hit,query);
      const label = document.createElement('small');
      label.textContent = (hit.sec+1)+'구역 · '+entry.location;
      const line = document.createElement('span');
      const mark = document.createElement('mark');
      mark.textContent = entry.match;
      const after = document.createElement('b');
      after.textContent = replacement || '삭제';
      line.append(entry.before, mark, ' → ', after, entry.after);
      row.append(label,line);
      if (entry.editable) {
        row.title = '이 위치로 이동';
        row.onclick = () => {
          for (const other of list.querySelectorAll('button')) other.removeAttribute('aria-current');
          row.setAttribute('aria-current','true');
          navigate({found:true,...hit});
        };
      } else {
        includesObject = true;
        row.disabled = true;
      }
      list.append(row);
    }
    panel.append(list);
    if (includesObject) {
      const note = document.createElement('small');
      note.textContent = '흐린 항목은 모두 바꾸기에 포함되며 개별 이동은 지원하지 않습니다.';
      panel.append(note);
    }
    if (pages > 1) {
      const nav = document.createElement('div');
      nav.className = 'find-preview-nav';
      const step = (label:string, next:number) => {
        const btn = document.createElement('button');
        btn.type = 'button'; btn.className = 'dialog-btn'; btn.textContent = label;
        btn.disabled = next < 0 || next >= pages;
        btn.onclick = () => draw(next);
        return btn;
      };
      nav.append(step('이전 목록',page-1), (page+1)+' / '+pages, step('다음 목록',page+1));
      panel.append(nav);
    }
  }
  draw(0);
}

function context(wasm: WasmBridge, hit: SearchHit, query: string) {
  const {sec,para,charOffset,length,cellContext:cell,cellPath} = hit;
  const start = Math.max(0,charOffset-12);
  const count = charOffset-start+length+12;
  let location = (para+1)+'문단';
  let editable = true;
  let text = '';
  try {
    if (hit.equationControl !== undefined) {
      location += ' · 수식'; editable = false;
    } else if (cellPath?.length) {
      location += ' · 중첩 개체'; editable = false;
      text = wasm.getTextInCellByPath(sec,para,JSON.stringify(cellPath),start,count);
    } else if (cell) {
      location += ' · 개체';
      editable = false;
      const dims = wasm.getTableDimensions(sec,cell.parentPara,cell.ctrlIdx);
      if (dims.rowCount && dims.colCount) {
        const info = wasm.getCellInfo(sec,cell.parentPara,cell.ctrlIdx,cell.cellIdx);
        location = '표 '+(info.row+1)+'행 '+(info.col+1)+'열 · '+(cell.cellPara+1)+'문단';
        text = wasm.getTextInCell(sec,cell.parentPara,cell.ctrlIdx,cell.cellIdx,cell.cellPara,start,count);
        editable = true;
      }
    } else {
      text = wasm.getTextRange(sec,para,start,count);
    }
  } catch { editable = false; }
  const chars = Array.from(text);
  const offset = charOffset-start;
  const match = chars.slice(offset,offset+length).join('');
  if (match.toLowerCase() !== query.toLowerCase()) {
    return {location,editable:false,before:'',match:query,after:''};
  }
  return {location,editable,match,before:chars.slice(0,offset).join(''),after:chars.slice(offset+length).join('')};
}
