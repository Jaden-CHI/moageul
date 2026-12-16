import {startSession} from './editor-session.mjs';
import {resolve} from 'node:path';
const {page,browser,assert,reset,openFile,path,errors,out}=await startSession(
  '../output/phase12/notice-model/',{userDataDir:resolve('output/phase11/chrome')});
try{
  await reset();
  await openFile(path('corpus/public/moel-notice.hwpx'));
  await page.click('#moa-writing-open');
  await page.click('#moa-analysis-open');
  await page.waitForSelector('#ma-results',{visible:true});
  await page.click('#ma-generate');
  await page.waitForFunction(()=>!document.querySelector('#ma-generate').hidden,{timeout:240000});
  const text=id=>page.$eval('#ma-'+id,e=>e.textContent);
  const summary=await text('text');
  console.log(summary,await text('status'),await text('deadline'));
  await page.screenshot({path:out+'summary.png'});
  assert.match(await text('deadline'),/2쪽.*17:00/);
  assert.match(summary,/입찰|용역|제안서|홍보/);
  assert.deepEqual(errors,[]);
} finally {await browser.close();}
