import {startSession} from './editor-session.mjs';
import {resolve} from 'node:path';
const {page,browser,errors,openFile,path,assert,reset,baseUrl}=await startSession('../output/phase13/public/',{userDataDir:resolve('output/phase11/chrome')});
assert.ok(baseUrl.startsWith('http://127.0.0.1:'));
try{
 for(const [file,number] of [['36398366','데이터전략과-7786'],['36388853','공공감사담당관-8396']]){
  await reset();
  await openFile(path('corpus/public/seoul-'+file+'.hwpx'));
  await page.click('#moa-writing-open');await page.click('#moa-analysis-open');
  await page.waitForSelector('#ma-reply',{visible:true});await page.click('#ma-reply');
  await page.waitForSelector('#md-open',{visible:true,timeout:180000});
  const vals=await page.$$eval('#md-output textarea',els=>els.map(e=>e.value));
  console.log(file,await page.$eval('#md-state',e=>e.innerText),await page.$eval('#md-recipient',e=>e.value),vals);
  assert.ok(vals[0].includes(number));assert.match(vals[0],/2026\. 6\. 2[56]\./);
  assert.match(vals[2],/확인 필요/);
  assert.doesNotMatch(vals.slice(1).join(' '),/승인하|완료하|첨부하/);
  assert.equal(await page.$eval('#md-caption',e=>e.textContent),'AI 회신 검토');
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close()}
