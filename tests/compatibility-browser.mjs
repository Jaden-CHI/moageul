import puppeteer from '../rhwp-studio/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import {readFile,writeFile,mkdir,stat,rm} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import init,{HwpDocument} from '../pkg/rhwp.js';
const path = name => fileURLToPath(new URL(name,import.meta.url));
const out=path('../output/compatibility-browser/'); await mkdir(out,{recursive:true});
await init({module_or_path:await readFile(path('../pkg/rhwp_bg.wasm'))});
const browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
const page=await browser.newPage(); await page.setViewport({width:1440,height:1000});
const requests=[],errors=[];
page.on('request',r=>{if(/^https?:/.test(r.url()) && !r.url().startsWith('http://127.0.0.1:7810/'))requests.push(r.url());});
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
 const warnings=await page.$$eval('dialog[open] .moa-warning',els=>els.map(el=>el.textContent));
 const file=out+name+'.'+format; await rm(file,{force:true});
 await page.click('a.moa-download');
 const deadline=Date.now()+15000;
 while(true){try{if((await stat(file)).size>0)break;}catch{} if(Date.now()>deadline)throw Error('download timeout');await new Promise(r=>setTimeout(r,100));}
 await button('다운로드 완료 확인');
 await page.waitForFunction(()=>document.getElementById('moa-document-state').textContent==='사본 저장 확인됨');
 return {file,warnings};
}
const sources=JSON.parse(await readFile(path('corpus/sources.json'),'utf8'));
const results=[];
try {
 await page.goto('http://127.0.0.1:7810/');
 await page.waitForFunction(()=>document.documentElement.dataset.moaReady==='true');
 for(const source of sources){
  console.log('Opening',source.id);
  await openFile(path('../'+source.path));
  const original=new HwpDocument(await readFile(path('../'+source.path)));
  const originalText=original.getTextFileUnicode();original.free();
  const marker='모아글공개문서검증 ';
  await page.focus('textarea[aria-label="문서 편집 입력"]');
  await page.keyboard.down('Control');await page.keyboard.press('Home');await page.keyboard.up('Control');
  await page.keyboard.sendCharacter(marker);
  await page.waitForFunction(()=>document.getElementById('moa-document-state').dataset.dirty==='true');
  const {file,warnings}=await save(source.format,'browser-'+source.id);
  if(source.id==='seongnam-report')assert.doesNotMatch(warnings.join(' '),/저장 전 .*쪽 →/);
  const doc=new HwpDocument(await readFile(file));const saved=JSON.parse(doc.getTextFileUnicode());
  assert.ok(saved.includes(marker),source.id+' marker');
  assert.equal(saved.replace(marker,''),JSON.parse(originalText),source.id+' full Unicode preserved');
  const pages=doc.pageCount();doc.free();
  if(source.id==='seongnam-report')assert.equal(pages,10);
  await openFile(file);
  if(['moe-press','seongnam-report','seoul-36382669'].includes(source.id))await page.screenshot({path:out+source.id+'.png'});
  results.push({id:source.id,format:source.format,pages,warnings,downloaded:true,reopened:true,unicodePreserved:true});
 }
 assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);
 await writeFile(out+'results.json',JSON.stringify({results,externalRequests:requests,pageErrors:errors},null,2));
 console.log('PASS',results.length,'public documents');
} catch(error){await page.screenshot({path:out+'failure.png'});console.error(await page.$eval('body',e=>e.innerText.slice(-2000)));throw error;}
finally{await browser.close();}
