import {resolve} from 'node:path';
import {startSession} from './editor-session.mjs';
const real=process.argv.includes('--model');
const {baseUrl,out,page,browser,assert,openFile,path,reset,saveBoth,requests,errors,tick,writeFile,button}=await startSession(
 '../output/phase13/'+(real?'model':'browser')+'/',real?{userDataDir:resolve('output/phase11/chrome')}:{});
const traffic=[],passed=[],records=[];
let started=false;
page.on('workercreated',async w=>{
 if(!w.url().includes('draft-worker'))return;
 w.client.on('Network.requestWillBeSent',({request:r})=>{
   const u=new URL(r.url);
   if(['http:','https:'].includes(u.protocol))traffic.push({origin:u.origin,method:r.method,body:!!r.hasPostData,started});
 });
 await w.client.send('Network.enable').catch(()=>{});
});
const snap=name=>page.screenshot({path:out+name+'.png'});
const value=id=>page.$eval('#md-'+id,e=>e.value);
const state=()=>page.$eval('#md-state',e=>e.textContent);
const body=()=>page.$$eval('#md-output textarea',els=>els.map(e=>e.value));
const set=async(id,text)=>page.$eval('#md-'+id,(e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));},text);
const ready=async()=>{await page.waitForSelector('#md-open',{visible:true,timeout:240000});await tick()};
const analyze=async()=>{
 await page.click('#moa-writing-open');await page.click('#moa-analysis-open');
 await page.waitForSelector('#ma-reply',{visible:true});
};
const reply=async()=>{
 started=true;
 await page.click('#ma-reply');await page.waitForSelector('#moa-draft[open][data-reply]');
 await ready();
};
const noGPU=()=>page.evaluate(()=>Object.defineProperty(navigator,'gpu',{value:undefined,configurable:true}));
try{
 for(const ext of ['hwp','hwpx']){
  started=false;await reset();
  if(!real)await noGPU();
  await openFile(path('../output/phase12/examples/독서교실-안내.'+ext));
  await analyze();await snap(ext+'-analysis');
  await reply();
  const initial=await body(),heading=await value('title');
  console.log(ext,await state(),initial);
  assert.match(heading,/독서.*회신/);assert.equal(await value('recipient'),'지역문화센터');
  assert.match(initial[0],/관련.*독서 교실/);
  assert.match(initial[2],/확인 필요/);
  assert.doesNotMatch(initial.join(' '),/제출했습니다|첨부|완료|제출 기한|010-0000|sample@example/);
  assert.equal(await page.$eval('#moa-document-state',e=>e.dataset.dirty),'false');
  await snap(ext+'-initial');
  if(real){
    assert.ok(await page.$eval('#md-caption',e=>e.textContent==='AI 회신 검토'));
    assert.match(initial.slice(1).join(' '),/독서|신청서|동의서/);
    await set('notes','참여 희망자 12명. 보호자 동의서는 취합 중.');
    await page.click('#md-generate');await ready();
    console.log(ext,await state(),await body());
    const text=(await body())[2];
    assert.match(text,/12명/);assert.match(text,/취합\s*중/);
    assert.doesNotMatch(text,/첨부|완료|202[67]/);
  }else{
    assert.match(await state(),/WebGPU/);
    await set('output label:last-child textarea','참여 희망자는 12명입니다. 보호자 동의서는 취합 중입니다.');
  }
  await set('office','한빛도서관');await set('issuer','한빛도서관장');
  assert.equal(await value('attachment'),'');
  await page.click('#md-confirm');
  if(ext==='hwpx')await set('attachment','참가 신청서 1부');
  else await set('author','운영팀');
  assert.ok(await page.$eval('#md-open',e=>e.disabled));
  const final=await body();records.push({ext,initial,final});
  await snap(ext+'-review');
  await page.click('#md-confirm');await page.click('#md-open');
  await page.waitForFunction(t=>document.querySelector('#moa-document-name').textContent===t+' 초안.hwp'&&document.querySelector('#moa-document-state').dataset.dirty==='true',{},heading);
  await tick();await snap(ext+'-reply');
  await saveBoth('reply-from-'+ext,(doc,fmt)=>{
    const text=JSON.parse(doc.getTextFileUnicode());
    for(const part of ['한빛도서관장',heading,'지역문화센터',...final])assert.ok(text.includes(part),part);
    assert.equal(text.includes('붙임  참가 신청서 1부'),ext==='hwpx');
    assert.equal(text.split('끝.').length,2);
    assert.doesNotMatch(text,/각 분관장|010-0000|sample@example|2027/);
    passed.push(ext+'→'+fmt);
  });
 }
 if(!real){
  await reset();await noGPU();
  await openFile(path('../output/phase12/examples/독서교실-안내.hwp'));await analyze();
  await page.$eval('#ma-start',e=>{e.value='2';e.dispatchEvent(new Event('input',{bubbles:true}));});
  await page.click('#ma-read');await page.waitForSelector('#ma-reply',{visible:true});
  await page.setViewport({width:390,height:844});
  await reply();await snap('narrow');
  assert.ok(await page.$eval('#moa-draft',e=>e.scrollWidth<=e.clientWidth+1));
  assert.equal(await value('recipient'),'');assert.doesNotMatch((await body()).join(' '),/독서/);
  assert.ok(await page.$eval('#md-excerpts',e=>e.textContent.includes('2쪽')&&!e.textContent.includes('1쪽')));
  await page.click('#md-close');await page.waitForSelector('#moa-analysis[open]');
  assert.equal(await page.$eval('#ma-start',e=>e.value),'2');
  await page.keyboard.press('Escape');await tick();
  await page.setViewport({width:1440,height:1000});
  await page.click('#moa-writing-open');await page.click('#moa-draft-open');
  assert.equal(await value('title'),'');assert.ok(await page.$eval('#md-evidence',e=>e.hidden&&!e.textContent.includes('동의서')));
  assert.ok(await page.$eval('#md-tabs',e=>!e.hidden));
  passed.push('page range, narrow, close, no leakage');
  await reset();await noGPU();await page.keyboard.sendCharacter('문화 행사 참여 인원을 알려 주시기 바랍니다.');await tick();
  await analyze();await reply();
  await set('output label:last-child textarea','수정한 답변입니다.');
  await page.click('#md-confirm');await page.click('#md-open');await button('취소','.modal-overlay');
  await page.waitForSelector('#moa-draft[open]');
  assert.equal((await body())[2],'수정한 답변입니다.');
  await page.click('#md-close');await page.keyboard.press('Escape');await tick();
  await saveBoth('original',d=>assert.equal(JSON.parse(d.getTextFileUnicode()),'문화 행사 참여 인원을 알려 주시기 바랍니다.'));
  passed.push('cancel preserves edits and original');
  await reset();await openFile(path('../output/phase12/examples/독서교실-안내.hwp'));await analyze();
  await page.evaluate(()=>Object.defineProperty(navigator,'gpu',{value:{requestAdapter:()=>new Promise(()=>{})}}));
  await page.click('#ma-reply');await page.waitForSelector('#md-stop',{visible:true});await page.click('#md-stop');await ready();
  assert.match(await state(),/중지/);assert.match((await body())[0],/독서/);
  passed.push('stop');
  assert.deepEqual(requests,[]);
 }
 assert.deepEqual(errors,[]);
 assert.ok(traffic.every(r=>r.started&&r.method==='GET'&&!r.body));
 assert.ok(requests.every(url=>/^https:\/\/(huggingface\.co|[\w.-]+\.hf\.co)\//.test(url)));
 console.log(passed);
} catch(e) {
 console.log(errors,await state(),await body());await snap('error');throw e;
} finally {
 await writeFile(out+'result.json',JSON.stringify({baseUrl,passed,errors,requests:requests.map(s=>new URL(s).origin),records,traffic},null,2));
 await browser.close();
}
