// Check for common-mode regressions, where a parser change could affect both
// sides of a save/reopen comparison equally. Pass a pristine rhwp WASM package.
import fs from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {profile,compare} from './document-profile.mjs';
import assert from 'node:assert/strict';
async function load(folder){
 const {default:init,HwpDocument}=await import(pathToFileURL(resolve(folder,'rhwp.js')));
 await init({module_or_path:fs.readFileSync(resolve(folder,'rhwp_bg.wasm'))});
 return HwpDocument;
}
const A=await load(process.argv[2] || 'output/phase2/before'), B=await load('pkg');
const results=[];
for(const row of JSON.parse(fs.readFileSync('tests/corpus/sources.json'))){
 const bytes=fs.readFileSync(row.path);
 const a=new A(bytes),b=new B(bytes);
 try{
   const diff=compare(profile(a),profile(b));
   const equal=a.getTextFileUnicode()===b.getTextFileUnicode();
   if(!equal||Object.keys(diff).length)console.log(row.id,equal,JSON.stringify(diff).slice(0,220));
   results.push({id:row.id,equal,diff});
 }finally{a.free();b.free()}
}
fs.writeFileSync('output/compatibility/input-comparison.json',JSON.stringify(results,null,2));
console.log('Compared',results.length,'original files');
assert.ok(results.every(r=>r.equal && Object.keys(r.diff).length===0));
