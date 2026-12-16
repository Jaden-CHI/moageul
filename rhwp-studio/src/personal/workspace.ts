import type { CommandServices } from '../command/types';
import type { CommandDispatcher } from '../command/dispatcher';
import type { SidePanelRegistry } from '../view/side-panel-host';
import { mountNavigation } from './navigation';
import { mountProperties } from './properties';
import './workspace.css';

const mac = /Mac|iPhone|iPad/.test(navigator.platform);
const ctrl = mac ? '⌘' : 'Ctrl+';
const alt = ctrl + (mac ? '⌥' : 'Alt+');
const width = 'view:zoom-fit-width', fit = 'view:zoom-fit-page';
const catalog: [string, string, string?, string?][] = [
  ['moa-nav', '문서 탐색', alt + '1', '쪽 이동 개요 제목 책갈피 목차 누름틀 빈칸 신청서'],
  ['moa-props', '속성 패널', alt + '2', '글꼴 크기 색상 줄 간격 정렬 스타일'],
  [width, '폭 맞춤', alt + '3', '너비 확대 축소'], [fit, '쪽 맞춤', alt + '4', '페이지 전체'],
  ['moa-writing-open', 'AI 편집', '', '공문체 문장 교정 맞춤법 띄어쓰기 다듬기 개인정보 마스킹'],
  ['moa-analysis-open', '문서 분석·요약', '', 'AI 핵심 원문 요청 사항 제출 기한 서류 마감일'],
  ['moa-draft-open', 'AI 초안 작성', '', '생성형 공문 보고서 회의록 작성 메모'],
  ['moa-office-open', '실무 서식', '', '공문 회의록 보고서 계획서 스타일 문단 번호'],
  ['edit:find', '찾기', ctrl + 'F', '검색'], ['edit:find-replace', '찾아 바꾸기', ctrl + 'F2', '치환'],
  ['insert:bookmark', '책갈피 관리', '', '북마크'], ['table:create', '표 만들기', '', '삽입'],
  ['insert:image', '그림 넣기', '', '이미지 사진'], ['insert:symbols', '문자표', '', '특수 문자 기호'],
  ['insert:hyperlink', '하이퍼링크', '', '주소 연결'], ['insert:footnote', '각주 넣기'],
  ['insert:endnote', '미주 넣기'], ['format:char-shape', '글자 모양'], ['format:para-shape', '문단 모양'],
  ['format:toggle-numbering', '문단 번호'], ['format:toggle-bullet', '글머리표'],
  ['file:page-setup', '편집 용지', '', '여백 쪽 설정'], ['file:open', '파일 열기', ctrl + 'O'],
  ['file:save', '사본 저장', ctrl + 'S', '다운로드 HWP HWPX'], ['file:print', '인쇄 미리보기', '', 'PDF 저장'],
  ['edit:undo', '실행 취소', ctrl + 'Z'], ['edit:redo', '다시 실행'],
  ['view:zoom-in', '확대', ctrl + '+'], ['view:zoom-out', '축소', ctrl + '-'],
  ['view:zoom-100', '100% 보기', ctrl + '0'], ['view:zoom-dialog', '배율 직접 설정', '', '화면 확대 축소'],
  ['moa-help', '사용 안내', '', '도움말 단축키'],
];

