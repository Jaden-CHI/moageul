import {startSession} from './editor-session.mjs';
const {baseUrl,out,page,browser,requests,errors,reset,quick,tick,save,HwpDocument,readFile,saveBoth,openFile,path,writeFile,assert}=await startSession('../output/phase9/fields/');
const counts=async n=>page.waitForFunction(n=>document.querySelectorAll('#mp-entries button[data-empty=true]').length===n,{timeout:4200},n);
const input=async (label,text)=>{
 const b=await page.waitForFunction(s=>[...document.querySelectorAll('#mp-entries button')].find(e=>e.innerText.includes(s)),{timeout:4500},label);
 await b.asElement().click();await tick();
 assert.equal(await page.evaluate(()=>document.activeElement.getAttribute('aria-label')),'문서 편집 입력');
 await page.keyboard.sendCharacter(text);await tick();
};
const passed=[];
const files=['form.hwp','form.hwpx'];
if(process.env.OTHER_EDITOR_COPY)files.push('other-editor.hwp');
try{
 for(const name of files){
  await reset();
  const file=name==='other-editor.hwp'?process.env.OTHER_EDITOR_COPY:path('../output/phase9/fixtures/'+name);
  await openFile(file);
  if(name.startsWith('form.')){
    const saved=await save(name.split('.')[1],'empty-form');
    const copy=new HwpDocument(await readFile(saved));
    try {
      assert.deepEqual(JSON.parse(copy.getFieldList()).map(f=>[f.name,f.value]),[['행사명',''],['비고',''],['계획명','']]);
    } finally {copy.free()}
  }
  await page.click('#moa-nav');await page.click('[data-nav-tab=fields]');
  await counts(3);await page.screenshot({path:out+name+'-start.png'});
  await page.click('#mp-empty');await input('비고','준비 완료');await counts(2);
  await quick('실행 취소');await counts(3);
  await quick('다시 실행');await counts(2);
  await input('계획명','공간 운영');await counts(1);
  await input('행사명','봄 행사');
  await page.waitForFunction(()=>document.querySelector('#mp-info').textContent.includes('모든 누름틀'),{timeout:3500});
  await page.click('#mp-empty');await tick();
  await input('행사명','여름 행사');
  await page.waitForSelector('#mp-entries button[data-empty=false]',{timeout:3500});
  await page.screenshot({path:out+name+'-filled.png'});
  await saveBoth('filled-'+name.replace('.','-'),(doc,format)=>{
    const fields=JSON.parse(doc.getFieldList());
    console.log(format,fields.map(f=>[f.name,f.value]));
    assert.deepEqual(fields.map(f=>[f.name,f.value]),[['행사명','여름 행사'],['비고','준비 완료'],['계획명','공간 운영']]);
    assert.equal(doc.pageCount(),2);
    assert.deepEqual(JSON.parse(doc.getObjectCount()),{tables:1,pictures:1,textBoxes:0});
    const table=JSON.parse(doc.getPageControlLayout(0)).controls.find(c=>c.type==='table');
    assert.equal(table.cells[0].colSpan,3);
    assert.ok(doc.getTextFileUnicode().includes('시험 자료'));
    passed.push([name,format]);
  });
 }
 await reset();
 await openFile(path('../output/phase9/fixtures/form.hwpx'));
 await page.setViewport({width:390,height:844});
 await page.click('#moa-nav');
 await page.click('[data-nav-tab=fields]');
 await counts(3);
 await page.focus('#mp-filter');
 await page.keyboard.sendCharacter('비고');
 await counts(1);
 await page.screenshot({path:out+'narrow.png'});
 assert.ok(await page.$eval('#side-panel-host',e=>e.getBoundingClientRect().right<=innerWidth));
 await input('비고','선택 확인');
 assert.ok(await page.$eval('#side-panel-host',e=>e.hidden));
 assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
} catch(e) {
 await page.screenshot({path:out+'error.png'});console.error(await page.evaluate(()=>[document.querySelector('#mp-info')?.textContent,document.querySelector('dialog[open]')?.innerText?.slice(-180)]));throw e;
}finally{
 await writeFile(out+'results.json',JSON.stringify({baseUrl,passed,errors,requests},null,2));await browser.close()
}
