import puppeteer from '../rhwp-studio/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import {readFile,writeFile,mkdir,stat,rm} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import init,{HwpDocument} from '../pkg/rhwp.js';
const path = name => fileURLToPath(new URL(name,import.meta.url));
const baseUrl=(process.env.MOAGEUL_TEST_URL || 'http://127.0.0.1:7810/').replace(/\/?$/, '/');
const out=path(process.env.MOAGEUL_TEST_OUTPUT || '../output/phase5/editing/'); await mkdir(out,{recursive:true});
await init({module_or_path:await readFile(path('../pkg/rhwp_bg.wasm'))});
const browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
const page=await browser.newPage(); await page.setViewport({width:1440,height:1000});
const requests=[],errors=[];
page.on('request',r=>{if(/^https?:/.test(r.url()) && !r.url().startsWith(baseUrl) && r.url()!==baseUrl.slice(0,-1))requests.push(r.url());});
page.on('pageerror',e=>errors.push(e.message));
page.on('dialog',d=>d.accept());
const cdp=await page.createCDPSession();
await cdp.send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:out});
async function button(text,scope='dialog[open]') {
 const selector=`${scope} button`;
 const handle=await page.waitForFunction((selector,text)=>[...document.querySelectorAll(selector)].find(b=>b.textContent.trim()===text),{},selector,text);
 await handle.asElement().click(); await handle.dispose();
}
async function save(format,name) {
 console.log('Download flow',name);
 await page.click('[data-moa-command="file:save"]');
 await page.waitForSelector('#moa-save-name');
 await page.$eval('#moa-save-name',(el,value)=>{el.value=value;},name);
 await page.select('#moa-save-format',format);
 await button('다운로드 준비');
 await page.waitForSelector('a.moa-download');
 assert.equal(await page.$eval('dialog[open] .moa-primary',e=>e.disabled),true);
 const file=out+name+'.'+format; await rm(file,{force:true});
 await page.click('a.moa-download');
 const deadline=Date.now()+15000;
 while(true){try{if((await stat(file)).size>0)break;}catch{} if(Date.now()>deadline)throw Error('download timeout');await new Promise(r=>setTimeout(r,100));}
 await button('다운로드 완료 확인');
 await page.waitForFunction(()=>document.getElementById('moa-document-state').textContent==='사본 저장 확인됨');
 return file;
}
page.setDefaultTimeout(7000);
const editor='textarea[aria-label="문서 편집 입력"]';
const ready=()=>page.waitForFunction(()=>document.documentElement.dataset.moaReady==='true');
const reset=async()=>{await page.goto(baseUrl);await ready();await page.focus(editor)};
const quick=async name=>{
  const selector=`#moa-edit button[aria-label="${name}"]:enabled`;
  await page.waitForSelector(selector,{visible:true});await page.click(selector);
};
const tick=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
const saveBoth=async (name,check)=>{
  for (const format of ['hwp','hwpx']) {
    const file=await save(format,name+'-'+format);
    const doc=new HwpDocument(await readFile(file));
    try {check(doc,format)} finally {doc.free()}
  }
};
const tests={
  async input(){
    await cdp.send('Input.imeSetComposition',{text:'한',selectionStart:1,selectionEnd:1});
    await cdp.send('Input.insertText',{text:'한'});
    await page.keyboard.press('ArrowLeft');await page.keyboard.sendCharacter('한');
    await quick('실행 취소');await quick('다시 실행');
    await page.keyboard.sendCharacter('글');
    await saveBoth('input',doc=>assert.equal(JSON.parse(doc.getTextFileUnicode()),'한글한'));
  },
  async paste(){
    // Mock only the read operation. Never touch the tester's clipboard.
    await page.evaluate(()=>Object.defineProperty(navigator.clipboard,'read',{value:async()=>[new ClipboardItem({
      'text/html':new Blob(['<b>굵게</b> <i>기울임</i>'],{type:'text/html'}),
      'text/plain':new Blob(['굵게 기울임'],{type:'text/plain'})
    })]}));
    await page.click('button[data-cmd="edit:paste"]');
    await page.waitForSelector('#moa-edit button[aria-label="실행 취소"]:enabled');
    await quick('실행 취소');await quick('다시 실행');
    await saveBoth('paste',doc=>{
      assert.equal(JSON.parse(doc.getTextFileUnicode()),'굵게 기울임');
      const props=i=>JSON.parse(doc.getCharPropertiesAt(0,0,i));
      assert.equal(props(1).bold,true);assert.equal(props(4).italic,true);
      assert.equal(props(1).italic,false);assert.equal(props(4).bold,false);
    });
  },
  async copy(){
    await page.evaluate(()=>{
      const source=new DataTransfer();
      source.setData('text/html','<b>서식</b>');
      source.setData('text/plain','서식');
      document.activeElement.dispatchEvent(new ClipboardEvent('paste',{clipboardData:source,cancelable:true}));
    });
    await page.keyboard.down('Meta');await page.keyboard.press('a');await page.keyboard.up('Meta');
    const copied=await page.evaluate(()=>{
      window.localCopy=new DataTransfer();
      document.activeElement.dispatchEvent(new ClipboardEvent('copy',{clipboardData:window.localCopy,cancelable:true}));
      return window.localCopy.getData('text/plain');
    });
    assert.equal(copied.trim(),'서식');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('End');
    await page.evaluate(()=>document.activeElement.dispatchEvent(new ClipboardEvent('paste',{clipboardData:window.localCopy,cancelable:true})));
    await saveBoth('copy',doc=>{
      assert.equal(JSON.parse(doc.getTextFileUnicode()),'서식서식');
      assert.equal(JSON.parse(doc.getCharPropertiesAt(0,0,3)).bold,true);
    });
  },
  async stalePaste(){
    await page.keyboard.sendCharacter('문서');
    await page.evaluate(()=>Object.defineProperty(navigator.clipboard,'read',{value:()=>new Promise(resolve=>{
      window.finishRead=()=>resolve([new ClipboardItem({'text/plain':new Blob(['지연된 내용'],{type:'text/plain'})})]);
    })}));
    await page.click('button[data-cmd="edit:paste"]');
    await page.waitForFunction(()=>!!window.finishRead);
    await page.keyboard.press('ArrowLeft');
    await page.evaluate(()=>window.finishRead());
    await page.waitForFunction(()=>document.querySelector('#rhwp-toast-container')?.innerText.includes('위치가 바뀌'));
    await saveBoth('stale',doc=>assert.equal(JSON.parse(doc.getTextFileUnicode()),'문서'));
  },
  async table(){
    await page.click('button[data-cmd="table:create"]');
    await page.click('[data-row="1"][data-col="1"]');
    await page.keyboard.sendCharacter('모아');
    await quick('방향키로 셀 범위 선택 또는 해제');
    await page.keyboard.press('ArrowRight');
    await page.screenshot({path:out+'table.png'});
    await quick('선택한 셀 합치기');
    const originalHeight={};
    await saveBoth('merge',(doc,format)=>{
      const table=JSON.parse(doc.getPageControlLayout(0)).controls.find(c=>c.type==='table');
      originalHeight[format]=table.cells[0].h;
      assert.equal(table.cells.length,3);
      assert.equal(table.cells[0].colSpan,2);
      assert.ok(doc.getTextFileText().includes('모아'));
    });
    await quick('셀 나누기');await page.waitForSelector('#csd-col-check');
    await page.click('.dialog-wrap .dialog-btn-primary');await tick();
    await quick('높이 늘리기');
    await quick('너비 줄이기');
    await quick('실행 취소');
    await quick('다시 실행');
    await saveBoth('split',(doc,format)=>{
      const table=JSON.parse(doc.getPageControlLayout(0)).controls.find(c=>c.type==='table');
      assert.equal(table.cells.length,4);
      assert.equal(table.cells[0].colSpan,1);
      assert.ok(table.cells[0].h>originalHeight[format]+3);
      assert.equal(table.cells[2].h,originalHeight[format]);
      assert.ok(table.cells[0].w<table.cells[1].w-3);
      assert.equal(table.cells[0].w,table.cells[2].w);
      assert.ok(doc.getTextFileText().includes('모아'));
    });
  },
  async picture(){
    await writeFile(out+'sample.png',Buffer.from(await page.evaluate(()=>{
      const c=document.createElement('canvas');c.width=120;c.height=80;
      const ctx=c.getContext('2d');ctx.fillStyle='#c53722';ctx.fillRect(0,0,120,80);return c.toDataURL().split(',')[1];
    }),'base64'));
    const [chooser]=await Promise.all([page.waitForFileChooser(),page.click('button[data-cmd="insert:image"]')]);
    await chooser.accept([out+'sample.png']);
    await page.waitForSelector('[style*="crosshair"]');
    const canvas=await page.$eval('canvas.document-page-canvas',c=>c.getBoundingClientRect().left);
    await page.mouse.click(565,500);
    await tick();await page.screenshot({path:out+'picture.png'});
    await quick('그림 오른쪽 이동');await quick('너비 늘리기');
    await quick('실행 취소');await quick('다시 실행');
    await saveBoth('picture',doc=>{
      const info=JSON.parse(doc.getPageControlLayout(0)).controls.find(c=>c.type==='image');
      assert.ok(info);assert.ok(info.w>120);assert.equal(info.h,80);assert.ok(info.x>565-canvas+5);
    });
  },
  async recovery(){
    await page.keyboard.sendCharacter('복구 확인');
    const extra=await browser.newPage();await extra.bringToFront();
    try{await page.waitForFunction(()=>document.querySelector('#moa-document-state').textContent.includes('최근 복구본'),{polling:100,timeout:5000})}
    finally{await extra.close();await page.bringToFront()}
    for(let i=0;i<2;i++){
      await page.reload();await button('복구','body');
      await page.waitForFunction(()=>document.documentElement.dataset.moaReady==='true'||[...document.querySelectorAll('button')].some(b=>b.textContent==='대체 글꼴로 보기'));
      if(!await page.evaluate(()=>document.documentElement.dataset.moaReady))await button('대체 글꼴로 보기','body');
      await ready();
      assert.equal(await page.$eval('#moa-document-state',e=>e.dataset.dirty),'true');
      assert.equal(await page.$eval('#moa-document-name',e=>e.textContent),'새 문서 복구본.hwp');
    }
    await saveBoth('recovered',doc=>assert.equal(JSON.parse(doc.getTextFileUnicode()),'복구 확인'));
    await page.reload();await ready();
    assert.equal(await page.$eval('#moa-document-state',e=>e.dataset.dirty),'false');
  }
};
const results={baseUrl,passed:[],errors,requests};
try {
  for(const [name,test] of Object.entries(tests)){
    if(process.env.ONLY && !process.env.ONLY.split(',').includes(name))continue;
    try{
      await reset();await test();console.log('PASS',name);results.passed.push(name);
    }catch(e){
      console.error('FAIL',name,e);
      console.log((await page.evaluate(()=>document.body.innerText)).slice(-380));
      await page.screenshot({path:out+name+'-failure.png'});process.exitCode=1;
    }
  }
  assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
}finally{await writeFile(out+'results.json',JSON.stringify(results,null,2));await browser.close()}
