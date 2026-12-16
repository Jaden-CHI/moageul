import {startSession} from './editor-session.mjs';
import {resolve} from 'node:path';
const liveModel=process.argv.includes('--model');
const {baseUrl,out,page,browser,button,requests,errors,reset,tick,saveBoth,assert,writeFile}=await startSession(
 '../output/phase11/'+(liveModel?'model':'manual')+'/',liveModel?{userDataDir:resolve('output/phase11/chrome')}:{});
const passed=[],traffic=[],samples={};
let started=false;
page.on('workercreated',async w=>{
 if(!w.url().includes('draft-worker'))return;
 const c=w.client;
 c.on('Network.requestWillBeSent',({request:r})=>{
   const u=new URL(r.url);
   if(!['http:','https:'].includes(u.protocol))return;
   traffic.push({origin:u.origin,path:u.hostname==='huggingface.co'?u.pathname.split('/').pop():undefined,method:r.method,started,body:!!r.hasPostData});
 });
 await c.send('Network.enable').catch(()=>{});
});
const snap=name=>page.screenshot({path:out+name+'.png'});
const set=async(id,text)=>page.$eval(id,(e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));},text);
const launch=async kind=>{
 await page.click('#moa-office-open');await page.click('#md-office-open');
 await page.waitForSelector('#moa-draft[open]');await page.click('[data-draft='+kind+']');await page.click('#md-example');
};
const read=()=>page.$$eval('#md-output textarea',els=>els.map(e=>e.value));
const title=()=>page.$eval('#md-title',e=>e.value);
const check=async()=>{
 assert.equal(await page.$eval('#md-open',b=>b.disabled),true);
 await page.click('#md-confirm');
 await page.click('#md-open');
};
try{
 if(liveModel&&process.argv.includes('--fresh')){
   await reset();await launch('letter');await page.click('#md-model summary');await page.click('#md-remove');
   await page.waitForFunction(()=>document.querySelector('#md-state').textContent.includes('삭제했습니다'));
   const remain=await page.evaluate(async()=>{
     let count=0;
     for(const n of await caches.keys()){
       const c=await caches.open(n);
       count+=(await c.keys()).filter(r=>r.url.includes('Qwen3-1.7B')).length;
     }
     return count;
   });
   assert.equal(remain,0);
   console.log('cache cleared');
 }
 for(const kind of ['letter','report','minutes']){
   await reset();await launch(kind);
   const file=await title();
   if(kind==='letter'){
     await page.click('#md-meta summary');
     await set('#md-office','문화과');await set('#md-issuer','문화과장');await set('#md-recipient','각 분관장');
     await page.click('#md-meta summary');await snap('start');
   }
   if(liveModel){
     started=true;console.log('start',kind);
     await page.click('#md-generate');
     await page.waitForFunction(()=>!document.querySelector('#md-open').hidden ||
        (!document.querySelector('#md-generate').hidden&& /못했|실패|사용할 수 없/.test(document.querySelector('#md-state').textContent)),{timeout:240000});
     const values=await read();
     console.log(kind,values);
     assert.equal(values.length,kind==='letter'?3:4);
     samples[kind]=values;
     assert.ok(values.some(x=>/[가-힣]/.test(x)&&x!=='[확인 필요]'));
   }else{
     await page.click('#md-manual');
     await set('#md-output textarea','직접 작성한 본문입니다.');
   }
   await snap(kind);
   await page.click('#md-confirm');
   await set('#md-output textarea',(await read())[0]+' 검토 완료.');
   const validated=await read();
   await check();
   await page.waitForFunction(n=>document.querySelector('#moa-document-name').textContent===n+' 초안.hwp'&&document.querySelector('#moa-document-state').dataset.dirty==='true',{},file);
   await tick();await snap(kind+'-doc');
   await saveBoth(kind,(doc,fmt)=>{
     const txt=JSON.parse(doc.getTextFileUnicode());
     for(const s of [file,...validated.filter(Boolean)]) assert.ok(txt.includes(s),fmt+' '+s);
     if(kind==='letter')assert.ok(txt.includes('각 분관장')&&txt.includes('문화과장')&&txt.includes('끝.'));
     else assert.ok(txt.includes(kind==='report'?'추진 현황':'결정 사항'));
     assert.ok(doc.pageCount()>=1);
     passed.push([kind,fmt]);
   });
 }
 assert.deepEqual(errors,[]);
 assert.ok(traffic.every(r=>r.started&&r.method==='GET'&&!r.body));
 assert.ok(requests.every(url=>/^https:\/\/(huggingface\.co|[\w.-]+\.hf\.co)\//.test(url)));
} catch (e) {
 console.log(errors,await page.evaluate(()=>[document.querySelector('#md-state').textContent,document.querySelector('.dialog-wrap')?.innerText?.slice(-140)]));
 await snap('error');throw e;
} finally {
 await writeFile(out+'result.json',JSON.stringify({baseUrl,passed,errors,requests:requests.map(s=>new URL(s).origin),samples,traffic},null,2));
 await browser.close();
}
