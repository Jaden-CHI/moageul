import {startSession} from './editor-session.mjs';
const {page,browser,baseUrl,out,errors,requests,button,tick,writeFile,saveBoth,reset,assert}=await startSession('../output/phase11/guard/');
const open=async()=>{
 await page.click('#moa-writing-open');await page.click('#moa-draft-open');
 await page.waitForSelector('#moa-draft[open]');
};
const snap=name=>page.screenshot({path:out+name+'.png'});
const passed=[];
try{
 await reset();await page.keyboard.sendCharacter('기존 문서 보존');
 await open();
 await page.click('#md-generate');
 assert.equal(await page.evaluate(()=>document.activeElement.id),'md-title');
 await page.click('#md-example');await page.click('#md-manual');
 await page.focus('#md-output textarea');await page.keyboard.sendCharacter('보존할 초안');
 await page.click('#md-confirm');await page.click('#md-open');
 await button('취소','.modal-overlay');
 await page.waitForSelector('#moa-draft[open]');
 assert.equal(await page.$eval('#md-output textarea',e=>e.value),'보존할 초안');
 await page.click('#md-close');await tick();
 await saveBoth('guard',doc=>assert.equal(JSON.parse(doc.getTextFileUnicode()),'기존 문서 보존'));
 passed.push('unsaved document and draft preserved');
 await reset();await page.setViewport({width:390,height:844});
 await open();await page.click('[data-draft="minutes"]');await page.click('#md-example');
 await page.evaluate(()=>Object.defineProperty(navigator,'gpu',{value:undefined,configurable:true}));
 await page.click('#md-generate');await tick();
 assert.ok((await page.$eval('#md-state',e=>e.innerText)).includes('직접 작성'));
 await snap('narrow');
 assert.ok(await page.$eval('#moa-draft',e=>e.scrollWidth<=e.clientWidth+1));
 await page.click('#md-manual');await tick();
 assert.ok(await page.$eval('#moa-draft',e=>e.scrollWidth<=e.clientWidth+1));
 passed.push('unsupported device and manual option');
 await page.setViewport({width:1440,height:1000});
 await reset();await open();await page.click('#md-example');
 const original=await page.$eval('#md-notes',e=>e.value);
 await page.click('#md-generate');await page.waitForSelector('#md-stop',{visible:true});await page.click('#md-stop');
 assert.equal(await page.$eval('#md-notes',e=>e.value),original);
 assert.ok(await page.$eval('#md-open',b=>b.hidden));
 passed.push('cancel model loading');
 await page.evaluate(()=>{window.Worker=class{constructor(){throw Error('refused')}}});
 await page.click('#md-generate');
 await page.waitForFunction(()=>document.querySelector('#md-state').textContent.includes('브라우저가'));
 assert.equal(await page.$eval('#md-notes',e=>e.value),original);
 passed.push('failed startup retains brief');
 assert.deepEqual(errors,[]);console.log(passed);
} catch(e){await snap('error');throw e}
finally{
 await writeFile(out+'results.json',JSON.stringify({baseUrl,passed,errors,requests:requests.map(s=>new URL(s).origin)},null,2));
 await browser.close()
}
