import puppeteer from '../rhwp-studio/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {hwpNotice} from '../scripts/license-notices.mjs';
const base=(process.env.MOAGEUL_TEST_URL||'http://127.0.0.1:7810/').replace(/\/?$/,'/');
const out=resolve(process.env.MOAGEUL_NOTICE_DIR||'output/phase8/local');
await mkdir(out,{recursive:true});
const browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
const errors=[];
function watch(page) {
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if (r.status()>=400) errors.push([r.url(),r.status()]);});
}
try {
  const p=await browser.newPage();watch(p);
  await p.setViewport({width:1320,height:980});
  await p.goto(base);await p.waitForFunction(()=>document.documentElement.dataset.moaReady==='true');
  await p.click('[data-i18n="menu.file"]');await p.click('[data-cmd="file:about"]');
  await p.waitForSelector('.about-notice',{visible:true});
  assert.equal(await p.$eval('.about-notice',e=>e.textContent),hwpNotice);
  assert.equal(await p.$eval('.about-license-note a',e=>e.href),base+'notices.html');
  await p.screenshot({path:out+'/about.png'});await p.keyboard.press('Escape');
  await p.waitForSelector('.about-notice',{hidden:true});
  await p.click('#moa-help');await p.waitForSelector('#moa-help-dialog[open]');
  assert.equal(await p.$eval('#moa-attribution p',e=>e.innerText),hwpNotice);
  await p.screenshot({path:out+'/help.png'});
  const [notice]=await Promise.all([new Promise(r=>p.once('popup',r)),p.click('#moa-attribution a')]);
  watch(notice);await notice.waitForSelector('details.font');
  assert.equal(notice.url(),base+'notices.html');
  assert.ok(await notice.evaluate(n=>document.body.innerText.includes(n),hwpNotice));
  const rows=await notice.$$eval('details.font',els=>els.length);
  assert.equal(rows,40);
  const links=await notice.$$eval('a[href^="fonts/"]',els=>[...new Set(els.map(e=>e.href))]);
  for (let i=0;i<links.length;i+=4) {
    const statuses=await notice.evaluate(urls=>Promise.all(urls.map(async url=>{
      const r=await fetch(url);return r.ok&&!(r.headers.get('Content-Type')||'').includes('text/html')&&(await r.arrayBuffer()).byteLength>0;
    })),links.slice(i,i+4));
    assert.ok(statuses.every(Boolean),links.slice(i,i+4).join(','));
  }
  await notice.setViewport({width:390,height:844});
  await notice.click('.font summary');
  assert.ok(await notice.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await notice.screenshot({path:out+'/notices-mobile.png'});
  await notice.close();await p.bringToFront();await p.setViewport({width:390,height:844});
  await p.$eval('#moa-attribution',e=>e.scrollIntoView({block:'end'}));
  assert.ok(await p.$eval('#moa-help-dialog',e=>e.scrollWidth<=e.clientWidth+1));
  await p.screenshot({path:out+'/help-mobile.png'});
  await p.click('#moa-help-close');await p.waitForSelector('#moa-help-dialog',{hidden:true});
  assert.deepEqual(errors,[]);
  const result={base,rows,links:links.length,errors};
  await writeFile(out+'/result.json',JSON.stringify(result,null,2));
  console.log('PASS',result);
}finally{await browser.close()}
