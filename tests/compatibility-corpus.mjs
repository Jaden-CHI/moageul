import fs from 'node:fs';import {spawnSync} from 'node:child_process';
const rows=JSON.parse(fs.readFileSync('tests/corpus/sources.json','utf8'));const results=[];
for(const row of rows){
 const r=spawnSync(process.execPath,['tests/compatibility-worker.mjs',JSON.stringify(row)],{encoding:'utf8',timeout:180000,maxBuffer:5*1024*1024});
 let result;try{if(r.status!==0)throw Error(r.error?.message||r.stderr||`exit ${r.status}`);result=JSON.parse(r.stdout.trim().split('\n').at(-1));}catch(e){result={id:row.id,error:String(e)};}
 results.push(result);console.log(row.id,result.error||`${result.inputPages} pages; ${result.outputs.filter(o=>o.textEqual).length}/4 text roundtrips; loss ${result.outputs.map(o=>o.lossCount??'error').join('/')}`);
}
fs.mkdirSync('output/compatibility',{recursive:true});fs.writeFileSync('output/compatibility/engine-results.json',JSON.stringify({date:new Date().toISOString(),scope:'rhwp WASM; Unicode, object counts, rendered page structure, grid, image hashes; no independent renderer equivalence implied',results},null,2));
if(results.some(r=>r.error||!r.editableTextUnchanged||r.outputs.length!==4||r.outputs.some(o=>o.error||!o.textEqual||!o.markerPreserved||!o.formatCorrect||!o.originalTextPreserved||o.lossCount!==0)))process.exitCode=1;
