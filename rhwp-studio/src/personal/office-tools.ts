import { HwpDocument } from '@wasm/rhwp.js';
import type { CommandServices } from '../command/types';
import type { CommandDispatcher } from '../command/dispatcher';
import { showToast } from '../ui/toast';
import { forms, officeLines, fillOfficeForm, numberingKinds, numberingSpec, type FormKind, type NumberingKind } from './office-forms';

export type OpenOfficeForm = (bytes: Uint8Array, name: string) => Promise<void>;

export function installOfficeTools(services: CommandServices, dispatcher: CommandDispatcher, openForm: OpenOfficeForm) {
  const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
  const field = (id: string) => el<HTMLInputElement>('office-' + id);
  const dialog = el<HTMLDialogElement>('moa-office');
  const opener = el<HTMLButtonElement>('moa-office-open');
  const kind = el<HTMLSelectElement>('office-kind');
  const style = el<HTMLSelectElement>('office-style');
  const list = el<HTMLSelectElement>('office-list');
  const level = el<HTMLSelectElement>('office-level');
  const message = el('office-message');
  const {wasm,getInputHandler} = services;
  let generation = -1;
  let busy = false;

  function feedback(text = '') {
    message.textContent = text;
    message.hidden = !text;
  }
  function context() {
    const ih = getInputHandler();
    if (!ih || generation !== wasm.documentGeneration) throw new Error('문서가 변경되었습니다. 다시 열어 주세요.');
    if (!ih.canFormatOfficeParagraphs()) throw new Error('본문이나 일반 표 셀에 커서를 놓고 사용하세요.');
    return ih;
  }
  function run(fn: () => void) {
    try { feedback(); fn(); }
    catch (e) { feedback(e instanceof Error ? e.message : '작업을 마치지 못했습니다.'); }
  }
  function finish() {
    dialog.close();
    getInputHandler()?.focus();
  }
  function lines() {
    return officeLines({kind:kind.value as FormKind,title:field('title').value,office:field('name').value,
      owner:field('owner').value,date:field('date').value,recipient:field('recipient').value,issuer:field('issuer').value});
  }
  function preview() {
    const sheet = el('office-preview');
    sheet.replaceChildren();
    let main = 0, child = 0;
    for (const line of lines()) {
      const p = document.createElement('div');
      p.dataset.role = line.role;
      let prefix = '';
      if (line.level === 0) { child = 0; prefix = ++main + '. '; }
      if (line.level === 1) { prefix = '    ' + '가나다'[child++] + '. '; }
      p.textContent = prefix + line.text;
      sheet.append(p);
    }
  }
  for (const [key, [name]] of Object.entries(forms)) kind.add(new Option(name,key));
  kind.onchange = () => {
    field('title').placeholder = forms[kind.value as FormKind][1];
    el('office-recipient-row').hidden = kind.value !== 'letter';
    preview();
  };
  field('title').placeholder = forms.letter[1];
  el('office-forms').oninput = preview;
  el('office-forms').onsubmit = async event => {
    event.preventDefault();
    if (busy || generation !== wasm.documentGeneration) return;
    busy = true;
    try {
      const doc = HwpDocument.createEmpty();
      let bytes: Uint8Array;
      try {
        fillOfficeForm(doc,lines());
        bytes = doc.exportHwp();
      } finally { doc.free(); }
      const title = field('title').value.trim() || forms[kind.value as FormKind][1];
      const name = title.replace(/[\\/:*?"<>|]/g, '_') + '.hwp';
      finish();
      await openForm(bytes, name);
      if (generation !== wasm.documentGeneration) {
        el<HTMLFormElement>('office-forms').reset();
        field('title').placeholder = forms.letter[1];
        el('office-recipient-row').hidden = false;
        el('office-preview').replaceChildren();
      }
    } catch {
      if (dialog.open) feedback('서식을 만들지 못했습니다. 입력 내용을 확인해 주세요.');
      else showToast({message:'서식 문서를 열지 못했습니다.'});
    } finally { busy = false; }
  };

  function sample() {
    if (style.selectedIndex < 0) return;
    const {charProps:c,paraProps:p} = wasm.getStyleDetail(Number(style.value));
    const box = el('office-sample');
    const size = (c.fontSize ?? 1000)/100;
    box.textContent = [style.selectedOptions[0].text, c.fontFamily, size+'pt', c.bold ? '굵게':'', c.italic ? '기울임':''].filter(Boolean).join(' · ');
    box.style.fontWeight = c.bold ? '700' : '400';
    box.style.fontStyle = c.italic ? 'italic' : 'normal';
    box.style.textAlign = p.alignment ?? 'left';
    box.style.fontSize = Math.min(22,Math.max(12,size*4/3))+'px';
  }
  function styles(selected = getInputHandler()?.getCurrentStyleId()) {
    style.replaceChildren();
    for (const s of wasm.getStyleList()) if (s.type === 0) style.add(new Option(s.name,String(s.id)));
    style.value = String(selected);
    if (style.selectedIndex < 0) style.selectedIndex = 0;
    sample();
  }
  style.onchange = () => run(sample);
  el('office-manage').onclick = () => run(() => {
    context(); finish(); dispatcher.dispatch('format:style-dialog');
  });
  el('office-styles').onsubmit = event => {
    event.preventDefault();
    if (document.activeElement === field('style-name')) { el('office-save-style').click(); return; }
    run(() => {
      const ih = context();
      if (style.selectedIndex < 0) throw new Error('적용할 스타일을 선택하세요.');
      ih.applyStyle(Number(style.value));
      finish();
    });
  };
  el('office-save-style').onclick = () => run(() => {
    const ih = context();
    const name = field('style-name').value.trim();
    if (!name) throw new Error('새 스타일 이름을 입력하세요.');
    if (wasm.getStyleList().some(s => s.name.trim() === name)) throw new Error('같은 이름의 스타일이 있습니다.');
    const baseParaShapeId = ih.getParaProperties().paraShapeId;
    const baseCharShapeId = ih.getCharProperties().charShapeId;
    if (baseParaShapeId == null || baseCharShapeId == null) throw new Error('모양을 읽을 수 없습니다. 문단 안을 클릭해 주세요.');
    let id = -1;
    ih.executeOperation({kind:'snapshot', operationType:'createStyle', operation: bridge => {
      id = bridge.createStyle(JSON.stringify({name,type:0,englishName:'',nextStyleId:0,baseParaShapeId,baseCharShapeId}));
      if (id < 0) throw new Error('스타일을 저장할 수 없습니다.');
      return ih.getCursorPosition();
    }});
    if (id < 0) throw new Error('스타일을 저장할 수 없습니다.');
    services.eventBus.emit('styles-changed', ih.getCurrentStyleId());
    styles(id);
    field('style-name').value = '';
    feedback('이 문서에 저장했습니다. 다른 문단에서도 선택할 수 있습니다.');
  });

  function listOptions() {
    list.replaceChildren();
    for (const [key,label] of Object.entries(numberingKinds)) list.add(new Option(label,key));
    const props = getInputHandler()?.getParaProperties();
    const id = props?.headType === 'Number' ? props.numberingId : 0;
    if (id) {
      list.add(new Option('현재 번호 이어서 사용', 'continue'),0);
      list.value = 'continue';
    }
    level.value = String(id ? props?.paraLevel ?? 0 : 0);
    field('start').value = '1';
    field('start').disabled = !!id;
  }
  list.onchange = () => { field('start').disabled = list.value === 'continue'; };
  for (let i=1;i<=7;i++) level.add(new Option(i+'단계',String(i-1)));
  el('office-lists').onsubmit = event => {
    event.preventDefault();
    run(() => {
      const ih = context();
      if (list.value === 'continue') {
        const id = ih.getParaProperties().numberingId;
        if (!id) throw new Error('이어 쓸 문단 번호가 없습니다.');
        ih.setOfficeNumbering(null,Number(level.value),id);
      } else {
        ih.setOfficeNumbering(numberingSpec(list.value as NumberingKind,field('start').valueAsNumber),Number(level.value));
      }
      finish();
    });
  };
  el('office-clear-list').onclick = () => run(() => { context().setOfficeNumbering(null,0); finish(); });

  const tabs = dialog.querySelectorAll<HTMLButtonElement>('[data-office]');
  function select(page: string) {
    if (page === 'find') { finish(); dispatcher.dispatch('edit:find-replace'); return; }
    feedback();
    for (const tab of tabs) tab.setAttribute('aria-pressed',String(tab.dataset.office === page));
    for (const form of dialog.querySelectorAll('form')) form.hidden = form.id !== 'office-'+page;
    if (page === 'styles') styles();
    if (page === 'lists') listOptions();
    if (page === 'forms') preview();
    else context();
  }
  for (const tab of tabs) tab.onclick = () => run(() => select(tab.dataset.office!));
  el('office-close').onclick = finish;
  dialog.onkeydown = e => e.stopPropagation();
  dialog.oncancel = event => { event.preventDefault(); finish(); };
  services.eventBus.on('document-swapped', () => { if (dialog.open) dialog.close(); });
  opener.disabled = false;
  opener.onclick = () => {
    if (busy || dialog.open) return;
    generation = wasm.documentGeneration;
    const now = new Date();
    if (!field('date').value) field('date').value = [now.getFullYear(),now.getMonth()+1,now.getDate()].join('. ')+'.';
    select('forms');
    dialog.showModal();
  };
}
