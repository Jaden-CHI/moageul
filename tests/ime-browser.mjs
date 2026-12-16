import puppeteer from '../rhwp-studio/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import {createServer} from '../rhwp-studio/node_modules/vite/dist/node/index.js';
import {fileURLToPath} from 'node:url';import fs from 'node:fs';import assert from 'node:assert/strict';
const studio=fileURLToPath(new URL('../rhwp-studio/',import.meta.url));
const server=await createServer({root:studio,configFile:studio+'vite.config.ts',server:{port:7814,host:'127.0.0.1',strictPort:true}});await server.listen();
const browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
const page=await browser.newPage();await page.setViewport({width:1280,height:900});const cdp=await page.createCDPSession();
const results=[],errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
async function reset(){await page.evaluate(async()=>{await window.rhwpStudio?.notifySaved?.();}).catch(()=>{});await page.goto('http://127.0.0.1:7814/');await page.waitForFunction(()=>document.documentElement.dataset.moaReady==='true');await page.evaluate(()=>{window.__imeEvents=[];document.querySelector('textarea[aria-label="문서 편집 입력"]').addEventListener('compositionend',e=>window.__imeEvents.push({type:e.type,data:e.data,trusted:e.isTrusted}));});await page.focus('textarea[aria-label="문서 편집 입력"]');}
async function composition(stages,commit=true){for(const text of stages)await cdp.send('Input.imeSetComposition',{text,selectionStart:text.length,selectionEnd:text.length});if(commit)await cdp.send('Input.insertText',{text:stages.at(-1)});}
async function text(){return page.evaluate(()=>JSON.parse(window.__wasm.borrowDocumentHandle().getTextFileUnicode()));}
async function shortcut(key,shift=false){await page.keyboard.down('Meta');if(shift)await page.keyboard.down('Shift');await page.keyboard.press(key);if(shift)await page.keyboard.up('Shift');await page.keyboard.up('Meta');}
async function check(name,fn){await reset();try{await fn();assert.deepEqual(errors,[]);results.push({name,pass:true});console.log('PASS',name);}catch(e){results.push({name,pass:false,error:String(e),text:await text()});console.log('FAIL',name,String(e));await page.screenshot({path:`output/ime/failure-${results.length}.png`});}}
fs.mkdirSync('output/ime',{recursive:true});
try{
 await check('받침 조합 갱신',async()=>{await composition(['ㅎ','하','한']);assert.equal(await text(),'한');});
 await check('커서를 옮긴 뒤 동일한 글자를 새 입력으로 처리',async()=>{
  await composition(['ㅎ','하','한']);await page.keyboard.press('ArrowLeft');await page.keyboard.sendCharacter('한');
  assert.equal(await text(),'한한');assert.equal(await page.evaluate(()=>__inputHandler.getCursorPosition().charOffset),1);
 });
 await check('이전 Process 방향키를 다음 조합에서 재생하지 않음',async()=>{
  await page.evaluate(()=>document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Process',code:'ArrowLeft',keyCode:229,bubbles:true})));
  await composition(['ㅎ','하','한']);await page.keyboard.sendCharacter('글');assert.equal(await text(),'한글');
 });
 await check('조합 종료 직후 중복 입력 한 번만 무시',async()=>{
  await composition(['ㅎ','하','한'],false);
  await page.evaluate(()=>{
    const field=document.activeElement;
    field.dispatchEvent(new CompositionEvent('compositionend',{data:'한',bubbles:true}));
    field.value='한';field.dispatchEvent(new InputEvent('input',{data:'한',bubbles:true}));
  });
  assert.equal(await text(),'한');
 });
 await check('겹받침 조합과 삭제',async()=>{await composition(['ㄱ','가','갑','값','갑','가']);assert.equal(await text(),'가');});
 await check('확정한 한글 Backspace 삭제',async()=>{await composition(['ㅎ','하','한']);await page.keyboard.press('Backspace');assert.equal(await text(),'');});
 await check('조합 취소',async()=>{await composition(['ㅎ','하'],false);await cdp.send('Input.imeSetComposition',{text:'',selectionStart:0,selectionEnd:0});assert.equal(await text(),'');});
 await check('띄어쓰기와 연속 한글',async()=>{await composition(['ㅎ','하','한']);await page.keyboard.press('Space');await composition(['ㄱ','그','글']);assert.equal(await text(),'한 글');});
 await check('확정 뒤 줄바꿈 한 번',async()=>{await composition(['ㅎ','하','한']);await page.keyboard.press('Enter');await composition(['ㄱ','그','글']);assert.equal(await text(),'한\r\n글');});
 await check('조합 단위 실행 취소와 재실행',async()=>{await composition(['ㅎ','하','한']);await shortcut('z');assert.equal(await text(),'');await shortcut('z',true);assert.equal(await text(),'한');});
 await check('선택한 본문을 한글로 교체',async()=>{await page.keyboard.sendCharacter('ABC');await shortcut('a');await composition(['ㅎ','하','한']);assert.equal(await text(),'한');});
 await check('이모지 인접 조합 보존',async()=>{await page.keyboard.sendCharacter('😀Z');await page.keyboard.press('ArrowLeft');await composition(['ㅎ','하','한']);assert.equal(await text(),'😀한Z');});
 await check('표 셀 한글 조합과 실행 취소',async()=>{
  await page.evaluate(async()=>{const r=window.__wasm.createTable(0,0,0,2,2);if(!r.ok)throw Error('table creation failed');await window.__canvasView.loadDocument();const h=window.__inputHandler;h.cursor.moveTo({sectionIndex:0,paragraphIndex:0,charOffset:0,parentParaIndex:r.paraIdx,controlIndex:r.controlIdx,cellIndex:0,cellParaIndex:0,cellPath:[{controlIndex:r.controlIdx,cellIndex:0,cellParaIndex:0}]});h.updateCaret();h.focus();window.__table=r;});
  await composition(['ㅎ','하','한']);await page.keyboard.press('Space');await new Promise(r=>setTimeout(r,350));await composition(['ㄱ','그','글']);
  const read=()=>page.evaluate(()=>window.__wasm.getTextInCell(0,window.__table.paraIdx,window.__table.controlIdx,0,0,0,100));
  assert.equal(await read(),'한 글');await shortcut('z');assert.equal(await read(),'한 ');await shortcut('z',true);assert.equal(await read(),'한 글');
  await page.keyboard.press('Enter');await composition(['ㄷ','두','둘']);assert.equal(await page.evaluate(()=>window.__wasm.getCellParagraphCount(0,window.__table.paraIdx,window.__table.controlIdx,0)),2);
 });
 await check('조합 중 저장 버튼으로 이동',async()=>{await composition(['ㅎ','하','한'],false);await page.click('[data-moa-command="file:save"]');await page.waitForSelector('#moa-save-name');assert.equal(await text(),'한');assert.equal(await page.evaluate(()=>window.__inputHandler.isComposing),false);await page.keyboard.press('Escape');await shortcut('z');assert.equal(await text(),'');});
 const eventEvidence=await page.evaluate(()=>window.__imeEvents);fs.writeFileSync('output/ime/results.json',JSON.stringify({scope:'Chrome CDP composition simulation; not OS keyboard IME; application may synthesize compositionend on blur',browser:await browser.version(),platform:process.platform,results,eventEvidence,errors},null,2));
 if(results.some(r=>!r.pass))process.exitCode=1;
}finally{await browser.close();await server.close();}
