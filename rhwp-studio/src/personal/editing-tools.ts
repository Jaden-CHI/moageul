import type { CommandServices } from '../command/types';
import type { CommandDispatcher } from '../command/dispatcher';
import type { ArrowKey } from '../engine/picture-resize';

export function installEditingTools(services: CommandServices, dispatcher: CommandDispatcher): void {
  const bar = document.getElementById('moa-edit')!;
  const intro = document.getElementById('moa-intro')!;
  const input = services.getInputHandler;
  function group(name: string) {
    const el = document.createElement('div');
    el.className = 'moa-edit-group';
    el.setAttribute('role', 'group');
    el.setAttribute('aria-label', name);
    bar.append(el);
    return el;
  }
  function button(parent: HTMLElement, label: string, title: string, run: () => void) {
    const el = document.createElement('button');
    el.type = 'button';
    el.textContent = label;
    el.title = title;
    el.setAttribute('aria-label', title);
    el.onmousedown = e => e.preventDefault();
    el.onclick = () => {
      if (input()?.prepareQuickEdit()) run();
      schedule();
    };
    parent.append(el);
    return el;
  }
  const cells = group('표 편집');
  const range = button(cells, '범위 선택', '방향키로 셀 범위 선택 또는 해제', () => input()?.adjustQuickTarget('range'));
  const merge = button(cells, '합치기', '선택한 셀 합치기', () => dispatcher.dispatch('table:cell-merge'));
  const split = button(cells, '나누기', '셀 나누기', () => dispatcher.dispatch('table:cell-split'));
  const picture = group('그림 편집');
  button(picture, '그림 속성', '그림 속성', () => dispatcher.dispatch('insert:picture-props'));
  const directions: [ArrowKey, string, string, string, string][] = [
    ['ArrowLeft', '←', '왼쪽', '너비 줄이기', '−'],
    ['ArrowRight', '→', '오른쪽', '너비 늘리기', '+'],
    ['ArrowUp', '↑', '위', '높이 줄이기', '−'],
    ['ArrowDown', '↓', '아래', '높이 늘리기', '+'],
  ];
  const size = group('크기 조절');
  const moves: HTMLButtonElement[] = [];
  const sizes: HTMLButtonElement[] = [];
  for (const [key, arrow, dir, title, sign] of directions) {
    moves.push(button(picture, arrow, '그림 ' + dir + ' 이동', () => input()?.adjustQuickTarget('move', key)));
    if (sign === '−') {
      const label = document.createElement('span');
      label.textContent = title.slice(0, 2);
      size.append(label);
    }
    sizes.push(button(size, sign, title, () => input()?.adjustQuickTarget('resize', key)));
  }
  const history = group('편집 기록');
  const undo = button(history, '↶', '실행 취소', () => dispatcher.dispatch('edit:undo'));
  const redo = button(history, '↷', '다시 실행', () => dispatcher.dispatch('edit:redo'));
  history.classList.add('moa-edit-history');

  let frame = 0;
  function refresh() {
    frame = 0;
    const ih = input();
    const target = ih?.getQuickEditTarget();
    cells.hidden = target?.kind !== 'cell';
    picture.hidden = target?.kind !== 'picture';
    size.hidden = !target;
    if (target?.kind === 'cell') {
      range.setAttribute('aria-pressed', String(target.selecting));
      merge.disabled = !target.multi || !dispatcher.isEnabled('table:cell-merge');
      split.disabled = !dispatcher.isEnabled('table:cell-split');
    }
    if (target?.kind === 'picture') {
      for (const el of moves) el.disabled = !target.move;
    }
    for (const el of sizes) el.disabled = target?.kind === 'picture' && !target.resize;
    undo.disabled = !ih?.canUndo();
    redo.disabled = !ih?.canRedo();
    if (target || ih?.canUndo() || ih?.canRedo()) intro.hidden = true;
    bar.hidden = !intro.hidden || !ih;
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(refresh);
  }
  for (const event of ['command-state-changed', 'cursor-cell-changed', 'cell-selection-updated',
    'picture-object-selection-changed', 'document-dirty-changed', 'document-mutated',
    'document-changed', 'document-swapped', 'cursor-rect-updated']) services.eventBus.on(event, schedule);
  document.addEventListener('compositionend', schedule);
  document.getElementById('moa-dismiss')!.addEventListener('click', schedule);
  refresh();
}
