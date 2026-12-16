import {checkFonts, hwpNotice, makeNotices} from '../scripts/license-notices.mjs';
import {readFileSync, mkdtempSync, rmSync, writeFileSync, cpSync, readdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';
const read = file => readFileSync(file,'utf8');
for (const file of ['README.md','rhwp-studio/index.html','rhwp-studio/src/i18n/locales/ko.ts','rhwp-studio/src/i18n/locales/en.ts']) {
  assert.ok(read(file).includes(hwpNotice),file);
}
const output = process.argv.slice(2);
for (const dir of output.length ? output : ['rhwp-studio/dist','output/web']) {
  const index = read(resolve(dir,'index.html'));
  assert.ok(index.includes(hwpNotice) && index.includes('href="'+(dir.includes('dist') ? '/' : '/tools/moageul/')+'notices.html"'));
  const js = readdirSync(resolve(dir,'assets')).find(f=>/^index-.*\.js$/.test(f));
  assert.ok(read(resolve(dir,'assets',js)).includes(hwpNotice));
  const fonts = checkFonts(resolve(dir,'fonts'));
  for (const [name,data] of Object.entries(makeNotices())) assert.equal(read(resolve(dir,name)),data,name);
  console.log(dir, fonts.length, 'font files matched and attribution present');
}
const temp = mkdtempSync(resolve(tmpdir(),'moageul-notice-'));
try {
  cpSync('assets/fonts',temp,{recursive:true});
  const [font] = checkFonts(temp);
  const license = resolve(temp,'licenses',font.licenseFiles[0]);
  const original = readFileSync(license);
  rmSync(license);
  assert.throws(()=>checkFonts(temp),{code:'ENOENT'});
  writeFileSync(license,original);
  writeFileSync(resolve(temp,font.file),'mutated');
  assert.throws(()=>checkFonts(temp),e=>e.code==='ERR_ASSERTION' && e.message.startsWith(font.file));
  writeFileSync(resolve(temp,'unknown.ttf'),'untracked');
  assert.throws(()=>checkFonts(temp),/배포 글꼴/);
  console.log('PASS missing notice, changed font and additional unlisted font rejected');
} finally { rmSync(temp,{recursive:true,force:true}); }
