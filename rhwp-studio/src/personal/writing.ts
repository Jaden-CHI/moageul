import type { CommandServices } from '../command/types';
import { showToast } from '../ui/toast';
import { review, personal, type Change } from './writing-review';
import { writingTarget, applyWriting } from './writing-target';
import './writing.css';

const automatic = (c: Change) => c.kind !== personal && c.kind !== '요일 확인';
const example = '금일 회의에 와 주세요. 몇일 전 안내한 신청서를 사전에 미리 보내 주세요.';
export function installWriting(services: CommandServices) {
  const dialog = document.querySelector<HTMLDialogElement>('#moa-writing')!;
  const open = document.querySelector<HTMLButtonElement>('#moa-writing-open')!;
  const el = (id: string) => dialog.querySelector<HTMLElement>('#mw-' + id)!;
  const button = (id: string) => el(id) as HTMLButtonElement;
  const list = el('options'), preview = el('preview'), apply = button('apply');
  let target: ReturnType<typeof writingTarget> | undefined;
  let choices: {change: Change; box: HTMLInputElement}[] = [];
  let source = '';

  function reset() {
    target = undefined;
    source = '';
    choices = [];
    list.replaceChildren();
    preview.replaceChildren();
    el('scope').textContent = '';
    el('sensitive').hidden = el('alert').hidden = true;
    el('review').hidden = apply.hidden = false;
    apply.disabled = true;
  }
  function fail(message: string) {
    el('alert').textContent = message;
    el('alert').hidden = false;
    el('review').hidden = apply.hidden = true;
  }
  function update() {
    const picked = choices.filter(c => c.box.checked);
    const language = choices.filter(c => automatic(c.change));
    button('toggle').hidden = !language.length;
    button('toggle').textContent = language.every(c => c.box.checked) ? '교정 선택 해제' : '교정 모두 선택';
    el('count').textContent = choices.length ? '제안 ' + choices.length + '건 · 선택 ' + picked.length + '건' :
      '이 범위에서 제안을 찾지 못했습니다.';
    apply.disabled = !target || !picked.length;
    apply.textContent = picked.length ? picked.length + '건 적용' : '선택 적용';
    preview.replaceChildren();
    let offset = 0;
    for (const {change:c,box} of choices) {
      preview.append(source.slice(offset,c.start));
      const part = document.createElement(box.checked ? 'mark' : 'span');
      part.textContent = box.checked ? c.to : c.kind === personal ? '••••' : source.slice(c.start,c.end);
      preview.append(part);
      offset = c.end;
    }
    preview.append(source.slice(offset));
  }
  function render(changes: Change[]) {
    const privateCount = changes.filter(c=>c.kind===personal).length;
    el('sensitive').hidden = !privateCount;
    el('sensitive').textContent = '개인정보 의심 ' + privateCount +
      '건 · ••••는 화면에서만 가렸습니다. 해당 항목을 선택하면 문서의 값도 대괄호 안의 명칭으로 바뀝니다.';
    for (const change of changes) {
      const {kind,why,start,end,to} = change;
      const row = document.createElement('label');
      row.dataset.kind = kind;
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.checked = automatic(change);
      box.onchange = update;
      const tag = document.createElement('span');
      tag.textContent = kind;
      const detail = document.createElement('span');
      const original = document.createElement('span');
      original.textContent = kind === personal ? '••••' : source.slice(start,end);
      const next = document.createElement('b');
      next.textContent = to;
      const note = document.createElement('small');
      note.textContent = kind === personal ? why + ' 의심 · 선택 시 원문을 가립니다.' : why;
      detail.append(original,' → ',next,note);
      row.append(box,tag,detail);
      choices.push({change,box});
      list.append(row);
    }
    update();
  }
  button('toggle').onclick = () => {
    const language = choices.filter(c=>automatic(c.change));
    const value = !language.every(c=>c.box.checked);
    for (const {box} of language) box.checked = value;
    update();
  };
  open.disabled = false;
  open.onmousedown = e=>e.preventDefault();
  open.onclick = () => {
    reset();
    try {
      if (!services.getInputHandler()?.prepareQuickEdit()) throw Error('문서에서 검토할 글을 선택하세요.');
      target = writingTarget(services);
      source = target.value;
      if (!source.trim()) {
        target = undefined;
        source = example;
        el('scope').textContent = '사용 예시 · 문서에 글을 입력한 뒤 AI 편집을 열어 보세요.';
        apply.hidden = true;
      } else {
        el('scope').textContent = target.label + ' · ' + Array.from(source).length + '자';
      }
      render(review(source));
    } catch (error) {
      fail(error instanceof Error && /[가-힣]/.test(error.message) ? error.message : '검토할 범위를 확인할 수 없습니다.');
    }
    dialog.showModal();
    dialog.scrollTop = 0;
  };
  apply.onclick = () => {
    const selected = choices.filter(c=>c.box.checked).map(c=>c.change);
    if (!target || !selected.length) return;
    try {
      if (!applyWriting(services,target,selected)) {
        fail('문서 또는 선택 범위가 바뀌었습니다. 창을 닫고 다시 검토하세요.');
        return;
      }
      dialog.close();
      showToast({message:selected.length + '건을 적용했습니다.',durationMs:3000});
    } catch {
      fail('편집 결과를 확인하지 못했습니다. 창을 닫고 원문을 확인하세요.');
    }
  };
  button('close').onclick = () => dialog.close();
  dialog.onkeydown = e=>e.stopPropagation();
  dialog.onclose = () => {reset();services.getInputHandler()?.focus();};
  services.eventBus.on('document-swapped',()=>{if(dialog.open)dialog.close();});
}
