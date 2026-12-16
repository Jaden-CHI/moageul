import {startSession} from './editor-session.mjs';
import {resolve} from 'node:path';
const real=process.argv.includes('--model');
const {baseUrl,out,page,browser,assert,openFile,path,errors,requests,writeFile,tick,reset}=await startSession(
  '../output/phase12/'+(real?'model':'browser')+'/',real?{userDataDir:resolve('output/phase11/chrome')}:{});
const passed=[],traffic=[];
let started=false;
page.on('workercreated',async w=>{
 if(!w.url().includes('draft-worker'))return;
 const c=w.client;
 c.on('Network.requestWillBeSent',({request:r})=>{
   const u=new URL(r.url);
   if(!['http:','https:'].includes(u.protocol))return;
   traffic.push({origin:u.origin,method:r.method,started,body:!!r.hasPostData});
 });
 await c.send('Network.enable').catch(()=>{});
});
const snap=name=>page.screenshot({path:out+name+'.png'});
const text=id=>page.$eval('#ma-'+id,e=>e.textContent);
const pressed=(i)=>page.click('[data-category="'+i+'"]');
const open=async()=>{
 await page.click('#moa-writing-open');
 await page.click('#moa-analysis-open');
 await page.waitForSelector('#moa-analysis[open]');
};
const ready=()=>page.waitForSelector('#ma-results',{visible:true});
const start=async ext=>{
 await reset();await openFile(path('../output/phase12/examples/독서교실-안내.'+ext));
 await open();await ready();
};
const message=async s=>page.waitForFunction(s=>document.getElementById('ma-message').innerText.includes(s),{},s);
const records=[];
try {
 for(const ext of ['hwp','hwpx']){
  await start(ext);
  await pressed(1);assert.match(await text('list'),/모집/);
  await pressed(2);assert.match(await text('list'),/2쪽 · 표.*12. 23/);assert.doesNotMatch(await text('list'),/2027/);
  await pressed(3);assert.match(await text('list'),/보호자 동의서/);
  assert.doesNotMatch(await text('input'),/010-0000|sample@example/);
  assert.equal(await page.$eval('#moa-document-state',e=>e.dataset.dirty),'false');
  await snap(ext+'-extract');
  if(real){
   console.log('Generating',ext);
   started=true;
   await page.click('#ma-generate');
   await page.waitForFunction(()=>!document.querySelector('#ma-generate').hidden,{timeout:240000});
   const value=await text('text');
   console.log(value,await text('status'));
   assert.match(value,/독서|교실/);
   assert.doesNotMatch(value,/010-0000|sample@example/);
   records.push({ext,value});
   await snap(ext+'-summary');
  }
  await page.evaluate(()=>Object.defineProperty(navigator.clipboard,'writeText',{value:async t=>window.copied=t,configurable:true}));
  await page.click('#ma-copy');
  const copied=await page.evaluate(()=>window.copied);
  assert.match(copied,/\[2쪽\].*동의서/);
  assert.doesNotMatch(copied,/010-0000|sample@example/);
  await pressed(2);
  await page.click('#ma-list .ma-line button');
  await page.waitForFunction(()=>document.querySelector('#sb-page').textContent.includes('2 / 2'));
  await tick();assert.ok(!await page.$('#moa-analysis[open]'));
  assert.equal(await page.$eval('#moa-document-state',e=>e.dataset.dirty),'false');
  await open();await ready();
  if(real)assert.equal(await text('text'),records.at(-1).value);
  await page.$eval('#ma-end',e=>{e.value='1';e.dispatchEvent(new Event('input',{bubbles:true}))});
  await page.click('#ma-read');await ready();
  await pressed(2);assert.match(await text('list'),/찾지 못/);
  assert.equal(await text('text'),'');
  await page.keyboard.press('Escape');await tick();
  passed.push(ext);
 }
 if(!real){
   await start('hwpx');
   await page.setViewport({width:390,height:844});await pressed(2);await snap('narrow');
   assert.ok(await page.$eval('#moa-analysis',e=>e.scrollWidth<=e.clientWidth+1));
   await page.evaluate(()=>Object.defineProperty(navigator,'gpu',{value:undefined}));
   await page.click('#ma-generate');await tick();assert.match(await text('status'),/사용할 수 없/);
   assert.match(await text('list'),/17:00/);
   await page.keyboard.press('Escape');await tick();
   await page.setViewport({width:1440,height:1000});
   await reset();await open();await message('글자가 없습니다');
   await page.keyboard.press('Escape');await tick();await page.keyboard.sendCharacter('수요 조사를 진행합니다.');await tick();
   await open();await ready();assert.match(await text('list'),/수요 조사/);
   await page.keyboard.press('Escape');await tick();await page.keyboard.sendCharacter(' 추가 요청 사항입니다.');await tick();
   await open();await ready();assert.match(await text('list'),/추가 요청/);
   assert.equal(await page.$eval('#moa-document-state',e=>e.dataset.dirty),'true');
   assert.deepEqual(requests,[]);
   passed.push('empty, unsupported, narrow, edited');
 }
 assert.deepEqual(errors,[]);
 assert.ok(traffic.every(r=>r.started&&r.method==='GET'&&!r.body));
 assert.ok(requests.every(url=>/^https:\/\/(huggingface\.co|[\w.-]+\.hf\.co)\//.test(url)));
} catch(e) {
 console.log(errors,await text('status'),await text('message'));await snap('error');throw e;
} finally {
 await writeFile(out+'result.json',JSON.stringify({baseUrl,passed,errors,requests:requests.map(s=>new URL(s).origin),records,traffic},null,2));await browser.close();
}
