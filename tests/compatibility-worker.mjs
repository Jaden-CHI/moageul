import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import init,{HwpDocument} from '../pkg/rhwp.js';
import {profile,compare} from './document-profile.mjs';
const row=JSON.parse(process.argv[2]);
const out=path.resolve('output/compatibility',row.id);
fs.mkdirSync(out,{recursive:true});
await init({module_or_path:fs.readFileSync(new URL('../pkg/rhwp_bg.wasm',import.meta.url))});
const input=fs.readFileSync(row.path);
if(createHash('sha256').update(input).digest('hex')!==row.sha256)throw Error('Source checksum mismatch');
const source=new HwpDocument(input);
if(source.getSourceFormat()!==row.format)throw Error('Source format mismatch');
const rawText=source.getTextFileUnicode();
const original=profile(source);
source.convertToEditable();
const text=source.getTextFileUnicode();
const result={id:row.id,sourceFormat:row.format,inputPages:original.pages.length,objects:original.counts,
  cellBoxes:original.pages.reduce((n,p)=>n+p.cellCount,0),imageAssets:original.imageDigests.length,
  editableTextUnchanged:rawText===text,outputs:[]};
source.free();
for(const edited of [false,true]) {
 const marker='모아글호환검증 ';
 for(const format of ['hwp','hwpx']) {
  let d,again,a;
  try{
   // Start each conversion independently so a preceding export cannot affect it.
   d=new HwpDocument(input);d.convertToEditable();
   if(edited)d.insertText(0,0,0,marker);
   const expected=d.getTextFileUnicode();
   const before=profile(d);
   if(format==='hwp')result[edited?'editingChanges':'editableChanges']=compare(original,before);
   a=format==='hwp'?d.exportHwpWithReport():d.exportHwpxWithReport();
   const loss=JSON.parse(a.contentLoss()), bytes=a.takeBytes();
   const filename=(edited?'edited':'roundtrip')+'.'+format;
   fs.writeFileSync(path.join(out,filename),bytes);
   again=new HwpDocument(bytes);
   const after=again.getTextFileUnicode(), reopened=profile(again);
   result.outputs.push({format,edited,bytes:bytes.length,lossCount:loss.count,losses:loss.losses,
    textEqual:after===expected,markerPreserved:!edited||after.includes(marker),
    originalTextPreserved:edited?after.replace(marker,'')===text:after===text,
    formatCorrect:again.getSourceFormat()===format,pages:reopened.pages.length,
    beforePages:before.pages.length,sections:reopened.sections,objects:reopened.counts,
    differences:compare(before,reopened),file:path.join(out,filename)});
  }catch(e){result.outputs.push({format,edited,error:String(e)});}
  finally{a?.free();again?.free();d?.free();}
 }
}
fs.writeFileSync(path.join(out,'result.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
