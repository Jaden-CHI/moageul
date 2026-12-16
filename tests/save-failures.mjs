// Fault injection uses the real save UI with a controlled exporter. It does not
// claim to reproduce every unsupported HWP resource in the renderer.
import puppeteer from '../rhwp-studio/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import {createServer} from '../rhwp-studio/node_modules/vite/dist/node/index.js';
import {fileURLToPath} from 'node:url';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const studio=fileURLToPath(new URL('../rhwp-studio/',import.meta.url));
const server=await createServer({root:studio,configFile:studio+'vite.config.ts',server:{port:7812,host:'127.0.0.1',strictPort:true}});await server.listen();
const browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
const page=await browser.newPage();const passed=[];
async function button(text){const h=await page.waitForFunction(t=>[...document.querySelectorAll('dialog[open] button')].find(b=>b.textContent===t),{},text);await h.asElement().click();await h.dispose();}
async function setup(mode){
 await page.evaluate(async mode=>{
  const {saveLocalCopy}=await import('/src/personal/local-save.ts');
  const handlers=new Map();let exports=0,cleans=0;
  const artifact=()=>{exports++;if(mode==='error')throw Error('TEST_EXPORT_FAILURE');return{bytes:new Uint8Array([1,2,3]),contentLoss:{schemaVersion:1,outputFormat:'hwp',count:mode==='loss'?1:0,losses:mode==='loss'?[{code:'binaryContentEmptied',subject:'binaryData',path:'BinData/1',reason:'rawPassthroughUnavailable'}]:[]}};};
  const mock={
   getContext:()=>({hasDocument:true}),
   eventBus:{on:(name,fn)=>{handlers.set(name,fn);return()=>handlers.delete(name);},emit:()=>{}},
   wasm:{getSourceFormat:()=> 'hwp',inspectLocalCopy:(_,format)=>{
     if(mode==='unreadable')throw Error('재열기 실패');
     return {changed:mode==='mismatch'?['본문']:[],layout:mode==='retry'&&format==='hwpx'?['3쪽의 배치가 달라질 수 있습니다.']:[]};
   },fileName:'테스트.hwp',documentGeneration:1,requiresPasswordForSave:mode==='protected',exportHwpWithReport:artifact,exportHwpxWithReport:artifact},
   getInputHandler:()=>({flushDeferredPaginationIfNeeded(){},hasDeferredPaginationPending:()=>false,focus(){}}),
   documentState:{markClean(){cleans++;}},refreshDocumentStatus(){},
  };
  window.__fault={mock,emit:name=>handlers.get(name)?.(),state:()=>({exports,cleans})};
  window.__faultResult=null;saveLocalCopy(mock).then(result=>{window.__faultResult=result;});
 },mode);
}
async function result(expected){await page.waitForFunction(()=>window.__faultResult!==null);assert.equal(await page.evaluate(()=>window.__faultResult),expected);return page.evaluate(()=>window.__fault.state());}
async function prepare(){await page.waitForSelector('#moa-save-name');await button('다운로드 준비');}
try{
 await page.goto('http://127.0.0.1:7812/');await page.waitForFunction(()=>document.documentElement.dataset.moaReady==='true');
 await setup('loss');await prepare();await page.waitForFunction(()=>document.querySelector('dialog[open] h2')?.textContent==='일부 내용을 저장할 수 없습니다');
 assert.equal(await page.$('a.moa-download'),null,'no download before loss approval');await button('취소');assert.deepEqual(await result('cancelled'),{exports:1,cleans:0});passed.push('content loss cancelled before download');
 await setup('loss');await prepare();await button('손실을 확인하고 계속');await page.waitForSelector('a.moa-download');await button('취소');assert.deepEqual(await result('cancelled'),{exports:1,cleans:0});passed.push('accepted loss but cancelled download remains dirty');
 for (const mode of ['loss','mismatch']) {
  await setup(mode);await prepare();await button('손실을 확인하고 계속');
  await page.waitForSelector('a.moa-download');
  await page.$eval('a.moa-download',el=>el.addEventListener('click',e=>e.preventDefault()));
  await page.click('a.moa-download');await button('다운로드 완료 확인');
  assert.deepEqual(await result('cancelled'),{exports:1,cleans:0});passed.push(mode+' confirmed incomplete copy remains dirty');
 }
 await setup('unreadable');await prepare();await button('닫기');assert.deepEqual(await result('failed'),{exports:1,cleans:0});passed.push('unreadable output blocked');
 await setup('retry');await page.waitForSelector('#moa-save-name');await page.select('#moa-save-format','hwpx');await button('다운로드 준비');
 await button('원본 형식(HWP)으로 다시 준비');await page.waitForSelector('a.moa-download');
 assert.equal(await page.$eval('a.moa-download',el=>el.download),'테스트.hwp');
 assert.equal(await page.$('.moa-warning'),null);await button('취소');
 assert.deepEqual(await result('cancelled'),{exports:2,cleans:0});passed.push('original format exported and rechecked');
 await setup('error');await prepare();await button('닫기');assert.deepEqual(await result('failed'),{exports:1,cleans:0});passed.push('export failure never clears dirty state');
 await setup('protected');await button('확인');assert.deepEqual(await result('unsupported'),{exports:0,cleans:0});passed.push('encrypted document never exported unprotected');
 for(const kind of ['revision','generation']){
  await setup('normal');await prepare();await page.waitForSelector('a.moa-download');
  assert.equal(await page.$eval('dialog[open] .moa-primary',e=>e.disabled),true);
  // Avoid an actual synthetic download, but use the real download and confirmation handlers.
  await page.$eval('a.moa-download',el=>el.addEventListener('click',e=>e.preventDefault()));
  await page.click('a.moa-download');
  await page.evaluate(kind=>{if(kind==='revision')window.__fault.emit('document-mutated');else window.__fault.mock.wasm.documentGeneration++;},kind);
  await button('다운로드 완료 확인');await button('닫기');assert.deepEqual(await result('failed'),{exports:1,cleans:0});passed.push(`${kind} changed after snapshot remains dirty`);
 }
 await setup('normal');await prepare();await page.waitForSelector('a.moa-download');
 await page.$eval('a.moa-download',el=>el.addEventListener('click',e=>e.preventDefault()));await page.click('a.moa-download');await button('다운로드 완료 확인');
 assert.deepEqual(await result('saved'),{exports:1,cleans:1});passed.push('confirmed unchanged snapshot becomes clean');
 const out=fileURLToPath(new URL('../output/',import.meta.url));await mkdir(out,{recursive:true});await writeFile(out+'save-failures.json',JSON.stringify({passed},null,2));console.log(JSON.stringify({passed},null,2));
}finally{await browser.close();await server.close();}
