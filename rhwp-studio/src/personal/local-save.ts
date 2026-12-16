import type { CommandServices } from '../command/types';
import { exportDocumentWithReportForFormat } from '../command/save-document-format';
import { SAVE_FORMAT_DETAILS } from '../command/save-format';
import { safeFileName, snapshotStillCurrent, type LocalFormat } from './save-policy';

let saving = false;
function modal<T>(title: string, build: (body: HTMLElement, finish: (value: T | null) => void) => void): Promise<T | null> {
  return new Promise(resolve => {
    const dialog = document.createElement('dialog');
    dialog.className = 'moa-dialog';
    dialog.setAttribute('aria-labelledby', 'moa-dialog-title');
    const heading = document.createElement('h2'); heading.id = 'moa-dialog-title'; heading.textContent = title;
    dialog.append(heading);
    const finish = (value: T | null) => { dialog.close(); dialog.remove(); resolve(value); };
    dialog.addEventListener('cancel', e => { e.preventDefault(); finish(null); });
    build(dialog, finish);
    document.body.append(dialog); dialog.showModal();
  });
}
function paragraph(body: HTMLElement, text: string, className = ''): HTMLElement {
  const p = document.createElement('p'); p.textContent = text; p.className = className; body.append(p); return p;
}
function actions(body: HTMLElement, cancel: () => void, accept: () => void, label: string): HTMLButtonElement {
  const row = document.createElement('div'); row.className = 'moa-dialog-actions';
  const no = document.createElement('button'); no.type = 'button'; no.textContent = '취소'; no.onclick = cancel;
  const yes = document.createElement('button'); yes.type = 'button'; yes.className = 'moa-primary'; yes.textContent = label; yes.onclick = accept;
  row.append(no, yes); body.append(row); return yes;
}
export async function saveLocalCopy(services: CommandServices, preferred?: LocalFormat): Promise<'saved'|'cancelled'|'failed'|'unsupported'> {
  if (saving) return 'cancelled';
  if (!services.getContext().hasDocument) return 'unsupported';
  saving = true;
  let revision = 0;
  const unsubs = ['document-mutated', 'document-changed'].map(name => services.eventBus.on(name, () => { revision++; }));
  const generation = services.wasm.documentGeneration;
  try {
    if (services.wasm.requiresPasswordForSave) {
      await modal('암호 문서 저장 안내', (body, finish) => {
        paragraph(body, '첫 버전에서는 암호 문서의 저장을 지원하지 않습니다. 암호가 제거된 사본이 실수로 만들어지지 않도록 저장을 중단했습니다.');
        actions(body, () => finish(false), () => finish(false), '확인');
      });
      return 'unsupported';
    }
    const source = services.wasm.getSourceFormat();
    const choice = await modal<{name: string; format: LocalFormat}>('사본 저장', (body, finish) => {
      paragraph(body, '원본은 그대로 두고 수정한 문서를 다운로드합니다.');
      const form = document.createElement('form'); form.id = 'moa-save-form';
      const nameLabel = document.createElement('label'); nameLabel.textContent = '파일 이름';
      const input = document.createElement('input'); input.id = 'moa-save-name'; input.required = true;
      input.value = services.wasm.fileName.replace(/\.(hwpx?|hml)$/i, ''); input.maxLength = 180; nameLabel.append(input);
      const formatLabel = document.createElement('label'); formatLabel.textContent = '파일 형식';
      const select = document.createElement('select'); select.id = 'moa-save-format';
      for (const [value,text] of [['hwpx','HWPX · 개방형 문서'], ['hwp','HWP · 한글 문서']]) { const option = new Option(text, value); select.add(option); }
      select.value = preferred || (source === 'hwp' ? 'hwp' : 'hwpx');
      formatLabel.append(select); form.append(nameLabel,formatLabel); body.append(form);
      paragraph(body, '복잡한 표·수식·글꼴은 모양이 달라질 수 있습니다. 제출할 문서는 저장본을 다시 열어 확인하세요.', 'moa-note');
      const submit = () => { if (form.reportValidity()) finish({name: input.value, format: select.value as LocalFormat}); };
      form.onsubmit = e => { e.preventDefault(); submit(); };
      actions(body, () => finish(null), submit, '다운로드 준비');
    });
    if (!choice) return 'cancelled';
    if (generation !== services.wasm.documentGeneration) throw new Error('문서가 바뀌었습니다. 현재 문서를 다시 저장해 주세요.');
    const handler = services.getInputHandler();
    handler?.flushDeferredPaginationIfNeeded('moageul-save');
    if (handler?.hasDeferredPaginationPending()) throw new Error('페이지 계산을 마치지 못했습니다. 잠시 후 다시 시도해 주세요.');
    const snapshot = { generation, revision };
    for (;;) {
      const artifact = exportDocumentWithReportForFormat(services.wasm, choice.format);
      const filename = safeFileName(choice.name, choice.format);
      const losses = artifact.contentLoss?.losses || [];
      const {changed, layout} = services.wasm.inspectLocalCopy(artifact.bytes, choice.format);
      const incomplete = losses.length > 0 || changed.length > 0;
      if (incomplete) {
        const accepted = await modal<boolean>('일부 내용을 저장할 수 없습니다', (body, finish) => {
          if (changed.length) paragraph(body, `저장본을 다시 열어 보니 ${changed.join(', ')} 항목이 달라졌습니다.`, 'moa-warning');
          if (losses.length) paragraph(body, `변환 중 ${losses.length}건의 내용 손실이 감지되었습니다. 취소하면 현재 편집 내용을 유지합니다.`, 'moa-warning');
          paragraph(body, '이 사본을 다운로드해도 편집 중인 문서는 저장 완료로 표시되지 않습니다.');
          const list = document.createElement('ul');
          losses.slice(0, 20).forEach(loss => { const li = document.createElement('li'); li.textContent = `${loss.subject === 'binaryData' ? '그림·첨부 데이터' : loss.subject === 'control' ? '문서 개체' : '필드 정보'}: ${loss.path}`; list.append(li); }); body.append(list);
          if (losses.length > 20) paragraph(body, `외 ${losses.length - 20}건`);
          actions(body, () => finish(false), () => finish(true), '손실을 확인하고 계속');
        });
        if (!accepted) return 'cancelled';
      }
      const bytes = new Uint8Array(artifact.bytes);
      const blob = new Blob([bytes], {type: SAVE_FORMAT_DETAILS[choice.format].mimeType});
      const acknowledged = await modal<boolean | 'retry'>('다운로드 준비 완료', (body, finish) => {
        paragraph(body, filename, 'moa-filename');
        if (layout.length) paragraph(body, layout.join(' '), 'moa-warning');
        if (incomplete) paragraph(body, '일부 내용이 달라진 사본입니다. 다운로드 후에도 수정 중 상태를 유지합니다.', 'moa-warning');
        if ((layout.length || incomplete) && source !== choice.format && (source === 'hwp' || source === 'hwpx')) {
          const retry = document.createElement('button');
          retry.type = 'button';
          retry.textContent = `원본 형식(${source.toUpperCase()})으로 다시 준비`;
          retry.onclick = () => finish('retry');
          body.append(retry);
        }
        const message = paragraph(body, '아래 버튼을 눌러 파일을 저장하세요. 브라우저의 다운로드 목록에서 완료 여부를 확인할 수 있습니다.');
        const link = document.createElement('a'); link.className = 'moa-download'; link.textContent = '파일 다운로드'; link.download = filename;
        const url = URL.createObjectURL(blob); link.href = url; body.append(link);
        body.addEventListener('close', () => URL.revokeObjectURL(url), {once:true});
        const confirm = actions(body, () => finish(false), () => finish(true), '다운로드 완료 확인');
        confirm.disabled = true;
        link.onclick = () => { confirm.disabled = false; message.textContent = '다운로드를 요청했습니다. 파일이 저장된 것을 확인한 후 아래 완료 버튼을 눌러 주세요. 취소하면 수정 중 상태가 유지됩니다.'; };
      });
      if (!acknowledged) return 'cancelled';
      if (!snapshotStillCurrent(snapshot, {generation: services.wasm.documentGeneration, revision})) {
        throw new Error('저장 준비 이후 문서가 변경되어 수정 중 상태를 유지합니다. 다시 저장해 주세요.');
      }

      if (acknowledged === 'retry' && (source === 'hwp' || source === 'hwpx')) {
        choice.format = source;
        continue;
      }
      if (incomplete) return 'cancelled';
      services.wasm.fileName = filename;
      services.wasm.currentFileHandle = null;
      services.documentState.markClean('local-copy-confirmed');
      services.refreshDocumentStatus();
      services.eventBus.emit('moa-saved', filename);
      return 'saved';
    }
  } catch (error) {
    await modal('저장하지 못했습니다', (body, finish) => {
      paragraph(body, error instanceof Error ? error.message : String(error));
      paragraph(body, '현재 편집 내용은 그대로 남아 있습니다.');
      actions(body, () => finish(false), () => finish(false), '닫기');
    });
    return 'failed';
  } finally {
    unsubs.forEach(off => off()); saving = false; services.getInputHandler()?.focus();
  }
}
