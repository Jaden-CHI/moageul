import puppeteer from '../rhwp-studio/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const path = name => fileURLToPath(new URL(name,import.meta.url));
const baseUrl=(process.env.MOAGEUL_TEST_URL || 'http://127.0.0.1:7810/').replace(/\/?$/, '/');
const out=path(process.env.MOAGEUL_TEST_OUTPUT || '../output/phase4/current/'); await mkdir(out,{recursive:true});
const browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
const page=await browser.newPage(); await page.setViewport({width:1440,height:1480});
const requests=[],errors=[];
page.on('request',r=>{if(/^https?:/.test(r.url()) && (!r.url().startsWith(baseUrl) && r.url()!==baseUrl.slice(0,-1)))requests.push(r.url());});
page.on('pageerror',e=>errors.push(e.message));
page.on('dialog',d=>d.dismiss());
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
import {resolve} from 'node:path';
const cases=JSON.parse(await readFile(path('corpus/print-references.json')));
const dir=process.env.RHWP_SAMPLES || '../rhwp/samples';
page.on('console',m=>{if(m.type()==='error'||m.text().includes('file:print'))console.log(m.text().slice(0,180))});
try {
 await page.goto(baseUrl);await page.waitForFunction(()=>document.documentElement.dataset.moaReady==='true');
 for(const [id,name] of Object.entries(cases)){
  if(process.argv.length>2&&!process.argv.includes(id))continue;
  console.log('Opening',id);
  await openFile(resolve(dir,name));
  await page.focus('textarea[aria-label="문서 편집 입력"]');
  const popup=new Promise((ok,bad)=>{const t=setTimeout(()=>bad(Error('No preview')),100000);page.once('popup',p=>{clearTimeout(t);ok(p)})});
  await page.click('[data-moa-command="file:print"]');
  const preview=await popup;
  await preview.waitForSelector('.page svg',{timeout:80000});
  await preview.waitForSelector('#print-btn:not(:disabled)',{timeout:90000});
  const stats=await preview.evaluate(async()=>{
   await document.fonts.ready;
   const all=[...document.querySelectorAll('.page svg text')];
   const faces=[...document.fonts].map(f=>[f.family,f.status]);
   return {pages:document.querySelectorAll('.page').length,faces,texts:all.length,sample:all.slice(0,4).map(t=>t.outerHTML.slice(0,480))};
  });
  assert.ok(stats.faces.some(([,state])=>state==='loaded'),id+' print fonts');
  assert.ok(stats.texts>0);
  assert.equal(await preview.$$eval('.page > svg',nodes=>nodes.every(n=>n.getBoundingClientRect().width<=n.width.baseVal.value+0.05)),true);
  console.log(id,stats.pages,stats.texts,stats.faces.length);
  await writeFile(out+id+'.json',JSON.stringify(stats,null,2));
  await preview.pdf({path:out+id+'.pdf',printBackground:true,preferCSSPageSize:true,timeout:90000});
  await preview.close();await page.bringToFront();
 }
 assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);
} finally {await browser.close();}
