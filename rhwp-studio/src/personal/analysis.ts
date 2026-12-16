import { replyContext, type ReplyContext } from './reply-core';
import type { CommandServices } from '../command/types';
import { analyze, groups, readPage, type Analysis, type Passage } from './analysis-core';
import { maskedText } from './writing-review';
import './analysis.css';

const limit=300, batch=8;
const pause=()=>new Promise<void>(resolve=>setTimeout(resolve,0));
const intro='선택한 범위의 주요 원문을 기기에서 요약합니다. 처음 생성할 때 초안 작성과 같은 모델 약 1GB를 내려받습니다.';
export function installAnalysis(services:CommandServices,showReply:(ctx:ReplyContext,range:string,back:()=>void)=>void) {
  const {wasm,getInputHandler,eventBus}=services;
  const dialog=document.querySelector<HTMLDialogElement>('#moa-analysis')!;
  const el=(id:string)=>document.getElementById('ma-'+id)!;
  const btn=(id:string)=>el(id) as HTMLButtonElement;
  const first=el('start') as HTMLInputElement, last=el('end') as HTMLInputElement;
  const results=el('results'), list=el('list'), message=el('message'), status=el('status');
  let source:ReplyContext|undefined;
  let analysis:Analysis|undefined, range='', summary='', tab=0, count=batch, revision=0;
  let worker:Worker|undefined, timeout=0, busy=false;
  const rangeKey=()=>[wasm.documentGeneration,wasm.pageCount,first.value,last.value].join('/');
  function stop() {
    clearTimeout(timeout);
    worker?.terminate();
    worker=undefined;
    busy=false;
    btn('generate').hidden=false;
    btn('stop').hidden=true;
    first.disabled=last.disabled=btn('reply').disabled=btn('read').disabled=false;
  }
  function clearResults() {
    revision++;
    stop();
    summary=range='';
    btn('generate').textContent='AI 요약 생성';
    el('deadline').hidden=true;
    el('deadline').replaceChildren();
    source=undefined;
    analysis=undefined;
    results.hidden=true;
    el('text').textContent=status.textContent=message.textContent='';
    el('input').replaceChildren();
    list.replaceChildren();
    el('tabs').replaceChildren();
    (el('evidence') as HTMLDetailsElement).open=false;
  }
  function close() {
    revision++;
    if (busy) status.textContent='요약을 중지했습니다.';
    stop();
    dialog.close();
    getInputHandler()?.focus();
  }
  function row(p:Passage) {
    const line=document.createElement('div');
    line.className='ma-line';
    const page=document.createElement('button');
    page.textContent=p.page+'쪽'+(p.table?' · 표':'');
    page.title=p.page+'쪽 원문으로 이동';
    page.onclick=()=>{
      if (!analysis || rangeKey()!==range) return;
      if (!services.gotoPage(p.page-1)) {message.textContent='원문 쪽으로 이동하지 못했습니다.';return;}
      close();
    };
    const text=document.createElement('span');
    text.textContent=p.text;
    line.append(page,text);
    return line;
  }
  function renderList() {
    if(!analysis)return;
    el('tabs').querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===tab)));
    const rows=analysis.buckets[tab];
    list.replaceChildren(...rows.slice(0,count).map(row));
    if (count===batch) list.scrollTop=0;
    if(!rows.length) list.textContent='이 범위에서 '+groups[tab]+' 후보를 찾지 못했습니다. 원문을 확인하세요.';
    btn('more').hidden=count>=rows.length;
    btn('more').textContent='더 보기 · '+Math.min(count,rows.length)+' / '+rows.length;
  }
  btn('more').onclick=()=>{count+=batch;renderList();};
  function render(data:Analysis) {
    analysis=data;
    range=rangeKey();
    tab=0;
    count=batch;
    results.hidden=false;
    message.textContent='';
    status.textContent=intro;
    el('evidence-name').textContent='원문 '+data.lines.toLocaleString('ko-KR')+'개 중 AI 입력 '+data.sources.length+'개 · 감지한 연락처와 식별번호 가림';
    el('input').replaceChildren(...data.sources.map(row));
    el('tabs').replaceChildren();
    for (const [i,group] of groups.entries()) {
      const button=document.createElement('button');
      button.dataset.category=String(i);
      button.textContent=group+' '+data.buckets[i].length;
      button.onclick=()=>{tab=i;count=batch;renderList();};
      el('tabs').append(button);
    }
    renderList();
  }
  async function scan() {
    clearResults();
    const id=revision;
    const start=first.valueAsNumber,end=last.valueAsNumber;
    if(!Number.isInteger(start)||!Number.isInteger(end)||start<1||end<start||end>wasm.pageCount||end-start>=limit){
      message.textContent='문서 안에서 시작 쪽과 마지막 쪽을 순서대로 지정하세요. 한 번에 최대 '+limit+'쪽까지 분석합니다.';
      return;
    }
    const lines:Passage[]=[];
    const generation=wasm.documentGeneration;
    try {
      for(let page=start;page<=end;page++){
        if ((page-start)%6===0) {
          message.textContent='원문 읽는 중 · '+page+' / '+end+'쪽';
          await pause();
        }
        if (!dialog.open || revision!==id || generation!==wasm.documentGeneration) return;
        const doc=wasm.borrowDocumentHandle();
        if(!doc) throw Error();
        lines.push(...readPage(doc,page));
      }
      if (!lines.length) {
        message.textContent='이 범위에서 읽을 수 있는 글자가 없습니다. 그림 속 글자와 스캔 이미지는 분석하지 않습니다.';
        return;
      }
      const data=analyze(lines);
      source=replyContext(lines,data);
      render(data);
    } catch {
      if (id===revision)message.textContent='원문을 읽지 못했습니다. 쪽 범위를 줄여 다시 분석하세요.';
    }
  }
  function failed(text:string) {
    stop();
    status.textContent=text;
  }
  function watch() {
    clearTimeout(timeout);
    timeout=window.setTimeout(()=>failed('응답이 지연되어 중지했습니다. 원문 후보를 확인하거나 다시 시도하세요.'),180000);
  }
  btn('generate').onclick=async()=>{
    if (!analysis||busy||range!==rangeKey())return;
    const id=++revision;
    busy=true;
    btn('generate').hidden=true;
    btn('stop').hidden=false;
    first.disabled=last.disabled=btn('reply').disabled=btn('read').disabled=true;
    status.textContent='기기의 WebGPU 지원을 확인하고 있습니다.';
    watch();
    try {
      const adapter=await navigator.gpu?.requestAdapter();
      if(id!==revision||!busy)return;
      if(!adapter?.features.has('shader-f16')){
        failed('WebGPU 16비트 연산을 사용할 수 없습니다. 아래 원문 후보는 계속 볼 수 있습니다.');
        return;
      }
      const active=new Worker(new URL('./draft-worker.ts',import.meta.url),{type:'module'});
      worker=active;
      status.textContent='모델 준비 중 · 첫 다운로드 약 1GB';
      active.onerror=()=>{if(active===worker)failed('모델을 불러오지 못했습니다. 아래 원문 후보를 확인하세요.');};
      active.onmessage=({data})=>{
        if(active!==worker||id!==revision||!analysis||!dialog.open)return;
        watch();
        switch(data.type){
          case 'load': status.textContent='모델 준비 중 · '+Math.round(data.progress*100)+'%';break;
          case 'ready':
            status.textContent='발췌문을 기기에서 요약하고 있습니다.';
            active.postMessage({type:'summary',excerpts:analysis.sources.map(p=>p.text)});
            break;
          case 'writing':status.textContent='요약 중 · '+data.tokens+' 토큰';break;
          case 'summary':
            stop();
            summary=maskedText(data.value);
            el('text').textContent=summary;
            const deadlines=analysis.buckets[2];
            if (deadlines.length) {
              const label=document.createElement('strong');
              label.textContent=deadlines.length===1 ? '기한 원문' : '기한 후보 '+deadlines.length+'건 중 첫 번째';
              el('deadline').replaceChildren(label,row(deadlines[0]));
              el('deadline').hidden=false;
            }
            status.textContent='주요 발췌문을 바탕으로 생성했습니다. 날짜와 요청 내용은 원문과 대조하세요.';
            btn('generate').textContent='다시 요약';
            el('evidence-name').textContent='원문 '+analysis.lines.toLocaleString('ko-KR')+'개 중 요약에 사용한 발췌문 '+analysis.sources.length+'개';
            break;
          case 'error':
            failed(data.reason==='number'?'원문에서 확인되지 않는 숫자가 있어 새 요약을 표시하지 않았습니다.':
              data.stage==='load'?'모델을 준비하지 못했습니다. 연결과 저장 공간을 확인하세요.':
                '요약을 완성하지 못했습니다. 쪽 범위를 줄여 다시 시도하세요.');
        }
      };
      active.postMessage({type:'load'});
    } catch { if(id===revision)failed('이 브라우저에서는 AI 요약을 시작하지 못했습니다. 아래 원문 후보를 확인하세요.'); }
  };
  btn('stop').onclick=()=>{revision++;failed('AI 요약을 중지했습니다.');};
  btn('reply').onclick=()=>{
    if(!source||busy||!analysis||rangeKey()!==range)return;
    const selected=first.value===last.value?first.value:first.value+'–'+last.value;
    dialog.close();
    showReply(source,selected+'쪽',()=>{
      if(analysis && rangeKey()===range && !dialog.open){
        dialog.showModal();
        btn('reply').focus();
      }
    });
  };
  btn('copy').onclick=async()=>{
    if(!analysis||rangeKey()!==range)return;
    const blocks=analysis.buckets.map((b,i)=>[groups[i],...(b.length ?
      b.map(p=>'['+p.page+'쪽] '+maskedText(p.text)) : ['후보를 찾지 못했습니다. 원문 확인 필요'])].join('\n'));
    if (summary)blocks.unshift('AI 요약\n'+summary);
    try{
      await navigator.clipboard.writeText(blocks.join('\n\n'));
      message.textContent='분석 결과를 복사했습니다. 감지된 연락처·식별번호는 가렸습니다.';
    }catch{message.textContent='복사할 수 없습니다. 브라우저의 클립보드 권한을 확인하세요.';}
  };
  el('range').oninput=()=>{clearResults();message.textContent='분석을 눌러 지정한 범위를 읽으세요.';};
  el('range').onsubmit=e=>{e.preventDefault();void scan();};
  btn('close').onclick=close;
  dialog.onkeydown=e=>e.stopPropagation();
  dialog.oncancel=e=>{e.preventDefault();close();};
  document.getElementById('moa-analysis-open')!.onclick=()=>{
    document.querySelector<HTMLDialogElement>('#moa-writing[open]')?.close();
    getInputHandler()?.flushDeferredPaginationIfNeeded();
    const pages=wasm.pageCount;
    el('name').textContent=wasm.fileName||'새 문서';
    el('total').textContent='전체 '+pages+'쪽';
    first.max=last.max=String(pages);
    if(!analysis||range!==rangeKey()){clearResults();first.value='1';last.value=String(Math.min(pages,limit));}
    dialog.showModal();
    dialog.scrollTop=0;
    btn('close').focus();
    if(!analysis)void scan();
  };
  for(const event of ['document-mutated','document-changed','history-jumped','document-swapped']){
    eventBus.on(event,()=>{
      if(!analysis&&!dialog.open)return;
      clearResults();
      if(dialog.open)dialog.close();
    });
  }
}
