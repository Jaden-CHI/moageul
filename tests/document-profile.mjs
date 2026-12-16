import {createHash} from 'node:crypto';
const digest=data=>createHash('sha256').update(data).digest('hex');
const hash=x=>digest(JSON.stringify(x));
export function profile(doc) {
 const info=JSON.parse(doc.getDocumentInfo());
 const pages=[], images=new Map(),counts=JSON.parse(doc.getObjectCount());
 for(let p=0;p<info.pageCount;p++) {
  const root=JSON.parse(doc.getPageRenderTree(p));
  const text=[],geometry=[],cells=[],pictures=[];
  function visit(n,cell=null){
   const {x,y,w,h}=n.bbox||{};
   const rect=[x,y,w,h].map(v=>Math.round(v));
   if(n.type==='Cell'){cell=[n.row,n.col,''];cells.push(cell);}
   if(n.type==='TextRun'&&n.text){text.push(n.text); if(cell)cell[2]+=n.text;}
   if(n.type==='Image')pictures.push(rect);
   if(['Page','Table','Cell','Image','TextLine','TextRun','Shape','Equation'].includes(n.type))geometry.push([n.type,...rect,n.text]);
   n.children?.forEach(c=>visit(c,cell));
  }
  visit(root);
  const ids=JSON.parse(doc.getPageSourceImageKeys(p)).keys;
  const resources=ids.map(key=>{
   if(!images.has(key))images.set(key,digest(doc.getSourceImageBytes(key)));
   return images.get(key);
  }).sort();
  const grids=JSON.parse(doc.getPageControlLayout(p)).controls.filter(c=>c.type==='table').map(t=>[t.rowCount,t.colCount,(t.cells||[]).map(c=>[c.row,c.col,c.rowSpan,c.colSpan])]);
  pages.push({geometry:hash(geometry),text:hash(text.join('')),cells:hash(cells),grid:hash(grids),cellCount:cells.length,pictureCount:pictures.length,pictures:hash(pictures),resources:hash(resources)});
 }
 return {pages,sections:info.sectionCount,counts,fonts:[...new Set(info.fontsUsed||[])].sort(),imageDigests:[...new Set(images.values())].sort()};
}
export function compare(a,b) {
 const diffs={};
 for (const key of ['sections','counts','fonts','imageDigests'])if(hash(a[key])!==hash(b[key]))diffs[key]=true;
 if(a.pages.length!==b.pages.length)diffs.pageCount=true;
 for(const key of ['geometry','text','cells','grid','pictureCount','pictures','resources']) {
  const changed=[];
  for(let i=0;i<Math.max(a.pages.length,b.pages.length);i++)if(a.pages[i]?.[key]!==b.pages[i]?.[key])changed.push(i+1);
  if(changed.length)diffs[key]=changed;
 }
 return diffs;
}
