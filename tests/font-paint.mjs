import puppeteer from '../rhwp-studio/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import {readFile,writeFile,mkdir,rm} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const path = name => fileURLToPath(new URL(name,import.meta.url));
const baseUrl=(process.env.MOAGEUL_TEST_URL || 'http://127.0.0.1:7810/').replace(/\/?$/, '/');
const out=path(process.env.MOAGEUL_TEST_OUTPUT || '../output/font-paint/'); await mkdir(out,{recursive:true});
const browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
const page=await browser.newPage(); await page.setViewport({width:1440,height:1480});
const requests=[],errors=[];
page.on('request',r=>{if(/^https?:/.test(r.url()) && (!r.url().startsWith(baseUrl) && r.url()!==baseUrl.slice(0,-1)))requests.push(r.url());});
page.on('pageerror',e=>errors.push(e.message));
page.on('dialog',d=>d.dismiss());
const cdp=await page.createCDPSession();
await cdp.send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:out,eventsEnabled:true});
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
const sources=JSON.parse(await readFile(path('corpus/sources.json'),'utf8'));
try {
 await page.goto(baseUrl);
 await page.waitForFunction(()=>document.documentElement.dataset.moaReady==='true');


 const source=sources.find(r=>r.id==='archive-156457624');
 await openFile(path('../'+source.path));
 const faces=await page.evaluate(async()=>{
   await document.fonts.ready;
   return Array.from(document.fonts,f=>[f.family,f.status]);
 });
 // This HWP declares 휴먼명조 and 한양신명조, with no HY신명조 face of its own.
 // The display plan must provision that local alias before painting.
 const loaded=[...new Set(faces.filter(([,state])=>state==='loaded').map(([family])=>family))];
 assert.ok(loaded.includes('HY신명조'),JSON.stringify(loaded));
 assert.ok(loaded.includes('Noto Serif KR'));
 const original=await page.$eval('#moa-document-name',e=>e.textContent);
 assert.equal(original,source.path.split('/').pop());
 await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 await page.screenshot({path:out+'title.png',clip:{x:250,y:100,width:940,height:525}});
 await page.focus('textarea[aria-label="문서 편집 입력"]');
 await page.keyboard.down('Control');await page.keyboard.press('Home');await page.keyboard.up('Control');
 await page.keyboard.sendCharacter('모아글공개문서검증 ');
 await page.waitForFunction(()=>document.getElementById('moa-document-state').dataset.dirty==='true');
 await page.click('[data-moa-command="file:save"]');
 await page.waitForSelector('#moa-save-format');
 assert.equal(await page.$eval('#moa-save-format',e=>e.value),'hwp');
 await button('다운로드 준비');
 await page.waitForSelector('a.moa-download');
 const warnings=await page.$$eval('dialog[open] .moa-warning',els=>els.map(el=>el.textContent));
 assert.deepEqual(warnings,[]);
 const filename=await page.$eval('a.moa-download',e=>e.download);
 assert.equal(filename,source.path.split('/').pop());
 const file=out+filename;
 await rm(file,{force:true});
 const download=new Promise((resolve,reject)=>{
   const timeout=setTimeout(()=>reject(Error('download timeout')),15000);
   cdp.on('Browser.downloadProgress',e=>{
     if(e.state==='completed'){clearTimeout(timeout);resolve(true)}
   });
 });
 await page.click('a.moa-download');
 await download;
 await button('다운로드 완료 확인');
 await page.waitForFunction(()=>document.getElementById('moa-document-state').textContent==='사본 저장 확인됨');
 await openFile(file);
 await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 await page.screenshot({path:out+'reopened.png',clip:{x:250,y:100,width:940,height:525}});
 assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);
 const result={baseUrl,id:source.id,loaded,warnings,requests,errors,reopened:true};
 await writeFile(out+'results.json',JSON.stringify(result,null,2));
 console.log('PASS',result);
} finally {await browser.close();}
