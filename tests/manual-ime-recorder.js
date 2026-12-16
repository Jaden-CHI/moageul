// Records only this test page's editor events. No network upload or persistence.
const records=[];
const panel=document.createElement('aside');panel.id='moa-ime-check';
panel.style.cssText='position:fixed;z-index:100000;bottom:28px;right:16px;width:min(430px,90vw);padding:16px;background:#fff;color:#153e35;border:2px solid #167b65;border-radius:12px;box-shadow:0 4px 24px #0003;font:14px/1.5 system-ui;max-height:40vh;overflow:auto';
panel.innerHTML=`<strong>실제 키보드 한글 입력 점검</strong>
<p>본문을 클릭하고 한국어 두벌식으로 직접 입력하세요.<br><b>한글 값 → Enter → 읽다</b><br><b>오른쪽 화살표</b>로 조합을 확정한 뒤 <b>Backspace → 다 → 오른쪽 화살표</b> 순서로 누르세요.<br>확정 전에 Backspace를 누르면 음절 전체가 아니라 모음만 지워집니다.</p>
<p id="moa-ime-status" role="status">입력 대기 중 · 자동 이벤트 주입은 사용하지 마세요.</p>
<pre id="moa-ime-preview" style="white-space:pre-wrap;border:1px solid #ddd;padding:8px">(빈 문서)</pre>
<button id="moa-ime-export">점검 기록 다운로드</button>
<details><summary>진단 기록 보기</summary><pre id="moa-ime-log" style="white-space:pre-wrap;font-size:11px"></pre></details>`;
document.body.append(panel);
function snapshot(){
 let text='';try{text=JSON.parse(window.__wasm.borrowDocumentHandle().getTextFileUnicode());}catch{}
 return {scope:'Manual OS keyboard check; trusted events alone do not prove physical input. Confirm operator procedure.',browser:navigator.userAgent,platform:navigator.platform,expectedText:'한글 값\r\n읽다',text,textMatches:text==='한글 값\r\n읽다',compositionStarts:records.filter(e=>e.type==='compositionstart').length,trustedCompositionStarts:records.filter(e=>e.type==='compositionstart'&&e.trusted).length,backspaces:records.filter(e=>e.type==='keydown'&&e.key==='Backspace').length,events:records};
}
function render(){const s=snapshot();document.getElementById('moa-ime-preview').textContent=s.text||'(빈 문서)';document.getElementById('moa-ime-status').textContent=`조합 시작 ${s.compositionStarts}회 · Backspace ${s.backspaces}회 · 최종 문장 ${s.textMatches?'일치':'미일치'}`;document.getElementById('moa-ime-log').textContent=JSON.stringify(s,null,2);}
for(const type of ['keydown','compositionstart','compositionupdate','compositionend','beforeinput','input']){
 document.addEventListener(type,e=>{if(!(e.target instanceof HTMLTextAreaElement)||e.target.getAttribute('aria-label')!=='문서 편집 입력')return;
 if(records.length>=2000)return;
 records.push({type:e.type,time:Math.round(performance.now()),key:e.key,code:e.code,keyCode:e.keyCode,data:e.data,inputType:e.inputType,isComposing:e.isComposing,trusted:e.isTrusted});setTimeout(render,0);
 },true);
}
document.getElementById('moa-ime-export').onclick=()=>{const a=document.createElement('a');const url=URL.createObjectURL(new Blob([JSON.stringify({...snapshot(),recordedAt:new Date().toISOString()},null,2)],{type:'application/json'}));a.href=url;a.download='moageul-os-ime.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);};
