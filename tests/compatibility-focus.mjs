import puppeteer from '../rhwp-studio/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import {readFile,writeFile,mkdir,stat,rm} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import init,{HwpDocument} from '../pkg/rhwp.js';
const path = name => fileURLToPath(new URL(name,import.meta.url));
const baseUrl=(process.env.MOAGEUL_TEST_URL || 'http://127.0.0.1:7810/').replace(/\/?$/, '/');
const out=path(process.env.MOAGEUL_TEST_OUTPUT || '../output/compatibility-focus/'); await mkdir(out,{recursive:true});
await init({module_or_path:await readFile(path('../pkg/rhwp_bg.wasm'))});
const browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
const page=await browser.newPage(); await page.setViewport({width:1440,height:1480});
const requests=[],errors=[];
page.on('request',r=>{if(/^https?:/.test(r.url()) && (!r.url().startsWith(baseUrl) && r.url()!==baseUrl.slice(0,-1)))requests.push(r.url());});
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
const sources=JSON.parse(await readFile(path('corpus/sources.json'),'utf8'));
const results=[];
try {
 await page.goto(baseUrl);
 await page.waitForFunction(()=>document.documentElement.dataset.moaReady==='true');

 for (const id of ['archive-2022','archive-21868765','seoul-36388711']) {
  const row=sources.find(r=>r.id===id);
  await openFile(path('../'+row.path));
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  if(id.startsWith('archive')){
   await page.screenshot({path:out+id+'.png',clip:{x:250,y:60,width:940,height:1320}});
   continue;
  }
  await page.click('[data-moa-command="file:save"]');
  await page.waitForSelector('#moa-save-format');
  assert.equal(await page.$eval('#moa-save-format',e=>e.value),'hwpx');
  await page.select('#moa-save-format','hwp');
  await button('다운로드 준비');
  await page.waitForSelector('a.moa-download');
  console.log(await page.$eval('dialog[open]',e=>e.innerText));
  await page.screenshot({path:out+'seoul-conversion.png',clip:{x:410,y:405,width:620,height:690}});
  assert.equal(await page.$('dialog[open] .moa-warning'),null);
  const filename=await page.$eval('a.moa-download',e=>e.download);
  assert.match(filename,/\.hwp$/i);
  const file=out+filename;await rm(file,{force:true});
  await page.click('a.moa-download');
  const deadline=Date.now()+15000;
  while(true){try{if((await stat(file)).size>0)break;}catch{} if(Date.now()>deadline)throw Error('download timeout');await new Promise(r=>setTimeout(r,100));}
  const a=new HwpDocument(await readFile(file)),b=new HwpDocument(await readFile(path('../'+row.path)));
  assert.equal(a.getSourceFormat(),'hwp');
  assert.equal(a.pageCount(),b.pageCount());
  for(let p=0;p<3;p++) {
   const tables=doc=>JSON.parse(doc.getPageControlLayout(p)).controls.filter(t=>t.type==='table').map(t=>[t.h,t.cells]);
   assert.deepEqual(tables(a),tables(b),'table split on page '+(p+1));
  }
  assert.equal(a.getTextFileUnicode(),b.getTextFileUnicode());
  a.free();b.free();
  await button('다운로드 완료 확인');
 }
 assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);
 console.log('PASS reference capture and HWPX to HWP table splits');
} finally {await browser.close();}
