// Capture README demo frames from a running moageul server (npm start), using the
// synthetic practice letter from tests/analysis-fixtures.mjs. No GPU: the reply opens
// with the rule-based draft, so the demo never downloads the AI model.
// Frames go to output/demo/; scripts/make-demo-gif.sh turns them into docs/demo.gif.
import {startSession} from '../tests/editor-session.mjs';
const {page,browser,openFile,path,reset,tick,requests,errors}=await startSession('../output/demo/');
const out=path('../output/demo/');
let n=0;
const snap=async()=>{await tick();await page.screenshot({path:`${out}frame-${String(++n).padStart(2,'0')}.png`});};
const set=async(sel,text)=>page.$eval(sel,(e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));},text);
try{
  await reset();
  await page.evaluate(()=>Object.defineProperty(navigator,'gpu',{value:undefined,configurable:true}));
  await snap();                                                     // 1 empty editor
  await openFile(path('../output/phase12/examples/독서교실-안내.hwp'));
  await snap();                                                     // 2 received letter
  await page.click('#moa-writing-open');await page.click('#moa-analysis-open');
  await page.waitForSelector('#ma-reply',{visible:true});
  await snap();                                                     // 3 requests, deadline, documents
  await page.click('#ma-reply');await page.waitForSelector('#moa-draft[open][data-reply]');
  await page.waitForSelector('#md-open',{visible:true,timeout:60000});
  await snap();                                                     // 4 reply draft
  await set('#md-output label:last-child textarea','참여 희망자는 12명입니다. 보호자 동의서는 취합 중입니다.');
  await set('#md-office','한빛도서관');await set('#md-issuer','한빛도서관장');
  await page.click('#md-confirm');
  await snap();                                                     // 5 reviewed
  await page.click('#md-open');
  await page.waitForFunction(()=>document.querySelector('#moa-document-state').dataset.dirty==='true');
  await snap();                                                     // 6 reply opened as a new document
  console.log(JSON.stringify({frames:n,externalRequests:requests,pageErrors:errors}));
}finally{await browser.close();}
