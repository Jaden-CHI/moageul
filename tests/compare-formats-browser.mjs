import puppeteer from '../rhwp-studio/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import init,{HwpDocument} from '../pkg/rhwp.js';
const out=resolve('output/phase8/compare');
await mkdir(out,{recursive:true});
await init({module_or_path:await readFile('pkg/rhwp_bg.wasm')});
const browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
const p=await browser.newPage();
p.setDefaultTimeout(7000);
const errors=[];
p.on('pageerror',e=>errors.push(e.message));
p.on('dialog',d=>d.accept());
try {
  await p.setViewport({width:1440,height:980});
  await p.goto('http://127.0.0.1:7810/');
  await p.waitForFunction(()=>document.documentElement.dataset.moaReady==='true');
  await p.click('[data-i18n="menu.edit"]');
  await p.click('.md-item[data-cmd="edit:compare-documents"]');
  for(const [i,ext] of ['hwp','hwpx'].entries()){
    const doc=HwpDocument.createEmpty();doc.createBlankDocument();
    const name='compare-'+i+'.'+ext;
    doc.insertText(0,0,0,'공개 시험용 문장입니다. 회의는 '+(i?'목요일':'수요일')+'에 개최합니다.');
    await writeFile(resolve(out,name),i?doc.exportHwpx():doc.exportHwp());doc.free();
    const btn=(await p.$$('.doc-compare-dialog .compare-row .dialog-btn'))[i];
    const [chooser]=await Promise.all([p.waitForFileChooser(),btn.click()]);
    await chooser.accept([resolve(out,name)]);
    await p.waitForFunction(n=>document.querySelector('.doc-compare-dialog').innerText.includes(n),{},name);
  }
  await p.click('.compare-actions button:first-child');
  await p.waitForFunction(()=>document.querySelector('.compare-actions button:last-child:enabled')||[...document.querySelectorAll('button')].some(e=>e.innerText==='대체 글꼴로 보기'));
  await p.evaluate(()=>[...document.querySelectorAll('button')].find(e=>e.innerText==='대체 글꼴로 보기')?.click());
  await p.waitForSelector('.compare-actions button:last-child:enabled');
  const result=await p.$eval('.compare-result-meta',e=>e.innerText);
  await p.click('.compare-actions button:last-child');
  await p.waitForFunction(()=>document.querySelectorAll('.compare-inspector-pane').length===2);
  await p.waitForFunction(()=>[...document.querySelectorAll('.compare-inspector-pane')].every(e=>e.querySelector('canvas')?.width>0));
  await p.screenshot({path:out+'/panes.png'});
  assert.deepEqual(errors,[]);
  console.log('PASS',result);
} catch(e){console.error(errors,await p.evaluate(()=>document.body.innerText.slice(-255)));await p.screenshot({path:out+'/error.png'});throw e;}
finally {await browser.close()}
