import {startSession} from './editor-session.mjs';
const {page,browser,assert,reset,openFile,path,errors,requests}=await startSession('../output/phase12/range/');
page.setDefaultTimeout(60000);
try{
  await reset();
  await openFile(path('corpus/public/boseong-minwon03_261012.hwpx'));
  await page.click('#moa-writing-open');
  await page.click('#moa-analysis-open');
  const ready=()=>page.waitForSelector('#ma-results',{visible:true});
  await ready();
  const end=+await page.$eval('#ma-end',e=>e.value);
  assert.ok(end>150);
  console.log(end,await page.$eval('#ma-evidence-name',e=>e.textContent));
  await page.$eval('#ma-start',(e,n)=>{e.value=String(n);e.dispatchEvent(new Event('input',{bubbles:true}));},end-2);
  await page.click('#ma-read');
  await ready();
  const pages=await page.$$eval('#ma-input button',bs=>bs.map(b=>parseInt(b.textContent)));
  console.log(pages);
  assert.ok(pages.length>0&&pages.every(p=>p>=end-2 && p<=end));
  assert.deepEqual(errors,[]);
  assert.deepEqual(requests,[]);
} finally { await browser.close(); }
