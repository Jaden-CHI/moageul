import { initialReply, replyInput, replySections, replyTitle, type ReplyContext } from './reply-core';
import { HwpDocument } from '@wasm/rhwp.js';
import type { CommandServices } from '../command/types';
import type { OpenOfficeForm } from './office-tools';
import { fillOfficeForm } from './office-forms';
import { drafts, draftChecks, draftLines, type DraftKind } from './draft-core';
import './draft.css';

export function installDraft(services: CommandServices, openForm: OpenOfficeForm) {
  const dialog = document.querySelector<HTMLDialogElement>('#moa-draft')!;
  const el = (id:string) => document.getElementById('md-'+id)!;
  const button = (id:string) => el(id) as HTMLButtonElement;
  const field = (id:string) => el(id) as HTMLInputElement;
  const notes = el('notes') as HTMLTextAreaElement;
  const title = field('title'), confirm = field('confirm');
  const generate = button('generate'), open = button('open');
  const tabs = dialog.querySelectorAll<HTMLButtonElement>('[data-draft]');
  const output = el('output');
  let kind: DraftKind = 'letter', worker: Worker | undefined, timer = 0;
  let busy = false, loaded = false, replacing = false, version = 0;
  let mode: 'blank'|'generated'|'manual' = 'blank';
  let original = '';
  let bodyEdited=false;
  let reply:ReplyContext|undefined;
  let returnToAnalysis:(()=>void)|undefined;
  const notesLabel=dialog.querySelector<HTMLLabelElement>('label[for="md-notes"]')!;
  const privacy=el('privacy').textContent;
  function replyMode(ctx?:ReplyContext) {
    reply=ctx;
    dialog.toggleAttribute('data-reply',!!ctx);
    el('heading').textContent=ctx?'회신 공문 초안':'AI 초안 작성';
    el('tabs').hidden=button('example').hidden=!!ctx;
    el('attachment-row').hidden=el('origin').hidden=el('evidence').hidden=!ctx;
    el('origin').textContent='';
    el('excerpts').replaceChildren();
    el('privacy').textContent=ctx?'원문 발췌와 메모를 기기에서 처리합니다. 수신처를 확인하세요. 파일을 첨부하거나 발송하지 않습니다.':privacy;
    notesLabel.textContent=ctx?'우리 기관의 답변 메모 · 선택':'작성 메모';
    notes.rows=ctx?3:7;
    notes.maxLength=ctx?800:1600;
  }
  const brief = () => ({kind,title:title.value.trim(),notes:notes.value.trim()});
  const values = () => Array.from(output.querySelectorAll('textarea'), t=>t.value.trim());
  const status = (msg:string) => {el('state').textContent = msg;};
  const initial = '처음 생성할 때 모델 약 1GB를 내려받습니다. WebGPU가 필요합니다.';
  function stopWorker() {
    clearTimeout(timer);
    worker?.terminate();
    worker = undefined;
    loaded = false;
  }
  function update() {
    const hasText = values().some(Boolean);
    const ready = mode!=='blank';
    el('length').textContent = notes.value.length.toLocaleString('ko-KR')+' / '+notes.maxLength.toLocaleString('ko-KR')+'자';
    open.hidden = !ready || busy;
    open.disabled = !title.value.trim() || !hasText || !confirm.checked;
    el('check').hidden = !ready;
    button('manual').hidden = ready || busy;
    button('stop').hidden = !busy;
    generate.hidden = busy;
    generate.classList.toggle('moa-primary',!ready);
    generate.textContent = reply ? (mode==='generated'?'회신 다시 생성':'AI 회신 생성') : mode==='generated' ? '다시 생성' : 'AI 초안 생성';
    button('remove').disabled = busy;
    button('example').disabled = busy;
    for (const tab of tabs) tab.disabled = busy;
    for (const input of dialog.querySelectorAll<HTMLInputElement|HTMLTextAreaElement>('input, textarea')) input.disabled = busy;
    const checks:string[] = !ready || reply ? [] : draftChecks(brief(),values());
    if(reply&&ready){
      if(values().some(t=>!t||t.includes('[확인 필요]'))) checks.push('확인 표시가 남아 있습니다. 답변 메모로 다시 생성하거나 직접 채우세요.');
      if(mode==='manual'&&notes.value.trim()) checks.push('메모는 AI 회신 생성 후 본문에 반영됩니다.');
      if(field('attachment').value.trim()||/붙임|첨부|동봉/.test(values().join(' '))) checks.push('첨부 파일은 별도로 확인하세요.');
    }
    if (mode==='generated') {
      if (original!==JSON.stringify(brief())) checks.unshift(reply?'제목이나 답변 메모가 바뀌었습니다. 본문을 수정하거나 회신을 다시 생성하세요.':'생성 이후 제목 또는 메모가 바뀌었습니다.');
      if (/보류|검토|미정|제안|예정/.test(notes.value)) checks.push('제안이나 검토 중인 내용을 확정된 일로 쓰지 않았는지 확인하세요.');
    }
    if(reply&&ready&&!reply.recipient&&!field('recipient').value.trim()) checks.push('회신을 받을 기관을 입력하세요.');
    if (ready && kind==='letter' && ['office','recipient','issuer'].some(id=>!field(id).value.trim())) {
      checks.push('입력하지 않은 발신·수신 정보는 새 문서에 빈칸 표시로 남습니다.');
    }
    el('warning').textContent = checks.join(' ');
    el('warning').hidden = !checks.length;
  }
  function render(next: typeof mode, content:string[] = []) {
    mode = next;
    bodyEdited=false;
    confirm.checked = false;
    el('caption').textContent = reply ? (next==='generated'?'AI 회신 검토':'회신 서식') : next==='blank' ? '작성할 항목' : next==='manual' ? '직접 작성' : 'AI 초안 검토';
    output.replaceChildren();
    for (const [i,heading] of (reply?replySections:drafts[kind].sections).entries()) {
      const label = document.createElement('label');
      label.textContent = heading;
      if (next==='blank') {
        const number = document.createElement('span');
        number.textContent = String(i+1).padStart(2,'0');
        label.prepend(number);
      } else {
        const input = document.createElement('textarea');
        input.rows = 2;
        input.maxLength = 900;
        input.value = content[i] ?? '';
        input.placeholder = heading + ' 입력';
        input.spellcheck = false;
        input.autocomplete = 'off';
        label.append(input);
      }
      output.append(label);
    }
    for (const area of output.querySelectorAll('textarea')) {
      area.style.height = Math.min(240,Math.max(reply?52:76,area.scrollHeight+3))+'px';
    }
    if (next==='blank') {
      const hint=document.createElement('p');
      hint.textContent = '메모를 바탕으로 항목별 초안을 작성합니다. 내용을 직접 수정하고 확인한 뒤 새 문서로 열 수 있습니다.';
      output.append(hint);
    }
    update();
  }
  function setKind(next:DraftKind) {
    kind = next;
    for(const tab of tabs) tab.setAttribute('aria-pressed',String(tab.dataset.draft===kind));
    title.placeholder = drafts[kind].sampleTitle;
    notes.placeholder = drafts[kind].hint;
    el('letter').hidden = kind!=='letter';
    render('blank');
    status(loaded ? '모델이 준비되었습니다.' : initial);
  }
  function clear() {
    stopWorker();
    busy=false;
    original='';
    returnToAnalysis=undefined;
    replyMode();
    for (const input of dialog.querySelectorAll<HTMLInputElement|HTMLTextAreaElement>('input,textarea')) input.value='';
    for (const details of dialog.querySelectorAll('details')) details.open=false;
    setKind('letter');
  }
  function finish(message:string, terminate=false) {
    if (terminate) stopWorker();
    clearTimeout(timer);
    busy=false;
    update();
    status(message);
  }
  function watch(ms:number) {
    clearTimeout(timer);
    timer = window.setTimeout(()=>finish('응답이 지연되어 중지했습니다. 연결과 기기 메모리를 확인하고 다시 시도하세요.',true),ms);
  }
  function sendBrief() {
    watch(120000);
    status('기기에서 초안을 작성하고 있습니다.');
    if(reply)worker!.postMessage({type:'reply',reply:replyInput(reply,notes.value)});
    else worker!.postMessage({type:'draft',brief:brief()});
  }
  function start(remove=false) {
    if (busy) return;
    busy=true;
    update();
    try {
      if (remove) stopWorker();
      if (loaded) { sendBrief(); return; }
      status(remove ? '모델을 삭제하고 있습니다.' : '모델 준비 중 · 첫 다운로드 약 1GB');
      watch(180000);
      const active = new Worker(new URL('./draft-worker.ts',import.meta.url),{type:'module'});
      worker=active;
      active.onerror = () => {
        if(worker===active) finish('모델을 실행하지 못했습니다. 브라우저를 업데이트하거나 직접 작성하세요.',true);
      };
      active.onmessage = ({data}) => {
        if (worker!==active || !dialog.open) return;
        switch (data.type) {
          case 'load':
            watch(180000);
            status('모델 준비 중 · '+Math.round(data.progress*100)+'%');
            break;
          case 'ready': loaded=true;sendBrief();break;
          case 'writing':
            watch(120000);
            status('초안 작성 중 · '+data.tokens+' 토큰');
            break;
          case 'reply':
            if(!reply)return;
            original=JSON.stringify(brief());
            render('generated',[values()[0]||reply.reference,data.intro,data.answer]);
            finish(data.usedNotes?'AI 답변을 검증하지 못해 메모를 그대로 넣었습니다. 문장을 검토하세요.':
              notes.value.trim()?'우리 기관의 답변과 수치를 대조하세요.':'원문을 바탕으로 회신 항목을 작성했습니다. 답변 메모를 추가할 수 있습니다.');
            el('sheet').scrollIntoView({block:'nearest'});
            break;
          case 'result':
            original=JSON.stringify(brief());
            render('generated',data.values);
            finish('AI가 내용을 잘못 작성할 수 있습니다. 메모와 대조해 수정하세요.');
            el('sheet').scrollIntoView({block:'nearest'});
            break;
          case 'removed': finish('이 브라우저에 보관한 초안 모델을 삭제했습니다.',true);break;
          case 'error':
            if(reply && data.stage==='reply'){
              finish('원문으로 회신을 구성하지 못했습니다. 답변 메모를 입력하거나 서식을 직접 수정하세요.',true);
              break;
            }
            finish(data.stage==='load' ? '모델을 준비하지 못했습니다. 인터넷 연결, 저장 공간, WebGPU 지원을 확인하세요. 직접 작성도 가능합니다.' :
              data.stage==='remove' ? '모델 삭제에 실패했습니다. 브라우저의 사이트 데이터를 확인하세요.' :
              '초안을 완성하지 못했습니다. 메모를 줄이거나 구체적으로 정리해 다시 시도하세요.',true);
        }
      };
      active.postMessage({type:remove?'remove':'load'});
    } catch {
      finish('브라우저가 초안 모델을 실행하지 못했습니다. 직접 작성할 수 있습니다.',true);
    }
  }
  for (const tab of tabs) tab.onclick=()=>{
    if (tab.dataset.draft===kind || busy) return;
    if (values().some(Boolean) && !window.confirm('문서 유형을 변경하면 오른쪽 초안이 지워집니다. 계속할까요?')) return;
    setKind(tab.dataset.draft as DraftKind);
  };
  button('example').onclick=()=>{
    if ((title.value || notes.value || values().some(Boolean)) && !window.confirm('제목, 메모와 초안을 예시로 바꿀까요?')) return;
    title.value=drafts[kind].sampleTitle;
    notes.value=drafts[kind].sample;
    setKind(kind);
  };
  dialog.oninput = e=>{
    if (output.contains(e.target as Node))bodyEdited=true;
    if (e.target!==confirm) confirm.checked=false;
    update();
  };
  button('manual').onclick=()=>{
    render('manual');
    status('AI를 사용하지 않고 직접 작성합니다.');
    output.querySelector('textarea')?.focus();
  };
  button('stop').onclick=()=>{++version;finish('작업을 중지했습니다. 입력 내용은 유지됩니다.',true);};
  button('remove').onclick=()=>{
    if (window.confirm('이 브라우저의 초안 모델을 삭제할까요? 다음 생성 시 다시 내려받습니다.')) start(true);
  };
  async function generateDraft(automatic=false){
    if (busy) return;
    if (!title.value.trim()) {status('문서 제목을 입력하세요.');title.focus();return;}
    if (!reply&&!notes.value.trim()) {status('메모에 작성할 내용을 입력하세요.');notes.focus();return;}
    if (!automatic && (!reply||bodyEdited) && values().some(Boolean) && !window.confirm('생성에 성공하면 현재 초안을 교체합니다. 계속할까요?')) return;
    const turn=++version;
    if(reply){
      busy=true;
      update();
      status('기기의 WebGPU 지원을 확인하고 있습니다.');
    }
    const gpu=navigator.gpu;
    const adapter=await Promise.resolve().then(()=>gpu?.requestAdapter()).catch(()=>null);
    if (!dialog.open || turn!==version) return;
    if(reply) {busy=false;update();}
    else if(busy)return;
    if (!adapter?.features.has('shader-f16')) {
      if(reply){status('WebGPU를 사용할 수 없어 기본 회신 서식을 열었습니다. 본문을 직접 수정하세요.');return;}
      status('이 환경에서는 WebGPU 16비트 연산을 사용할 수 없습니다. 직접 작성을 선택하세요.');
      return;
    }
    start();
  }
  generate.onclick=()=>void generateDraft();
  open.onclick=async()=>{
    if (busy || replacing || open.disabled || !confirm.checked) return;
    const before=services.wasm.documentGeneration;
    const data=brief();
    const meta={attachment:reply?field('attachment').value.trim():'',office:field('office').value.trim(),date:field('date').value.trim(),
      author:field('author').value.trim(),recipient:field('recipient').value.trim(),issuer:field('issuer').value.trim()};
    replacing=true;
    try {
      const doc=HwpDocument.createEmpty();
      let bytes:Uint8Array;
      try {fillOfficeForm(doc,draftLines(data,meta,values()));bytes=doc.exportHwp();}
      finally {doc.free();}
      stopWorker();
      dialog.close();
      await openForm(bytes,data.title.replace(/[\\/:*?"<>|]/g,'_')+' 초안.hwp');
      if (services.wasm.documentGeneration===before) {
        dialog.showModal();
        status('문서 열기를 취소했습니다. 작성한 내용은 유지됩니다.');
      } else clear();
    } catch {
      if (!dialog.open) dialog.showModal();
      status('문서를 열지 못했습니다. 초안을 확인하고 다시 시도하세요.');
    } finally {replacing=false;}
  };
  function close() {
    if ((title.value || notes.value || values().some(Boolean) || busy) && !window.confirm('초안 창을 닫으면 입력과 생성 내용이 지워집니다. 닫을까요?')) return;
    const back=returnToAnalysis;
    ++version;clear();dialog.close();
    if(back)back();else services.getInputHandler()?.focus();
  }
  button('close').onclick=close;
  dialog.oncancel=e=>{e.preventDefault();close();};
  dialog.onkeydown=e=>e.stopPropagation();
  function show() {
    if (replacing || dialog.open) return;
    document.querySelector<HTMLDialogElement>('#moa-writing[open], #moa-office[open]')?.close();
    clear();dialog.showModal();dialog.scrollTop=0;title.focus();
  }
  button('office-open').onclick=show;
  document.getElementById('moa-draft-open')!.onclick=show;
  services.eventBus.on('document-swapped',()=>{if(dialog.open){++version;clear();dialog.close();}});
  return (ctx:ReplyContext,range:string,back:()=>void)=>{
    if (replacing || dialog.open)return;
    clear();
    replyMode(ctx);
    returnToAnalysis=back;
    el('origin').textContent='수신 공문  ·  '+(services.wasm.fileName||'새 문서')+'  ·  '+range;
    title.value=replyTitle(ctx);
    notes.placeholder='예시  참여 희망자 12명. 보호자 동의서는 취합 중.\n메모를 적고 회신을 다시 생성하세요.';
    field('recipient').value=ctx.recipient;
    for(const p of ctx.evidence){
      const row=document.createElement('div');
      const label=document.createElement('small');
      label.textContent=p.page+'쪽'+(p.table?' · 표':'');
      row.append(label,p.text);
      el('excerpts').append(row);
    }
    (el('meta') as HTMLDetailsElement).open=true;
    dialog.showModal();
    render('manual',initialReply(ctx));
    dialog.scrollTop=0;
    void generateDraft(true);
  };
}
