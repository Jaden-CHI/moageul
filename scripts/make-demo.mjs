// Capture README demo frames from a running moageul server (npm start): start a work
// report from the built-in form, fill it in, and save it as an HWP file.
// Frames go to output/demo/; scripts/make-demo-gif.sh turns them into docs/demo.gif.
import {startSession} from '../tests/editor-session.mjs';
import {stat} from 'node:fs/promises';
const {page,browser,path,reset,tick,button,requests,errors}=await startSession('../output/demo/');
const out=path('../output/demo/');
let n=0;
const snap=async()=>{await tick();await page.screenshot({path:`${out}frame-${String(++n).padStart(2,'0')}.png`});};
const set=async(sel,text)=>page.$eval(sel,(e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));},text);
const type=async text=>{for(const ch of text)await page.keyboard.sendCharacter(ch);};
// Click the end of a line, select the last `count` characters (the form's placeholder) and type over them.
const fill=async(y,count,text)=>{
  await page.mouse.click(1000,y);await page.keyboard.press('End');
  await page.keyboard.down('Shift');for(let i=0;i<count;i++)await page.keyboard.press('ArrowLeft');await page.keyboard.up('Shift');
  await type(text);await tick();
};
try{
  await reset();
  await snap();                                                     // 1 empty editor
  await page.click('#moa-office-open');await page.click('[data-office="forms"]');
  await page.select('#office-kind','report');
  await set('#office-title','주간 업무 보고');await set('#office-owner','김모아');await set('#office-name','기획팀');
  await snap();                                                     // 2 report form
  await page.click('#office-forms .moa-primary');
  await page.waitForFunction(()=>document.getElementById('moa-document-state').dataset.dirty==='true');
  await snap();                                                     // 3 new report
  await fill(491,'[핵심 결과와 필요한 결정을 간략하게 작성하세요.]'.length,'신규 거래처 3곳과 계약을 마쳤고, 다음 주 납품 일정을 확정해야 합니다.');
  await fill(552,'[목표와 일정]'.length,'거래처 3곳 계약, 12월 셋째 주까지');
  await fill(577,'[추진 결과와 달성률]'.length,'3곳 계약 완료 (달성률 100%)');
  await snap();                                                     // 4 filled in
  await page.click('[data-moa-command="file:save"]');await page.waitForSelector('#moa-save-name');
  await page.$eval('#moa-save-name',(el,v)=>{el.value=v;},'주간 업무 보고');await page.select('#moa-save-format','hwp');
  await snap();                                                     // 5 save as HWP
  await button('다운로드 준비');await page.waitForSelector('a.moa-download');
  await snap();                                                     // 6 checked and ready
  await page.click('a.moa-download');
  const file=out+'주간 업무 보고.hwp';const deadline=Date.now()+15000;
  while(true){try{if((await stat(file)).size>0)break;}catch{} if(Date.now()>deadline)throw Error('download timeout');await new Promise(r=>setTimeout(r,100));}
  await button('다운로드 완료 확인');
  await page.waitForFunction(()=>document.getElementById('moa-document-state').textContent==='사본 저장 확인됨');
  await snap();                                                     // 7 saved
  console.log(JSON.stringify({frames:n,hwpBytes:(await stat(file)).size,externalRequests:requests,pageErrors:errors}));
}finally{await browser.close();}
