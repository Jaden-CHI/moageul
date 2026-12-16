import {readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import init,{HwpDocument} from '../pkg/rhwp.js';

await init({module_or_path:await readFile('pkg/rhwp_bg.wasm')});
const rows=JSON.parse(await readFile('tests/corpus/sources.json'));
const results=[];

// Compare unrounded positions, wrapping and stacking order on the affected pages.
function frames(doc,pages){
  const objects=[];
  for(const p of pages){
    const visit=n=>{
      if(['Image','Shape','Table','Equation'].includes(n.type))objects.push([p,n.type,n.bbox,n.textWrap]);
      n.children?.forEach(visit);
    };
    visit(JSON.parse(doc.getPageRenderTree(p-1)));
  }
  return objects;
}
for(const [id,pages] of [['archive-156457624',[1]],['archive-156636617',[1,2,3]],['seoul-36392900',[1,2]],['boseong-minwon05_261012',[23]]]){
  const bytes=await readFile(rows.find(r=>r.id===id).path);
  for(const input of ['original','paste','typing'])for(const format of ['hwp','hwpx']){
    const doc=new HwpDocument(bytes);
    let copy;
    try{
      doc.convertToEditable();
      const tableGap=items=>{
        const [first,second]=items.filter(([,type])=>type==='Table').map(item=>item[2]);
        return second.y-(first.y+first.h);
      };
      const gap=id.startsWith('archive')?tableGap(frames(doc,[1])):null;
      if(input==='paste')doc.insertText(0,0,0,'모아글호환검증 ');
      if(input==='typing')for(const [i,letter] of [...'모아글 편집'].entries())doc.insertText(0,0,i,letter);
      const expected=frames(doc,pages);
      assert.ok(expected.length>0);
      if(gap!==null){
        const actual=tableGap(expected);
        assert.ok(actual>=0 && Math.abs(actual-gap)<=0.3,id+' '+input+' gap '+actual+' vs '+gap);
      }
      if(!id.startsWith('boseong'))assert.ok(expected.some(([,type])=>type==='Image'));
      copy=new HwpDocument(format==='hwp'?doc.exportHwp():doc.exportHwpx());
      assert.equal(copy.getTextFileUnicode(),doc.getTextFileUnicode());
      const names=d=>[...new Set(JSON.parse(d.getDocumentInfo()).fontsUsed)].sort();
      assert.deepEqual(names(copy),names(doc));
      assert.deepEqual(frames(copy,pages),expected,id+' '+format+' '+input);
      if(id.startsWith('boseong')){
        const runs=[];
        function collect(n){if(n.type==='TextRun')runs.push(n.text);n.children?.forEach(collect);}
        collect(JSON.parse(copy.getPageRenderTree(22)));
        assert.ok(runs.includes('11')&&!runs.includes('◯11'));
      }
      results.push({id,input,format,pages,objects:expected.length,fonts:names(doc).length,tableGap:gap===null?null:Number(tableGap(expected).toFixed(2))});
    }finally{doc.free();copy?.free()}
  }
}
await writeFile('output/compatibility/font-object-layout.json',JSON.stringify(results,null,2));
console.log('PASS',results.length,'font and object comparisons');
