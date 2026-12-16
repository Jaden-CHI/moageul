import puppeteer from '../rhwp-studio/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import {readFile,writeFile,mkdir,stat,rm} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import init,{HwpDocument} from '../pkg/rhwp.js';
const path = name => fileURLToPath(new URL(name,import.meta.url));
const baseUrl=(process.env.MOAGEUL_TEST_URL || 'http://127.0.0.1:7810/').replace(/\/?$/, '/');
const out=path(process.env.MOAGEUL_TEST_OUTPUT || '../output/e2e/'); await mkdir(out,{recursive:true});
await init({module_or_path:await readFile(path('../pkg/rhwp_bg.wasm'))});
const browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
const page=await browser.newPage(); await page.setViewport({width:1440,height:1000});
const requests=[],errors=[];
page.on('request',r=>{if(/^https?:/.test(r.url()) && !r.url().startsWith(baseUrl) && r.url()!==baseUrl.slice(0,-1))requests.push(r.url());});
page.on('pageerror',e=>errors.push(e.message));
page.on('dialog',d=>d.dismiss());
const cdp=await page.createCDPSession();
await cdp.send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:out});
async function button(text,scope='dialog[open]') {
 const selector=`${scope} button`;
 const handle=await page.waitForFunction((selector,text)=>[...document.querySelectorAll(selector)].find(b=>b.textContent.trim()===text),{},selector,text);
 await handle.asElement().click(); await handle.dispose();
}
async function openFile(file) {
 const [chooser]=await Promise.all([page.waitForFileChooser(),page.click('[data-moa-command="file:open"]')]);
 await chooser.accept([file]);
 await page.waitForFunction(name=>document.getElementById('moa-document-name').textContent===name,{},file.split('/').pop());
 await page.waitForFunction(()=>!document.documentElement.classList.contains('rhwp-busy') || [...document.querySelectorAll('button')].some(b=>b.textContent==='대체 글꼴로 보기'));
 const hasFontDialog=await page.evaluate(()=>[...document.querySelectorAll('button')].some(b=>b.textContent==='대체 글꼴로 보기'));
 if(hasFontDialog)await button('대체 글꼴로 보기','body');
 await page.waitForFunction(()=>!document.documentElement.classList.contains('rhwp-busy'));
 await page.waitForSelector('textarea[aria-label="문서 편집 입력"]');
 await page.waitForFunction(()=>document.getElementById('file-input').value==='');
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
const result={baseUrl,tests:[],externalRequests:requests,pageErrors:errors};
try {
 await page.goto(baseUrl);
 await page.waitForFunction(()=>document.documentElement.dataset.moaReady==='true');
 for (const input of ['hwpx','hwp']) {
  console.log('Opening',input);
  await openFile(path(`fixtures/sample.${input}`));
  const original=new HwpDocument(await readFile(path(`fixtures/sample.${input}`)));
  const originalText=original.getTextFileText(); original.free();
  const marker=`모아글 ${input.toUpperCase()} 편집 검증 `;
  await page.focus('textarea[aria-label="문서 편집 입력"]');
  await page.keyboard.down('Control');await page.keyboard.press('Home');await page.keyboard.up('Control');
  await page.keyboard.sendCharacter('실행취소확인');
  await page.keyboard.down('Meta');await page.keyboard.press('z');await page.keyboard.up('Meta');
  await page.keyboard.down('Meta');await page.keyboard.down('Shift');await page.keyboard.press('z');await page.keyboard.up('Shift');await page.keyboard.up('Meta');
  await page.keyboard.down('Meta');await page.keyboard.press('z');await page.keyboard.up('Meta');
  await page.keyboard.sendCharacter(marker);
  await page.waitForFunction(()=>document.getElementById('moa-document-state').dataset.dirty==='true');
  // Cancelling save or document replacement must preserve the dirty state.
  await page.click('[data-moa-command="file:save"]');await page.waitForSelector('#moa-save-name');await button('취소');
  assert.equal(await page.$eval('#moa-document-state',e=>e.dataset.dirty),'true');
  await page.click('[data-moa-command="file:new-doc"]');
  await page.waitForSelector('.modal-overlay');
  await button('취소','.modal-overlay');
  assert.equal(await page.$eval('#moa-document-state',e=>e.dataset.dirty),'true');
  for(const output of ['hwpx','hwp']) {
   console.log('Saving',input,'to',output);
   const file=await save(output,`edited-${input}-to-${output}`);
   const bytes=await readFile(file);const doc=new HwpDocument(bytes);
   const text=doc.getTextFileText();
   assert.ok(text.includes(marker),`${input} → ${output}: inserted Korean text`);
   assert.equal(text.replace(marker,''),originalText,`${input} → ${output}: entire original text and table values preserved`);
   assert.equal(doc.getSourceFormat(),output);doc.free();
   await openFile(file);
   result.tests.push({input,output,downloadBytes:bytes.length,koreanText:true,tableValue:true});
  }
  // Both output formats were reopened through the real file picker above.
 }
 await page.screenshot({path:out+'editor-desktop.png'});
 await page.setViewport({width:390,height:844});
 await page.screenshot({path:out+'editor-narrow.png'});
 const fits=await page.$eval('#moa-bar',e=>e.getBoundingClientRect().right<=window.innerWidth);
 assert.ok(fits,'header fits narrow viewport');
 await page.setViewport({width:1440,height:1000});
 await page.click('[data-moa-command="file:save"]');await page.waitForSelector('#moa-save-name');
 await page.screenshot({path:out+'save-dialog.png'});await button('취소');
 // Bad file must not replace the working document.
 const bad=path('../output/e2e/corrupt.hwp');await writeFile(bad,'not a document');
 const nameBefore=await page.$eval('#moa-document-name',e=>e.textContent);
 const [chooser]=await Promise.all([page.waitForFileChooser(),page.click('[data-moa-command="file:open"]')]);await chooser.accept([bad]);
 await page.waitForFunction(()=>!document.documentElement.classList.contains('rhwp-busy'));
 await new Promise(r=>setTimeout(r,600));
 assert.equal(await page.$eval('#moa-document-name',e=>e.textContent),nameBefore);
 await button('확인','#rhwp-toast-container');
 await page.waitForSelector('#rhwp-toast-container button',{hidden:true});
 const afterBad=await save('hwp','after-corrupt');
 const preserved=new HwpDocument(await readFile(afterBad));
 const expected=new HwpDocument(await readFile(out+'edited-hwp-to-hwp.hwp'));
 assert.equal(preserved.getTextFileText(),expected.getTextFileText());preserved.free();expected.free();
 result.invalidFilePreservesDocument=true;
 await page.click('[data-moa-command="file:new-doc"]');
 await page.waitForFunction(()=>document.getElementById('moa-document-name').textContent==='새 문서.hwp');
 await page.waitForFunction(()=>!document.documentElement.classList.contains('rhwp-busy'));
 await page.focus('textarea[aria-label="문서 편집 입력"]');await page.keyboard.sendCharacter('새 문서 생성 검증');
 await page.waitForFunction(()=>document.getElementById('moa-document-state').dataset.dirty==='true');
 const created=new HwpDocument(await readFile(await save('hwpx','new-document')));
 assert.ok(created.getTextFileText().includes('새 문서 생성 검증'));created.free();result.newDocument=true;
 assert.deepEqual(requests,[],'no external HTTP requests');assert.deepEqual(errors,[],'no uncaught browser exceptions');
 await writeFile(out+'results.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
} catch(error) { await page.screenshot({path:out+'failure.png'}); console.error('UI state:',await page.$eval('body',e=>e.innerText.slice(-2500))); throw error; } finally {await browser.close();}
