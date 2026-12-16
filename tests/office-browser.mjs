import puppeteer from '../rhwp-studio/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import {readFile,writeFile,mkdir,stat,rm} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import init,{HwpDocument} from '../pkg/rhwp.js';
const path = name => fileURLToPath(new URL(name,import.meta.url));
const baseUrl=(process.env.MOAGEUL_TEST_URL || 'http://127.0.0.1:7810/').replace(/\/?$/, '/');
const out=path(process.env.MOAGEUL_TEST_OUTPUT || '../output/phase6/office/'); await mkdir(out,{recursive:true});
await init({module_or_path:await readFile(path('../pkg/rhwp_bg.wasm'))});
const browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
const page=await browser.newPage(); await page.setViewport({width:1440,height:1000});
const requests=[],errors=[];
page.on('request',r=>{if(/^https?:/.test(r.url()) && !r.url().startsWith(baseUrl) && r.url()!==baseUrl.slice(0,-1))requests.push(r.url());});
page.on('pageerror',e=>errors.push(e.message));
page.on('dialog',d=>d.accept());
const cdp=await page.createCDPSession();
await cdp.send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:out});
async function button(text,scope='dialog[open]') {
 const selector=`${scope} button`;
 const handle=await page.waitForFunction((selector,text)=>[...document.querySelectorAll(selector)].find(b=>b.textContent.trim()===text),{},selector,text);
 await handle.asElement().click(); await handle.dispose();
}
async function save(format,name) {
 console.log('Download flow',name);
 await page.click('[data-moa-command="file:save"]');
 await page.waitForSelector('#moa-save-name');
 await page.$eval('#moa-save-name',(el,value)=>{el.value=value;},name);
 await page.select('#moa-save-format',format);
 await button('다운로드 준비');
 await page.waitForSelector('a.moa-download');
 assert.equal(await page.$eval('dialog[open] .moa-primary',e=>e.disabled),true);
 const file=out+name+'.'+format; await rm(file,{force:true});
 await page.click('a.moa-download');
 const deadline=Date.now()+15000;
 while(true){try{if((await stat(file)).size>0)break;}catch{} if(Date.now()>deadline)throw Error('download timeout');await new Promise(r=>setTimeout(r,100));}
 await button('다운로드 완료 확인');
 await page.waitForFunction(()=>document.getElementById('moa-document-state').textContent==='사본 저장 확인됨');
 return file;
}
page.setDefaultTimeout(16000);
const editor='textarea[aria-label="문서 편집 입력"]';
const ready=()=>page.waitForFunction(()=>document.documentElement.dataset.moaReady==='true');
const reset=async()=>{await page.goto(baseUrl);await ready();await page.focus(editor)};
const quick=async name=>{
  const selector=`#moa-edit button[aria-label="${name}"]:enabled`;
  await page.waitForSelector(selector,{visible:true});await page.click(selector);
};
const tick=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
const saveBoth=async (name,check)=>{
  for (const format of ['hwp','hwpx']) {
    const file=await save(format,name+'-'+format);
    const doc=new HwpDocument(await readFile(file));
    try {check(doc,format)} finally {doc.free()}
  }
};
const tab=async key=>{
  if(!await page.$('#moa-office[open]'))await page.click('#moa-office-open');
  await page.click('[data-office="'+key+'"]');
};
const set=async (selector,text)=>page.$eval(selector,(el,v)=>{
  el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}))
},text);
const render=doc=>doc.renderPageSvg(0).match(/<text[^>]*>[^<]*/g).map(a=>a.split('>').at(-1)).join('');
const make=async kind=>{
  await tab('forms');
  await page.select('#office-kind',kind);
  await set('#office-title','지역 문화 사업');
  await set('#office-owner','김담당');
  await set('#office-name','시민문화과');
  if(kind==='letter'){
    await set('#office-recipient','기획실');await set('#office-issuer','문화재단 이사장');
    await page.screenshot({path:out+'forms.png'});
  }
  await page.click('#office-forms .moa-primary');
  await page.waitForFunction(()=>document.getElementById('moa-document-name').textContent==='지역 문화 사업.hwp'&&document.getElementById('moa-document-state').dataset.dirty==='true');
  await tick();
};
const tests={};
for (const [kind,text] of Object.entries({letter:'회신 기한',minutes:'결정 사항',report:'보고 요지',plan:'소요 예산'})){
  tests[kind]=async()=>{
    await make(kind);
    await page.screenshot({path:out+kind+'.png'});
    await saveBoth(kind,doc=>{
      const plain=JSON.parse(doc.getTextFileUnicode());
      for (const value of [text,'시민문화과','김담당','지역 문화 사업']) assert.ok(plain.includes(value),value);
      const view=render(doc);
      assert.ok(view.includes('1.')&&view.includes('2.'),view);
      if(kind==='letter')assert.ok(view.includes('가.요청사항')&&view.includes('나.회신기한')&&plain.includes('기획실')&&plain.includes('문화재단 이사장'));
      assert.equal(JSON.parse(doc.getStyleAt(0,0)).name,'모아글 문서 제목');
      assert.equal(JSON.parse(doc.getCharPropertiesAt(0,0,0)).fontSize,2000);
      assert.equal(doc.pageCount(),1);
    });
  }
}
tests.cancel=async()=>{
  await page.keyboard.sendCharacter('기존 문서 유지');
  await tab('forms');await page.click('#office-forms .moa-primary');
  await button('취소','.modal-overlay');await tick();
  await saveBoth('guard',doc=>assert.equal(JSON.parse(doc.getTextFileUnicode()),'기존 문서 유지'));
};
tests.style=async()=>{
  await make('report');await tab('styles');
  await set('#office-style-name','내 제목');await page.click('#office-save-style');
  await tick();console.log('style',await page.$eval('#office-message',el=>el.textContent));
  await page.screenshot({path:out+'style.png'});
  await set('#office-style-name','내 제목');await page.click('#office-save-style');
  assert.match(await page.$eval('#office-message',el=>el.textContent),/같은 이름/);
  await page.click('#office-close');
  await page.focus(editor);await page.keyboard.press('ArrowDown');await tab('styles');
  const value=await page.$eval('#office-style',sel=>[...sel.options].find(x=>x.text==='내 제목')?.value);
  assert.ok(value);await page.select('#office-style',value);await page.click('#office-apply-style');
  await saveBoth('style',doc=>{
    assert.equal(JSON.parse(doc.getStyleAt(0,1)).name,'내 제목');
    assert.equal(JSON.parse(doc.getCharPropertiesAt(0,1,0)).fontSize,2000);
    assert.equal(JSON.parse(doc.getCharPropertiesAt(0,1,0)).bold,true);
  });
};
tests.number=async()=>{
  await page.keyboard.sendCharacter('첫 항목');await tab('lists');
  await page.select('#office-list','decimal');await set('#office-start','3');
  await page.click('#office-lists .moa-primary');
  await page.keyboard.press('End');await page.keyboard.press('Enter');await page.keyboard.sendCharacter('다음 항목');
  await tab('lists');await page.click('#office-clear-list');await tick();await quick('실행 취소');
  await saveBoth('numbers',doc=>{
    assert.equal(JSON.parse(doc.getTextFileUnicode()),'첫 항목\r\n다음 항목');
    const view=render(doc);assert.ok(view.includes('3.첫항목4.다음항목'),view);
  });
};
const preview=async (query,replacement)=>{
  await tab('find');await page.waitForSelector('#moa-preview-changes',{visible:true});
  await set('.find-dialog [aria-label="찾을 내용"]',query);
  await set('.find-dialog [aria-label="바꿀 내용"]',replacement);
  await page.click('#moa-preview-changes');await tick();
};
tests.find=async()=>{
  await page.keyboard.sendCharacter('예산 검토 및 예산 승인, 예산 집행');
  await preview('예산','사업비');
  const hits=await page.$$('.find-preview-items button:enabled');assert.equal(hits.length,3);
  await page.screenshot({path:out+'replace.png'});
  await hits[1].click();await page.click('#moa-replace-one');await tick();
  await page.keyboard.press('Escape');
  await saveBoth('one',doc=>assert.equal(JSON.parse(doc.getTextFileUnicode()),'예산 검토 및 사업비 승인, 예산 집행'));
  await preview('예산','사업비');
  assert.equal((await page.$$('.find-preview-items button')).length,2);
  await set('.find-dialog [aria-label="바꿀 내용"]','예산안');
  assert.equal((await page.$$('.find-preview-items button')).length,0);
  await page.click('#moa-preview-changes');
  await page.click('#moa-replace-all');await page.keyboard.press('Escape');await tick();
  await quick('실행 취소');
  await saveBoth('undo',doc=>assert.equal(JSON.parse(doc.getTextFileUnicode()),'예산 검토 및 사업비 승인, 예산 집행'));
  await quick('다시 실행');
  await saveBoth('all',doc=>assert.equal(JSON.parse(doc.getTextFileUnicode()),'예산안 검토 및 사업비 승인, 예산안 집행'));
};
tests.cell=async()=>{
  await page.click('button[data-cmd="table:create"]');await page.click('[data-row="1"][data-col="1"]');
  await page.keyboard.sendCharacter('담당 담당');
  await preview('담당','확인');
  const rows=await page.$$('.find-preview-items button:enabled');assert.equal(rows.length,2);
  assert.match(await rows[0].evaluate(b=>b.textContent),/표 1행 1열/);
  await rows[1].click();await page.click('#moa-replace-one');await tick();await page.keyboard.press('Escape');
  await saveBoth('cell',doc=>assert.ok(JSON.parse(doc.getTextFileUnicode()).includes('담당 확인')));
};
tests.levels=async()=>{
  await page.keyboard.sendCharacter('개요');
  await tab('lists');await page.click('#office-lists .moa-primary');
  await page.keyboard.press('End');await page.keyboard.press('Enter');await page.keyboard.sendCharacter('세부');
  await tab('lists');
  assert.equal(await page.$eval('#office-list',s=>s.value),'continue');
  await page.select('#office-level','1');await page.click('#office-lists .moa-primary');
  await page.keyboard.press('End');await page.keyboard.press('Enter');await page.keyboard.sendCharacter('추가');
  await saveBoth('levels',doc=>{
    const view=render(doc);assert.ok(view.includes('1.개요가.세부나.추가'),view);
  });
};
tests.variants=async()=>{
  await page.keyboard.sendCharacter('의결');await page.keyboard.press('Enter');await page.keyboard.sendCharacter('검토');
  await page.keyboard.down('Meta');await page.keyboard.press('a');await page.keyboard.up('Meta');
  await tab('lists');await page.select('#office-list','hangul');await page.click('#office-lists .moa-primary');
  await saveBoth('hangul',doc=>assert.match(render(doc),/가.의결나.검토/));
  await page.focus(editor);
  await page.keyboard.down('Meta');await page.keyboard.press('a');await page.keyboard.up('Meta');
  await tab('lists');await page.select('#office-list','circle');await page.click('#office-lists .moa-primary');
  await saveBoth('circle',doc=>assert.match(render(doc),/①의결②검토/));
};
tests.pages=async()=>{
  const text='ABC abc '.repeat(10);
  await page.keyboard.sendCharacter(text);await preview('ABC','');
  assert.match(await page.$eval('.find-preview strong',el=>el.textContent),/20건/);
  await button('다음 목록','.find-preview-nav');
  assert.match(await page.$eval('.find-preview-nav',el=>el.textContent),/2 \/ 3/);
  await page.click('#find-case-sensitive');await page.click('#moa-preview-changes');
  assert.match(await page.$eval('.find-preview strong',el=>el.textContent),/10건/);
  assert.equal(await page.$eval('.find-preview-items b',el=>el.textContent),'삭제');
  await page.keyboard.press('Escape');
  await saveBoth('preview',doc=>assert.equal(JSON.parse(doc.getTextFileUnicode()),text));
};
tests.narrow=async()=>{
  for (const width of [1280,900,760,640,480,390,360]){
    await page.setViewport({width,height:800});await tick();
    const sizes=await page.evaluate(()=>['#moa-bar','.moa-actions'].map(s=>{const el=document.querySelector(s);return [el.clientWidth,el.scrollWidth]}));
    console.log('layout',width,JSON.stringify(sizes));
    for(const [a,b] of sizes)assert.ok(a>=b-1);
  }
  await tab('forms');await page.screenshot({path:out+'narrow.png'});
  await page.keyboard.press('Escape');await page.setViewport({width:1440,height:1000});
};
const results={baseUrl,passed:[],errors,requests};
try {
  for(const [name,test] of Object.entries(tests)){
    if(process.env.ONLY && !process.env.ONLY.split(',').includes(name))continue;
    try{
      await reset();await test();console.log('PASS',name);results.passed.push(name);
    }catch(e){
      console.error('FAIL',name,e);
      console.log((await page.evaluate(()=>document.body.innerText)).slice(-380));
      await page.screenshot({path:out+name+'-failure.png'});process.exitCode=1;
    }
  }
  assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
}finally{await writeFile(out+'results.json',JSON.stringify(results,null,2));await browser.close()}
