import {startSession} from './editor-session.mjs';
const {baseUrl,out,page,browser,requests,errors,reset,quick,tick,saveBoth,assert,writeFile,openFile,path}=await startSession('../output/phase10/browser/');
const passed=[];
const press=key=>page.keyboard.press(key);
const type=async text=>{await page.keyboard.sendCharacter(text);await tick()};
const open=async()=>{
  await page.click('#moa-writing-open');await page.waitForSelector('#moa-writing[open]');
  console.log(await page.$eval('#moa-writing',d=>d.innerText.slice(0,185)));
};
const close=async()=>{await press('Escape');await tick()};
const snap=async name=>page.screenshot({path:out+name+'.png'});
const preview=()=>page.$eval('#mw-preview',el=>el.textContent);
const apply=async()=>{
  await page.click('#mw-apply');await tick();
  assert.equal(await page.$('dialog[open]'),null,await page.$eval('#mw-alert',e=>e.innerText));
  assert.equal(await page.$eval('#moa-document-state',e=>e.dataset.dirty),'true');
};
const copies=async(name,text)=>saveBoth(name,doc=>assert.equal(JSON.parse(doc.getTextFileUnicode()),text));
try{
 await reset();
 const original='📌 금일 기안문을 결제해 주세요. 몇일 전 사전에 미리 안내했습니다. 문의 010-0000-1234';
 await type(original);
 await open();await snap('review');
 assert.ok(!await page.$eval('#moa-writing',el=>el.textContent.includes('010-0000')));
 assert.equal(await preview(),'📌 오늘 기안문을 결재해 주시기 바랍니다. 며칠 전 미리 안내했습니다. 문의 ••••');
 await page.click('#mw-toggle');
 assert.ok(await page.$eval('#mw-apply',b=>b.disabled));
 await page.click('#mw-toggle');
 await page.click('#mw-options input');
 await page.click('[data-kind="개인정보"] input');
 const final='📌 금일 기안문을 결재해 주시기 바랍니다. 며칠 전 미리 안내했습니다. 문의 [전화번호]';
 assert.equal(await preview(),final);
 await apply();await quick('실행 취소');await copies('undo',original);
 await quick('다시 실행');await copies('approved',final);
 passed.push('preview, opt-in redaction, undo, redo and round trip');
 await reset();
 await type('몇일 전 회의에 와 주세요.');
 await page.keyboard.down('Shift');
 for(const c of '회의에 와 주세요.')await press('ArrowLeft');
 await page.keyboard.up('Shift');
 await open();assert.equal(await preview(),'회의에 참석해 주시기 바랍니다.');
 await apply();await copies('range','몇일 전 회의에 참석해 주시기 바랍니다.');
 passed.push('selection scope');
 await reset();
 await page.click('button[data-cmd="table:create"]');await page.click('[data-row="1"][data-col="1"]');
 await type('참석 여부를 알려 주세요.');await open();
 assert.equal(await preview(),'참석 여부를 회신해 주시기 바랍니다.');
 await apply();
 await saveBoth('cell',doc=>{
    assert.equal(JSON.parse(doc.getObjectCount()).tables,1);
    assert.ok(doc.getTextFileText().includes('참석 여부를 회신해 주시기 바랍니다.'));
 });
 passed.push('cell');
 await reset();
 await page.setViewport({width:390,height:844});
 await type('신청서를 내일까지 보내 주세요. 담당자 test@example.org');
 await open();await snap('mobile');
 assert.equal(await preview(),'신청서를 내일까지 제출해 주시기 바랍니다. 담당자 ••••');
 assert.ok(await page.$eval('#moa-writing',d=>d.scrollWidth<=d.clientWidth&&d.getBoundingClientRect().right<=innerWidth));
 await apply();await copies('private','신청서를 내일까지 제출해 주시기 바랍니다. 담당자 test@example.org');
 passed.push('narrow, preserve unselected private value');
 await page.setViewport({width:1440,height:1000});
 await reset();
 await type('제출 기한 2026. 12. 16.(금) 18:00까지');
 await open();
 assert.ok(await page.$eval('#mw-apply',b=>b.disabled));
 await page.click('#mw-options input');await apply();
 await copies('weekday','제출 기한 2026. 12. 16.(수) 18:00까지');
 passed.push('opt-in weekday only');
 await reset();await type('몇일');await press('Enter');await type('금일');
 await page.keyboard.down('Shift');for(let i=0;i<4;i++)await press('ArrowLeft');await page.keyboard.up('Shift');
 await open();assert.ok(await page.$eval('#mw-apply',e=>e.hidden));await close();
 await copies('multi','몇일\r\n금일');passed.push('reject multi-paragraph range');
 await reset();await open();await snap('empty');assert.ok(await page.$eval('#mw-apply',e=>e.hidden));await close();
 await type('안내합니다.');await open();assert.ok(await page.$eval('#mw-apply',e=>e.disabled));await close();
 passed.push('empty, no suggestion');
 await reset();
 for (const ext of ['hwp','hwpx']) {
   await reset();await openFile(out+'undo-'+ext+'.'+ext);
   await open();
   assert.ok((await preview()).includes('기안문을 결재해 주시기 바랍니다.'));
   await page.click('#mw-options input');
   await page.click('[data-kind="개인정보"] input');
   await apply();await copies('reopened-'+ext,final);
 }
 passed.push('reopen both file formats and export to both');
 await reset();
 await page.evaluate(()=>{
   const data=new DataTransfer();
   data.setData('text/html','<b>담당</b> 몇일 뒤 <i>제출</i>');
   data.setData('text/plain','담당 몇일 뒤 제출');
   document.activeElement.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,cancelable:true}));
 });
 await tick();await open();await apply();
 await saveBoth('styles',doc=>{
   assert.equal(JSON.parse(doc.getTextFileUnicode()),'담당 며칠 뒤 제출');
   assert.ok(JSON.parse(doc.getCharPropertiesAt(0,0,0)).bold);
   assert.ok(JSON.parse(doc.getCharPropertiesAt(0,0,9)).italic);
 });
 passed.push('adjacent styles');
 await reset();
 await openFile(path('../output/phase9/fixtures/form.hwp'));
 await page.click('#moa-nav');await page.click('[data-nav-tab=fields]');
 await page.waitForSelector('#mp-entries button');await page.click('#mp-entries button');
 await open();assert.ok(await page.$eval('#mw-alert',e=>!e.hidden));await close();
 passed.push('preserve clickhere');
 assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
} catch(e) {
 console.log('failed',passed,errors,requests.slice(0,2));
 await snap('error');throw e;
}finally{
 await writeFile(out+'results.json',JSON.stringify({baseUrl,passed,errors,requests},null,2));await browser.close()
}
