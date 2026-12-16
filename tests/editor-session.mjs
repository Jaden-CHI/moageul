import puppeteer from '../rhwp-studio/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import {readFile,writeFile,mkdir,stat,rm} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import init,{HwpDocument} from '../pkg/rhwp.js';
const path = name => fileURLToPath(new URL(name,import.meta.url));
const baseUrl=(process.env.MOAGEUL_TEST_URL || 'http://127.0.0.1:7810/').replace(/\/?$/, '/');
export async function startSession(defaultOutput,launchOptions={}){
const out=path(process.env.MOAGEUL_TEST_OUTPUT || defaultOutput); await mkdir(out,{recursive:true});
await init({module_or_path:await readFile(path('../pkg/rhwp_bg.wasm'))});
const browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,...launchOptions});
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
page.setDefaultTimeout(16000);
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
return {baseUrl,out,page,browser,requests,errors,cdp,button,save,editor,ready,reset,quick,tick,saveBoth,openFile,path,HwpDocument,readFile,writeFile,assert};
}
