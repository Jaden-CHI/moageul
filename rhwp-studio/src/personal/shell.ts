import { installAnalysis } from './analysis';
import { installDraft } from './draft';
import { installWriting } from './writing';
import { installOfficeTools, type OpenOfficeForm } from './office-tools';
import { installEditingTools } from './editing-tools';
import { installPwa } from './pwa';
import type { CommandServices } from '../command/types';
import type { CommandDispatcher } from '../command/dispatcher';
import './style.css';
export function installPersonalShell(services: CommandServices, dispatcher: CommandDispatcher, openForm: OpenOfficeForm): void {
  const title = document.getElementById('moa-document-name')!;
  const state = document.getElementById('moa-document-state')!;
  const intro = document.getElementById('moa-intro')!;
  let savedName = '';
  let recovery = '';
  const update = () => {
    title.textContent = services.wasm.fileName || '새 문서';
    title.title = title.textContent;
    const dirty = services.documentState.isDirty();
    state.textContent = dirty ? '저장하지 않은 변경' + recovery : savedName === services.wasm.fileName ? '사본 저장 확인됨' : '편집 준비 완료';
    if (dirty) intro.hidden = true;
    state.dataset.dirty = String(dirty);
  };
  const previous = services.wasm.onFileNameChanged;
  services.wasm.onFileNameChanged = name => { previous?.(name); update(); };
  services.eventBus.on('document-dirty-changed', () => { recovery = ''; update(); });
  services.eventBus.on('moa-recovery-status', status => {
    const time = new Date().toTimeString().slice(0, 5);
    recovery = status === 'saved' ? ' · 최근 복구본 ' + time
      : status === 'saving' ? ' · 복구본 저장 중'
      : status === 'blocked' ? ' · 복구본 저장 제한' : ' · 복구본 저장 실패';
    update();
  });
  services.eventBus.on('moa-saved', name => { savedName = String(name); update(); });
  document.querySelectorAll<HTMLButtonElement>('[data-moa-command]').forEach(button => {
    button.disabled = false;
    button.onmousedown = event => event.preventDefault();
    button.onclick = () => dispatcher.dispatch(button.dataset.moaCommand!);
  });
  services.eventBus.on('document-swapped', () => { savedName = ''; intro.hidden = true; update(); });
  document.getElementById('moa-dismiss')!.onclick = () => {
    intro.hidden = true;
    services.getInputHandler()?.focus();
  };
  const help = document.getElementById('moa-help-dialog') as HTMLDialogElement;
  document.getElementById('moa-help')!.onclick = () => help.showModal();
  document.getElementById('moa-help-close')!.onclick = () => help.close();
  help.addEventListener('close', () => services.getInputHandler()?.focus());
  installEditingTools(services, dispatcher);
  installWriting(services);
  const showReply=installDraft(services,openForm);
  installAnalysis(services,showReply);
  installOfficeTools(services, dispatcher, openForm);
  installPwa();
  document.documentElement.dataset.moaReady = 'true';
  update();
}