export function installWorkspace(services: CommandServices, dispatcher: CommandDispatcher, panels: SidePanelRegistry) {
  const { eventBus, getInputHandler, getViewportManager } = services;
  const button = (id: string) => document.getElementById(id) as HTMLButtonElement;
  let current = 0;
  eventBus.on('current-page-changed', page => { current = Number(page); });
  for (const [id, title, key] of catalog.slice(0, 2)) {
    const trigger = button(id);
    let visibility: (open: boolean) => void;
    panels.register({
      id, title, defaultWidth: 294,
      mount(container) {
        const template = document.getElementById(id + '-template') as HTMLTemplateElement;
        container.append(template.content.cloneNode(true));
        container.addEventListener('keydown', e => { if (e.key !== 'Escape') e.stopPropagation(); });
        visibility = id === 'moa-nav'
          ? mountNavigation(container, services, dispatcher, () => panels.toggle(id, false), current)
          : mountProperties(container, services, dispatcher);
      },
      onVisibilityChange(open) {
        trigger.setAttribute('aria-expanded', String(open));
        visibility(open);
        if (!open) requestAnimationFrame(() => {
          if (!document.querySelector('dialog[open]') && !document.querySelector('#side-panel-host :focus')) getInputHandler()?.focus();
        });
      },
    });
    trigger.disabled = false;
    trigger.title = title + ' (' + key + ')';
    trigger.onclick = () => { panels.toggle(id); getInputHandler()?.focus(); };
  }

  const zoom = document.querySelector<HTMLSelectElement>('#moa-zoom')!;
  function showZoom() {
    const view = getViewportManager();
    if (!view) return;
    const mode = view.getZoomFitMode();
    const value = String(Math.round(view.getZoom() * 100));
    zoom.dataset.mode = mode;
    zoom.querySelector('[data-extra]')?.remove();
    zoom.value = mode === 'none' ? value : mode;
    if (zoom.selectedIndex < 0) {
      const extra = new Option(value + '%', value);
      extra.dataset.extra = '';
      zoom.insertBefore(extra, zoom.lastElementChild);
      zoom.value = value;
    }
  }
  let resizeTimer = 0;
  eventBus.on('viewport-resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      const mode = getViewportManager()?.getZoomFitMode();
      if (mode === 'fitWidth' || mode === 'fitPage') dispatcher.dispatch(mode === 'fitWidth' ? width : fit);
    }, 90);
  });
  zoom.onchange = () => {
    const value = zoom.value;
    dispatcher.dispatch(value === 'fitWidth' ? width : value === 'fitPage' ? fit :
      value === 'custom' || zoom.selectedOptions[0].hasAttribute('data-extra') ? 'view:zoom-dialog' : 'view:zoom-' + value);
    showZoom();
    if (!document.querySelector('dialog[open], .modal-overlay, .dialog-wrap')) getInputHandler()?.focus();
  };
  for (const name of ['zoom-fit-mode-changed', 'zoom-level-display', 'document-swapped']) eventBus.on(name, showZoom);
  showZoom();

  const dialog = document.querySelector<HTMLDialogElement>('#moa-commands')!;
  const input = dialog.querySelector<HTMLInputElement>('#mc-input')!;
  const list = dialog.querySelector<HTMLElement>('#mc-list')!;
  let active = 0;
  const available = (id: string) => id.startsWith('moa-') ? !button(id).disabled : dispatcher.isEnabled(id);
  function execute(id: string) {
    if (!available(id)) return;
    if (dialog.open) dialog.close();
    getInputHandler()?.focus();
    if (id.startsWith('moa-')) {
      button(id).click();
      if (panels.isOpen(id)) {
        const target = document.querySelector<HTMLInputElement>(
          id === 'moa-nav' ? '.mp-jump:not([hidden]) #mp-page, #mp-filter:not([hidden])' : '#mp-font:enabled');
        target?.focus();
        if (target instanceof HTMLInputElement) target.select();
      }
    } else dispatcher.dispatch(id);
  }
  function select(index: number) {
    const rows = list.querySelectorAll<HTMLElement>('[role=option]');
    if (!rows.length) { input.removeAttribute('aria-activedescendant'); return; }
    active = (index + rows.length) % rows.length;
    rows.forEach((row, i) => row.setAttribute('aria-selected', String(i === active)));
    input.setAttribute('aria-activedescendant', rows[active].id);
    rows[active].scrollIntoView({ block: 'nearest' });
  }
  function search() {
    const normalize = (s: string) => s.toLowerCase().replace(/\s/g, '');
    const query = normalize(input.value);
    list.replaceChildren();
    for (const [id, title, key, tags] of catalog) {
      if (!normalize([title, key, tags].join(' ')).includes(query) || !available(id)) continue;
      const row = document.createElement('button');
      row.tabIndex = -1;
      row.id = 'mc-item-' + list.childElementCount;
      row.setAttribute('role', 'option');
      row.textContent = title;
      if (key) {
        const hint = document.createElement('kbd');
        hint.textContent = key;
        row.appendChild(hint);
      }
      row.onclick = () => execute(id);
      list.append(row);
    }
    if (!list.childElementCount) list.textContent = '실행할 수 있는 명령이 없습니다.';
    select(0);
  }
  const opener = button('moa-command-open');
  opener.title = '명령 찾기 (' + ctrl + '/)';
  opener.disabled = false;
  opener.onclick = () => {
    input.value = '';
    dialog.showModal();
    input.focus();
    search();
  };
  const dismiss = () => { dialog.close(); getInputHandler()?.focus(); };
  dialog.querySelector('button')!.onclick = dismiss;
  dialog.oncancel = e => { e.preventDefault(); dismiss(); };
  input.oninput = search;
  dialog.onkeydown = e => {
    e.stopPropagation();
    if (e.isComposing || e.keyCode === 229 || e.target !== input) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      dismiss();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      select(active + (e.key === 'ArrowDown' ? 1 : -1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      list.querySelector<HTMLButtonElement>('[aria-selected=true]')?.click();
    }
  };
  document.addEventListener('keydown', e => {
    if (e.defaultPrevented || e.isComposing || e.keyCode === 229 || e.shiftKey || e.metaKey === e.ctrlKey ||
        e.getModifierState('AltGraph') || document.querySelector('dialog[open], .modal-overlay, .dialog-wrap, .find-dialog')) return;
    const target = e.target as HTMLElement;
    if (target.closest?.('input,textarea,select,[contenteditable=true]') && !target.closest('[aria-label="문서 편집 입력"]')) return;
    const id = !e.altKey && (e.code === 'Slash' || e.key === '/') ? opener.id :
      e.altKey && /^Digit[1-4]$/.test(e.code) ? catalog[Number(e.code.slice(-1)) - 1][0] : null;
    if (!id) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!e.repeat) execute(id);
  }, true);
}
