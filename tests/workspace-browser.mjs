import {startSession} from './editor-session.mjs';
const {baseUrl,out,page,browser,requests,errors,cdp,button,save,editor,ready,reset,quick,tick,saveBoth,openFile,path,HwpDocument,readFile,writeFile,assert}=await startSession('../output/phase7/workspace/');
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
const snap=async name=>{await tick();await page.screenshot({path:out+name+'.png'})};
const shortcut=async (key,alt=true,mod='Meta')=>{
  await page.keyboard.down(mod);
  if(alt)await page.keyboard.down('Alt');
  await page.keyboard.press(key);
  if(alt)await page.keyboard.up('Alt');
  await page.keyboard.up(mod);await tick();
};
const value=selector=>page.$eval(selector,e=>e.value);
const change=async (selector,text)=>{await page.$eval(selector,(e,v)=>{
  e.value=v;e.dispatchEvent(new Event('change',{bubbles:true}));
},text);await tick()};
const waitPage=n=>page.waitForFunction(n=>document.querySelector('#mp-page').value===String(n),{},n);
const selectAll=()=>shortcut('a',false);
tests.navigation=async()=>{
  const doc=HwpDocument.createEmpty();doc.createBlankDocument();
  for(let p=0;p<12;p++){
    if(p)doc.splitParagraph(0,p-1,doc.getParagraphLength(0,p-1));
    doc.insertText(0,p,0,'자료 '+(p+1)+' 검토');
    if(p)doc.applyParaFormat(0,p,JSON.stringify({pageBreakBefore:true}));
  }
  doc.addBookmark(0,4,0,'검토 지점');
  const file=out+'pages.hwp';await writeFile(file,doc.exportHwp());doc.free();
  await openFile(file);await page.click('#moa-nav');await tick();
  assert.equal(await page.$$eval('#mp-entries button',els=>els.length),10);
  await page.click('[data-batch="1"]');await page.click('#mp-entries button:last-child');await waitPage(12);
  await page.keyboard.sendCharacter('끝');await tick();
  await page.click('[data-step="-1"]');await waitPage(11);
  await page.focus('#mp-page');await set('#mp-page','3');await page.keyboard.press('Enter');await waitPage(3);await tick();
  await page.keyboard.sendCharacter('셋');await tick();
  await page.click('[data-nav-tab=marks]');
  await page.focus('#mp-filter');await page.keyboard.sendCharacter('검토');await page.click('#mp-entries button');
  await tick();await page.keyboard.sendCharacter('책');await tick();
  await page.click('[data-nav-tab=pages]');await waitPage(5);await snap('pages');
  await saveBoth('navigation',doc=>{
    for(const [p,word] of [[11,'끝'],[2,'셋'],[4,'책']])assert.equal(doc.getTextRange(0,p,0,1),word);
  });
};
tests.outline=async()=>{
  await make('report');await shortcut('1');
  await page.click('[data-nav-tab=outline]');await page.waitForSelector('#mp-entries button:nth-child(5)');
  assert.equal(await page.$$eval('#mp-entries [aria-current]',els=>els.length),1);
  await snap('outline');
  await page.focus('#mp-filter');await page.keyboard.sendCharacter('추진 현황');
  assert.equal(await page.$$eval('#mp-entries button',els=>els.length),1);
  await page.keyboard.press('Enter');await tick();await page.keyboard.sendCharacter('수정 ');await tick();
  await page.waitForFunction(()=>document.querySelector('#mp-entries').textContent.includes('수정 추진 현황'));
  await quick('실행 취소');
  await page.waitForFunction(()=>document.querySelector('#mp-entries button')&&!document.querySelector('#mp-entries').textContent.includes('수정'));
  await page.click('#mp-entries button');await page.keyboard.sendCharacter('최종 ');
  await saveBoth('outline',d=>assert.equal(d.getTextRange(0,4,0,8),'최종 추진 현황'));
};
tests.properties=async()=>{
  await page.keyboard.sendCharacter('속성 패널 검증');await selectAll();await shortcut('2');
  await page.waitForSelector('#mp-size:enabled');
  await page.click('[data-prop=bold]');await tick();
  assert.equal(await page.$eval('[data-prop=bold]',e=>e.ariaPressed),'true');
  await change('#mp-size','16');await change('#mp-color','#923021');
  await page.click('[data-align=center]');await change('#mp-spacing','180');
  await snap('properties');
  await saveBoth('properties',doc=>{
    const c=JSON.parse(doc.getCharPropertiesAt(0,0,1)),p=JSON.parse(doc.getParaPropertiesAt(0,0));
    assert.equal(c.bold,true);assert.equal(c.fontSize,1600);assert.equal(c.textColor.toLowerCase(),'#923021');
    assert.equal(p.alignment,'center');assert.equal(p.lineSpacing,180);
  });
};
tests.styles=async()=>{
  await make('report');await page.click('#moa-props');await tick();
  const id=await page.$eval('#mp-style',s=>[...s.options].find(o=>o.text==='모아글 항목 제목').value);
  await page.select('#mp-style',id);await tick();
  await page.keyboard.down('Shift');await page.keyboard.press('End');await page.keyboard.up('Shift');
  await page.select('#mp-font','돋움');await tick();
  await snap('style');
  await saveBoth('style',doc=>{
    assert.equal(JSON.parse(doc.getStyleAt(0,0)).name,'모아글 항목 제목');
    assert.equal(JSON.parse(doc.getCharPropertiesAt(0,0,1)).fontFamily,'돋움');
  });
};
tests.palette=async()=>{
  await shortcut('/',false);await page.waitForSelector('#moa-commands[open]');
  await snap('commands');await page.keyboard.sendCharacter('맞춤');
  await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');await tick();
  assert.equal(await value('#moa-zoom'),'fitPage');
  await shortcut('3');assert.equal(await value('#moa-zoom'),'fitWidth');
  const wide = await page.$eval('#sb-zoom-val',e=>parseInt(e.textContent));
  await page.click('#moa-nav');
  await page.waitForFunction(n=>parseInt(document.querySelector('#sb-zoom-val').textContent)<n,{},wide);
  await page.click('#moa-nav');
  await page.waitForFunction(n=>parseInt(document.querySelector('#sb-zoom-val').textContent)===n,{},wide);
  await shortcut('4',true,'Control');assert.equal(await value('#moa-zoom'),'fitPage');
  await page.select('#moa-zoom','125');await tick();assert.equal(await value('#moa-zoom'),'125');
  assert.equal(await page.$eval('#sb-zoom-val',e=>e.textContent),'125%');
  await page.click('#moa-command-open');await page.keyboard.sendCharacter('없는명령');await page.keyboard.press('Enter');
  assert.ok(await page.$('#moa-commands[open]'));await page.keyboard.press('Escape');
  assert.equal(await page.$('#moa-commands[open]'),null);
  await shortcut('1',true,'Control');assert.equal(await page.evaluate(()=>document.activeElement.id),'mp-page');await page.click('[data-nav-tab=outline]');await page.focus('#mp-filter');
  await shortcut('/',false);assert.equal(await page.$('#moa-commands[open]'),null);
  await page.focus(editor);await page.$eval(editor,e=>e.dispatchEvent(new KeyboardEvent('keydown',{key:'/',code:'Slash',metaKey:true,isComposing:true,bubbles:true})));
  assert.equal(await page.$('#moa-commands[open]'),null);
  assert.equal(await page.$eval('#moa-document-state',e=>e.dataset.dirty),'false');
};
tests.publicDocuments=async()=>{
  await openFile(path('corpus/public/archive-21868765.hwp'));
  await page.click('#moa-nav');await page.click('#mp-entries button:nth-child(2)');
  await waitPage(2);
  assert.ok(await page.$eval('#mp-notice',e=>!e.hidden && e.textContent.includes('화면만')));
  assert.equal(await page.$eval('#moa-document-state',e=>e.dataset.dirty),'false');
  await openFile(path('corpus/public/boseong-minwon01_261012.hwpx'));
  await page.waitForFunction(()=>document.querySelector('#mp-page').max==='12');
  await page.click('[data-nav-tab=marks]');
  await page.waitForFunction(()=>document.querySelector('#mp-entries').textContent.includes('정보통신 사용전 검사신청'));
  assert.ok(await page.$eval('#mp-notice',e=>e.hidden));
  await page.click('#mp-entries button');await tick();
  assert.equal(await page.$eval('#moa-document-state',e=>e.dataset.dirty),'false');
};
tests.narrow=async()=>{
  await make('report');
  try {
    await page.setViewport({width:390,height:844});await page.click('#moa-nav');
    await page.click('[data-nav-tab=outline]');await snap('mobile');
    assert.ok(await page.$eval('#side-panel-host',e=>e.getBoundingClientRect().right<=innerWidth));
    await page.click('#mp-entries button');await tick();
    assert.ok(await page.$eval('#side-panel-host',e=>e.hidden));
    await page.click('#moa-props');await page.click('#side-panel-host .spl-close');await tick();
    assert.ok(await page.$eval('#side-panel-host',e=>e.hidden));
  } finally {await page.setViewport({width:1440,height:1000})}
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
