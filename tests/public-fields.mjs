import {startSession} from './editor-session.mjs';
import {resolve} from 'node:path';
const {baseUrl,out,page,browser,requests,errors,reset,tick,openFile,HwpDocument,readFile,writeFile,assert}=await startSession('../output/phase9/public/');
const result=[];
try {
  assert.ok(baseUrl.startsWith('http://127.0.0.1:'));
  for(const {id,path} of JSON.parse(await readFile('tests/corpus/sources.json'))){
    const doc=new HwpDocument(await readFile(path));
    const fields=JSON.parse(doc.getFieldList()).filter(f=>f.fieldType==='clickhere'&&!f.cellField);
    doc.free();
    if(!fields.length) continue;
    console.log(id,fields.length);
    await reset();
    await openFile(resolve(path));
    await page.click('#moa-nav');
    await page.click('[data-nav-tab=fields]');
    await tick();
    const entries=await page.$$('#mp-entries button');
    assert.equal(entries.length,fields.length);
    for(const button of entries){
      await button.click();await tick();
      assert.equal(await page.evaluate(()=>document.activeElement.getAttribute('aria-label')),'문서 편집 입력',id);
    }
    const empty=fields.filter(f=>!f.value.trim()).length;
    await page.click('#mp-empty');
    assert.equal((await page.$$('#mp-entries button')).length,empty);
    result.push([id,fields.length,empty]);
  }
  assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
  assert.equal(result.reduce((s,v)=>s+v[1],0),13);
  await writeFile(out+'results.json',JSON.stringify(result,null,2));
}finally{await browser.close()}
