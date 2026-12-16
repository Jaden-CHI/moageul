import puppeteer from '../rhwp-studio/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
const url=process.env.MOAGEUL_TEST_URL || 'http://127.0.0.1:7826/tools/moageul';
const out='output/editorial-'+(url.startsWith('https')?'live':'preview');
await mkdir(out,{recursive:true});
const browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
try {
 const page=await browser.newPage();
 const errors=[];
 await page.setViewport({width:1280,height:850});
 await page.goto(new URL('/tools',url).href);
 await page.waitForFunction(()=>document.querySelector('a[href="/tools/moageul"] img')?.naturalWidth>0);
 await page.screenshot({path:out+'/listing.png',clip:{x:60,y:250,width:1080,height:300}});
 await Promise.all([page.waitForNavigation(),page.click('a[href="/tools/moageul"]')]);
 assert.equal(new URL(page.url()).pathname,'/tools/moageul');
 await page.waitForSelector('html[data-moa-ready=true]');
 await page.click('.tb-paste');
 await page.waitForFunction(()=>document.body.innerText.includes('Ctrl+V 또는 ⌘V'));
 page.on('pageerror',e=>errors.push(e.message));
 for(const theme of ['light','dark']) {
  await page.setViewport({width:1440,height:900});
  await page.emulateMediaFeatures([{name:'prefers-color-scheme',value:theme}]);
  await page.goto(url);
  await page.waitForSelector('html[data-moa-ready=true]');
  await page.waitForFunction(()=>document.querySelector('.moa-brand img').naturalWidth>0);
  await page.screenshot({path:out+'/'+theme+'.png',clip:{x:0,y:0,width:1440,height:400}});
  await page.click('[data-moa-command="file:save"]');
  await page.waitForSelector('#moa-save-name');
  await page.screenshot({path:out+'/'+theme+'-save.png',clip:{x:425,y:140,width:590,height:620}});
  await page.keyboard.press('Escape');
  await page.waitForSelector('dialog[open]',{hidden:true});
  await page.click('#moa-help');
  await page.waitForSelector('#moa-help-dialog[open]');
  await page.click('#moa-help-close');
  await page.click('#toolbox-basic-toggle');
  await page.waitForSelector('#icon-toolbar',{hidden:true});
  await page.click('#toolbox-basic-toggle');
  await page.waitForSelector('#icon-toolbar',{visible:true});
  for(const width of [1280,1024,768,600,480,390,320]) {
   await page.setViewport({width,height:820});
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   const overflow=await page.evaluate(()=>['#moa-bar','#menu-bar','#style-bar','#status-bar','.moa-actions'].map(s=>[s,document.querySelector(s).scrollWidth-document.querySelector(s).clientWidth]).filter(x=>x[1]>1));
   if(overflow.length)console.log(theme,width,overflow);
   if ([390,480,600].includes(width)) {
    await page.click('[data-menu="file"] .menu-title');
    await page.waitForSelector('[data-menu="file"].open .menu-dropdown',{visible:true});
    assert.ok(await page.evaluate(()=>{
      const menu=document.querySelector('[data-menu="file"] .menu-dropdown').getBoundingClientRect();
      const bar=document.querySelector('#menu-bar').getBoundingClientRect();
      return menu.top>=bar.bottom-2 && menu.right<=innerWidth && menu.bottom<=innerHeight;
    }), 'menu fits below masthead at '+width);
    await page.keyboard.press('Escape');
   }
   if([390,320,1024].includes(width))await page.screenshot({path:out+'/'+theme+'-'+width+'.png',clip:{x:0,y:0,width,height:350}});
   assert.ok(!overflow.some(x=>x[0]==='#moa-bar'||x[0]==='.moa-actions'));
  }
 }
 assert.deepEqual(errors,[]);
 console.log('Both themes, header, save/help, toolbar toggle and narrow viewport checks passed');
} finally {await browser.close()}
