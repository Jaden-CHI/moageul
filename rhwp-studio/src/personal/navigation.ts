import type { CommandServices } from '../command/types';
import type { CommandDispatcher } from '../command/dispatcher';

import type { WasmBridge } from '../core/wasm-bridge';
import { controlPlaceOf } from '../engine/control-place';

type Field = ReturnType<WasmBridge['getFieldList']>[number];
type Entry = { field?: Field; empty?: boolean; label: string; page?: number; sec?: number; para?: number; offset?: number; level?: number };
type Heading = { section: number; paragraph: number; level: number; title: string; number?: string; page?: number };
const batchSize = 10;
const compact = (value: string) => value.replace(/\s+/g, ' ').trim();

export function mountNavigation(root: HTMLElement, services: CommandServices, dispatcher: CommandDispatcher,
                                close: () => void, initialPage: number) {
  const { wasm, eventBus } = services;
  const page = root.querySelector<HTMLInputElement>('#mp-page')!;
  const filter = root.querySelector<HTMLInputElement>('#mp-filter')!;
  const jump = root.querySelector<HTMLFormElement>('.mp-jump')!;
  const empty = root.querySelector<HTMLButtonElement>('#mp-empty')!;
  let onlyEmpty = false;
  const marks = root.querySelector<HTMLButtonElement>('#mp-bookmark')!;
  const list = root.querySelector<HTMLElement>('#mp-entries')!;
  const info = root.querySelector<HTMLElement>('#mp-info')!;
  const more = root.querySelector<HTMLElement>('#mp-more')!;
  let mode = 'pages', current = initialPage, batch = 0, version = 0, timer = 0, visible = false;
  let entries: Entry[] = [];
  let visibleRows: Entry[] = [];
  function markCurrent() {
    const cursor = services.getInputHandler()?.getCursorPosition();
    let marked = false;
    list.querySelectorAll('button').forEach((button, i) => {
      const row = visibleRows[i];
      const location = row.field?.location;
      const active = mode === 'pages' ? row.page === current : row.field && cursor && location ?
        cursor.sectionIndex === location.sectionIndex &&
        (cursor.parentParaIndex ?? cursor.paragraphIndex) === location.paraIndex &&
        JSON.stringify(controlPlaceOf(cursor).cellPath) === JSON.stringify((location.path ?? []).map(
          p => [p.controlIndex, p.cellIndex ?? 0, p.paraIndex ?? 0])) &&
        cursor.charOffset >= row.field.startCharIdx! && cursor.charOffset <= row.field.endCharIdx! :
        cursor && cursor.sectionIndex === row.sec && cursor.paragraphIndex === row.para &&
        (row.offset === undefined || cursor.charOffset === row.offset);
      if (active && !marked) {
        button.setAttribute('aria-current', mode === 'pages' ? 'page' : 'location');
        marked = true;
      } else button.removeAttribute('aria-current');
    });
  }
  const pageBatch = () => Math.floor(current / batchSize);

  const notice = document.createElement('div');
  notice.id = 'mp-notice';
  notice.setAttribute('role', 'status');
  notice.tabIndex = -1;
  notice.hidden = true;
  info.after(notice);
  function warn(message: string) {
    notice.textContent = message;
    notice.hidden = false;
    notice.focus({ preventScroll: true });
  }
  function go(entry: Omit<Entry, 'label'>) {
    notice.hidden = true;
    const ih = services.getInputHandler();
    if (!ih || (ih.isFormMode() && !entry.field) || ih.isInSeparateCaretSpace() || ih.isInTableObjectSelection()
        || ih.isInPictureObjectSelection() || ih.isInCellSelectionMode()) {
      warn('현재 편집 모드나 개체 선택을 해제한 뒤 이동하세요.');
      return;
    }
    if (entry.field) {
      try {
        if (ih.selectClickHere(entry.field)) {
          if (matchMedia('(max-width: 860px)').matches) close();
          return;
        }
      } catch { /* A stale address must never fall back to the body. */ }
      warn('누름틀 위치를 확인할 수 없습니다. 편집할 칸을 직접 선택하세요.');
      return;
    }
    const toPage = entry.sec === undefined;
    let moved = false;
    try {
      const pos = toPage ? wasm.getPositionOfPage(entry.page!) : { sec: entry.sec, para: entry.para, charOffset: entry.offset };
      const { sec, para, charOffset = 0 } = pos;
      // A continued table can have no body caret on this page. Never jump to its anchor on another page.
      moved = sec !== undefined && para !== undefined &&
        (!toPage || wasm.getCursorRect(sec, para, charOffset)?.pageIndex === entry.page) &&
        ih.moveCursorTo({ sectionIndex: sec, paragraphIndex: para, charOffset });
    } catch { /* An object-only page may reject body coordinates. Scrolling still works. */ }
    if (toPage && !services.gotoPage(entry.page!)) {
      warn('이 쪽으로 이동할 수 없습니다.');
      return;
    }
    if (!moved) {
      warn(toPage ? '화면만 이동했습니다. 편집할 곳을 직접 클릭하세요.' : '본문 위치를 찾지 못했습니다.');
      return;
    }
    if (matchMedia('(max-width: 860px)').matches) close();
    ih.focus();
  }

  function updateArrows() {
    jump.querySelectorAll<HTMLButtonElement>('[data-step]').forEach(b => {
      b.disabled = +b.dataset.step! < 0 ? current <= 0 : current >= wasm.pageCount - 1;
    });
  }

  function render() {
    const pages = mode === 'pages';
    const query = filter.value.trim().toLocaleLowerCase();
    const fields = mode === 'fields';
    const rows = entries.filter(row => (!fields || !onlyEmpty || row.empty) &&
      (!query || row.label.toLocaleLowerCase().includes(query)));
    const size = pages ? wasm.pageCount : rows.length;
    batch = Math.max(0, Math.min(batch, Math.ceil(size / batchSize) - 1));
    const start = batch * batchSize, end = Math.min(start + batchSize, size);
    page.max = String(wasm.pageCount);
    if (document.activeElement !== page) page.value = String(current + 1);
    root.querySelector('#mp-total')!.textContent = '/ ' + wasm.pageCount + '쪽';
    updateArrows();
    more.hidden = size <= batchSize;
    more.querySelector('span')!.textContent = (start + 1) + '–' + end + ' / ' + size;
    more.querySelectorAll<HTMLButtonElement>('button').forEach(b => {
      b.disabled = +b.dataset.batch! < 0 ? start === 0 : end === size;
    });
    info.textContent = pages ? '문서 순서 · ' + size + '쪽' : size ? '총 ' + size + '개' : query ? '검색 결과가 없습니다.'
      : mode === 'marks' ? '등록한 책갈피가 없습니다.' : '개요 또는 제목 스타일을 적용한 문단이 여기에 표시됩니다.';
    if (fields) {
      const blanks = entries.filter(e => e.empty).length;
      info.textContent = !entries.length ? '이 문서에 누름틀이 없습니다.' :
        !size ? (!blanks && onlyEmpty ? '모든 누름틀을 채웠습니다.' : '검색 결과가 없습니다.') :
        '전체 ' + entries.length + '개 · 빈칸 ' + blanks + '개' + (query ? ' · 검색 ' + size + '개' : '');
    }
    list.replaceChildren();
    visibleRows = [];
    for (let i = start; i < end; i++) {
      let row = rows[i];
      if (pages) {
        let label = '';
        try { label = compact(JSON.parse(wasm.borrowDocumentHandle()!.getPageText(i))).slice(0, 78); }
        catch { /* Body text may not be available for every page. */ }
        row = { page: i, label: label || '본문 미리보기 없음' };
      }
      const button = document.createElement('button');
      const num = document.createElement('span');
      num.textContent = row.page === undefined ? '·' : (row.page + 1) + '쪽';
      visibleRows.push(row);
      button.style.paddingInlineStart = (10 + Math.min(4, row.level || 0) * 10) + 'px';
      button.append(num, row.label);
      if (row.field) {
        const state = document.createElement('span');
        state.className = 'mp-field-state';
        state.textContent = row.empty ? '빈칸' : '입력됨';
        button.dataset.empty = String(row.empty);
        button.append(state);
      }
      button.addEventListener('click', () => go(row));
      list.append(button);
    }
    markCurrent();
  }

  function refresh() {
    clearTimeout(timer);
    const token = ++version;
    if (!visible) return;
    current = Math.max(0, Math.min(current, wasm.pageCount - 1));
    const locate = (sec: number, para: number) => {
      try { return wasm.getPageOfPosition(sec, para).page; } catch { return undefined; }
    };
    if (mode === 'pages') { render(); return; }
    if (mode === 'fields') {
      entries = wasm.getFieldList().filter(f => f.fieldType === 'clickhere' && !f.cellField)
        .map((field,i) => {
          const {sectionIndex:sec,paraIndex:para,path} = field.location;
          const name = compact(field.name || field.guide || '') || '누름틀 ' + (i + 1);
          return {field, empty: !field.value?.trim(), page: locate(sec,para),
            label: name + (path?.length ? (path.at(-1).type === 'textbox' ? ' · 글상자' : ' · 표') : '')};
        });
      render();
      return;
    }
    if (mode === 'marks') {
      entries = wasm.getBookmarks().map(b => ({ label: b.name, sec: b.sec, para: b.para, offset: b.charPos,
        page: locate(b.sec, b.para) }));
      render();
      return;
    }
    const generation = wasm.documentGeneration;
    const found = new Map<string, Entry>();
    const data: { outline?: Heading[] } = JSON.parse(wasm.borrowDocumentHandle()!.getOutlineNavigation());
    for (const h of data.outline ?? []) {
      found.set(h.section + '/' + h.paragraph, { label: compact([h.number, h.title].join(' ')),
        sec: h.section, para: h.paragraph, level: h.level, page: h.page ? h.page - 1 : undefined });
    }
    let sec = 0, para = 0;
    const count = wasm.getSectionCount();
    info.textContent = '제목을 찾고 있습니다…';
    // Custom title styles in office forms are not always part of the native outline.
    function scan() {
      if (token !== version || generation !== wasm.documentGeneration) return;
      const until = performance.now() + 5;
      while (sec < count) {
        const length = wasm.getParagraphCount(sec);
        while (para < length) {
          const p = para++, key = sec + '/' + p;
          const style = wasm.getStyleAt(sec, p).name;
          if (!found.has(key) && /제목|^개요\s*\d|^heading|^title/i.test(style)) {
            const label = compact(wasm.getTextRange(sec, p, 0, 100));
            if (label) found.set(key, { sec, para: p, label, page: locate(sec, p),
              level: /항목 제목|소제목/.test(style) ? 1 : Math.max(0, Number(style.match(/\d+/)?.[0] || 1) - 1) });
          }
          if (performance.now() >= until) { requestAnimationFrame(scan); return; }
        }
        sec++; para = 0;
      }
      entries = [...found.values()].sort((a, b) => a.sec! - b.sec! || a.para! - b.para!);
      render();
    }
    scan();
  }

  jump.onsubmit = e => { e.preventDefault(); go({ page: page.valueAsNumber - 1 }); };
  jump.querySelectorAll<HTMLButtonElement>('[data-step]').forEach(b => {
    b.onclick = () => go({ page: current + Number(b.dataset.step) });
  });
  more.querySelectorAll<HTMLButtonElement>('button').forEach(b => {
    b.onclick = () => { batch += Number(b.dataset.batch); render(); list.scrollTop = 0; };
  });
  filter.oninput = () => { batch = 0; render(); };
  filter.onkeydown = e => {
    if (e.isComposing || e.keyCode === 229) return;
    const first = list.querySelector('button');
    if (e.key === 'Enter') { e.preventDefault(); first?.click(); }
    if (e.key === 'ArrowDown') { e.preventDefault(); first?.focus(); }
  };
  list.onkeydown = e => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    const target = e.target as HTMLElement;
    const sibling = e.key === 'ArrowUp' ? target.previousElementSibling : target.nextElementSibling;
    if (sibling instanceof HTMLElement) sibling.focus();
    else if (e.key === 'ArrowUp') (mode === 'pages' ? page : filter).focus();
  };
  empty.onclick = () => {
    onlyEmpty = !onlyEmpty;
    empty.setAttribute('aria-pressed', String(onlyEmpty));
    batch = 0;
    render();
  };
  marks.onclick = () => dispatcher.dispatch('insert:bookmark');
  const tabs = root.querySelectorAll<HTMLButtonElement>('[data-nav-tab]');
  tabs.forEach(tab => tab.onclick = () => {
    notice.hidden = true;
    mode = tab.dataset.navTab!;
    tabs.forEach(b => b.setAttribute('aria-pressed', String(b === tab)));
    jump.hidden = mode !== 'pages';
    filter.hidden = mode === 'pages';
    empty.hidden = mode !== 'fields';
    filter.placeholder = mode === 'fields' ? '누름틀 이름 검색' : mode === 'marks' ? '책갈피 검색' : '제목 검색';
    marks.hidden = mode !== 'marks';
    filter.value = '';
    entries = [];
    list.replaceChildren();
    batch = mode === 'pages' ? pageBatch() : 0;
    refresh();
  });
  eventBus.on('current-page-changed', value => {
    if (current === value) return;
    current = Number(value);
    if (!visible) return;
    if (mode === 'pages') {
      if (batch !== pageBatch() || page.max !== String(wasm.pageCount)) {
        batch = pageBatch();
        render();
      } else {
        // Keep the current batch's previews during scrolling.
        if (document.activeElement !== page) page.value = String(current + 1);
        updateArrows();
        markCurrent();
      }
      const active = list.querySelector<HTMLElement>('[aria-current]');
      if (active && (active.offsetTop < list.scrollTop || active.offsetTop + active.offsetHeight > list.scrollTop + list.clientHeight)) {
        list.scrollTop = active.offsetTop;
      }
    }
  });
  eventBus.on('cursor-rect-updated', () => {
    if (visible && mode !== 'pages') markCurrent();
  });
  for (const event of ['document-mutated', 'document-changed', 'styles-changed', 'history-jumped', 'document-swapped']) {
    eventBus.on(event, () => {
      notice.hidden = true;
      version++;
      clearTimeout(timer);
      if (event === 'document-swapped') {
        current = batch = 0;
        onlyEmpty = false;
        empty.setAttribute('aria-pressed','false');
        filter.value = '';
      }
      entries = visibleRows = [];
      list.replaceChildren();
      if (visible) timer = window.setTimeout(refresh, event === 'document-swapped' ? 0 : 220);
    });
  }
  return (open: boolean) => {
    visible = open;
    notice.hidden = true;
    if (mode === 'pages') batch = pageBatch();
    refresh();
  };
}
