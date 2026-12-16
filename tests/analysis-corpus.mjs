import init,{HwpDocument} from '../pkg/rhwp.js';import fs from 'node:fs';
import {readPage,analyze} from '../rhwp-studio/src/personal/analysis-core.ts';
await init({module_or_path:fs.readFileSync('pkg/rhwp_bg.wasm')});
const all=[];
fs.mkdirSync('output/phase12',{recursive:true});
for(const {id,path} of JSON.parse(fs.readFileSync('tests/corpus/sources.json'))){
const d=new HwpDocument(fs.readFileSync(path));
const lines=Array.from({length:d.pageCount()},(_,i)=>readPage(d,i+1)).flat();
const a=analyze(lines);
if (!lines.length || a.sources.length>16 || a.buckets.some(b=>b.some(p=>p.page<1||p.page>d.pageCount())))throw Error(id);
if(id==='moel-notice' && !a.buckets[2].some(p=>p.page===2&&p.text.includes('17:00')))throw Error('공고문 제출 기한 누락');
all.push({id,pages:d.pageCount(),lines:lines.length,table:lines.filter(r=>r.table).length,groups:a.buckets.map(b=>b.length),sources:a.sources.length});
d.free();}
fs.writeFileSync('output/phase12/public.json',JSON.stringify(all,null,2));console.log(all.length,all.reduce((s,d)=>s+d.pages,0),all.filter(d=>!d.lines).length,all.filter(d=>d.table).length);
