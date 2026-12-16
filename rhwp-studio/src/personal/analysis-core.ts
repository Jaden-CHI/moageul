import { maskedText } from './writing-review.ts';

type Run = {
  text:string; secIdx?:number; paraIdx?:number; charStart?:number; parentParaIdx?:number;
  controlIdx?:number; cellIdx?:number; cellParaIdx?:number;
  cellPath?:Array<{controlIndex:number;cellIndex:number;cellParaIndex:number}>;
};
type Table = {type:string;secIdx:number;paraIdx:number;controlIdx:number;cells?:Array<{cellIdx:number;row:number}>};
type PageReader = {getPageTextLayout(n:number):string;getPageControlLayout(n:number):string};
export type Passage = {page:number; text:string; table:boolean};
export const groups = ['핵심 원문','요청 사항','제출 기한','제출 서류'] as const;
const compact = (s:string)=>s.replace(/\s+/gu,' ').trim();

// Page text alone excludes table cells. Keep the page, and combine only cells in a common row.
export function readPage(doc: PageReader, page:number): Passage[] {
  const runs:Run[]=JSON.parse(doc.getPageTextLayout(page-1)).runs;
  const tables:Table[]=JSON.parse(doc.getPageControlLayout(page-1)).controls;
  const rows = new Map<string,number>();
  for(const t of tables) if(t.type==='table') for(const c of t.cells??[]) {
    rows.set([t.secIdx,t.paraIdx,t.controlIdx,c.cellIdx].join('/'),c.row);
  }
  const paragraphs = new Map<string,{text:string;row?:string;cell?:number}>();
  for(const r of runs) {
    if (!r.text || r.charStart===undefined || r.paraIdx===undefined) continue;
    const {secIdx:s,paraIdx:p,parentParaIdx:parent,controlIdx:ctrl,cellIdx:cell}=r;
    const row = rows.get([s,parent,ctrl,cell].join('/'));
    const path = r.cellPath?.flatMap(c=>[c.controlIndex,c.cellIndex,c.cellParaIndex]).join('/');
    const key = [s,parent,ctrl,cell,path,r.cellParaIdx,p].join(':');
    const para = paragraphs.get(key) ?? {text:'',cell,row:row===undefined?undefined:[s,parent,ctrl,row].join(':')};
    para.text+=r.text;
    paragraphs.set(key,para);
  }
  const lines:Passage[]=[];
  let previous: {row?:string;cell?:number}|undefined;
  for(const item of paragraphs.values()) {
    const text=compact(item.text);
    if (!text) continue;
    if (item.row && item.row===previous?.row && item.cell!==previous.cell && lines.at(-1)!.text.length+text.length<400) {
      lines.at(-1)!.text+='  │  '+text;
    } else {
      lines.push({page,text,table:item.cell!==undefined});
    }
    previous=item;
  }
  return lines;
}

const request = /주시기|바랍니다|부탁드|제출해|회신해|협조.{0,8}요청|요청드|요청합|요청사항|조치사항|제출하여야|제출해야|제출할것|신청해야|참석요청|회신요청|제출요청|보내주|알려주|하시기|통보하여|협조사항|제출하시|제출방법|접수방법/;
const action = /제출|회신|신청|마감|접수|송부|등록|통보|응모|보고기한|응답|참여기한/;
const due = /기한|마감|기일|기간|일시|일정|제출일|까지|이내|한도|한함/;
const date = /(?:(?<!\d)(?:(?:19|20)\d{2}[.\/-])?(?:0?[1-9]|1[0-2])[.\/-](?:0?[1-9]|[12]\d|3[01])(?!\d)|\d{1,2}월|\d{1,2}일(?!정)|\d{1,2}시(?!간)|\d{1,2}:\d{2}|\d+주(?:일)?이내|공고일로부터|오늘|내일|익일|금일|별도공지|미정|상시|수시)/;
const documentLabel = /(?:제출|신청|구비|첨부|접수|필요|증빙|관련|등록|요청)(?:할|하는|해야할)?(?:서류|서식|자료|문서|파일|목록)|서류제출|구비사항|제출물/;
const file = /신청서|동의서|증명서|확인서|계획서|결과보고서|보고서|제안서(?!평가|발표|작성)|이력서|내역서|등록증|신분증|사본|원본|견적서|명단|공문[0-9]+부|붙임[0-9]|첨부[0-9]|[가-힣]+서[0-9]+부/;
const heading = /^(?:[Ⅰ-Ⅸ]|[0-9]{1,2}[.)]|[가-하][.)]|□|■|제목|붙임|참고)/;
const keyTopic = /제목|목적|주요내용|추진배경|개요|요지|결정사항|결과|협조요청|사업명|공고명|회의명|추진계획|안내|알려드립니다/;
const ignore = /^(?:수신|참조|시행|담당자|담당부서|문의처|문의전화|전화번호|팩스|보도시점|배포|보도자료|페이지|[0-9]+쪽)/;
const norm=(p:Passage)=>p.text.replace(/[\s│:：]/gu,'');
const top=(items:Array<{p:Passage;score:number;i:number}>,n:number)=>
  items.sort((a,b)=>b.score-a.score||a.i-b.i).slice(0,n).sort((a,b)=>a.i-b.i).map(x=>x.p);

export function analyze(lines:Passage[]) {
  const unique = new Set<string>();
  const ranked:Array<{p:Passage;score:number;i:number}>=[];
  const requests:Passage[]=[], deadlines:Passage[]=[], files:Passage[]=[];
  let underFiles = 0, underDeadline = false;
  for(const [i,p] of lines.entries()){
    const k=norm(p);
    const prior=lines[i-1];
    if (prior && prior.page!==p.page) {underFiles=0;underDeadline=false;}
    const isDate=date.test(p.text.replace(/[\s│]/gu,'').replace(/：/gu,':').replace(/0\d{1,3}[-.]\d{3,4}[-.]\d{4}/g,''));
    const fromLabel=underDeadline && !/^(?:작성|행사|시행|배포|개최|발표|등록일자|문의|교육|회의)/.test(k);
    const isDue=isDate && (fromLabel || (action.test(k) && due.test(k)) ||
      /^(?:[가-힣0-9][.)])?(기한|마감|제출일|접수일)/.test(k));
    const isRequest=request.test(k) && !/[?？]$/.test(k);
    const isLabel=documentLabel.test(k);
    const isFile=(isLabel && !/제출서류없|서류제출불필요/.test(k)) ||
      (file.test(k) && (action.test(k)||/부(?:[.,]|$)|첨부|구비/.test(k)||(underFiles>0 && !/발표|평가|개별안내/.test(k))));
    if(isLabel) underFiles=8;
    else if (underFiles) underFiles=(!file.test(k)&&heading.test(k))?0:underFiles-1;
    underDeadline=!isDate && k.length<48 && action.test(k) && /(?:기한|마감|기일|기간|일시|일정|제출일|접수일)[.)]?$/.test(k);
    if (k.length<2 || unique.has(k)) continue;
    unique.add(k);
    if(isRequest)requests.push(p);
    if(isDue)deadlines.push(fromLabel && prior ? {...p,text:prior.text+'  '+p.text} : p);
    if(isFile && files.at(-1)?.page===p.page && norm(files.at(-1)!).endsWith('제출서류') && isLabel)files.pop();
    if(isFile && !(k.endsWith('제출서류') && lines[i+1]?.page===p.page && documentLabel.test(norm(lines[i+1]))))files.push(p);
    if (k.length<6 || ignore.test(k) || !/[가-힣a-z]{2}/i.test(k)) continue;
    const score = (keyTopic.test(k)?6:0)+(i<10?3:0)+(k.length>=18?2:0)+(isRequest?3:0)+
      (/^(제목|공고명|사업명)/.test(k)?6:0)+(isDue?1:0) - (k.length>340?4:0);
    ranked.push({p,i,score});
  }
  const highlights=top(ranked,3);
  if(!highlights.length && lines.length)highlights.push(lines[0]);
  const buckets=[highlights,requests,deadlines,files];
  // Balance topics across the context window, including dates near the end.
  const selected=new Set<Passage>();
  const sources:Passage[]=[];
  let available=1650;
  function pick(p?:Passage) {
    if(!p||selected.has(p)||available<30) return;
    selected.add(p);
    const text=maskedText(p.text.slice(0,500));
    const chars=Array.from(text);
    const part=chars.slice(0,Math.min(available,320));
    sources.push({...p,text:part.join('')+(part.length<chars.length?'…':'')});
    available-=part.length;
  }
  for(const b of buckets)pick(b[0]);
  // Allow a later deadline or a closing decision to survive long introductory sections.
  if (lines.length>24) {
    pick(deadlines.at(-1));
    pick(requests.at(-1));
    pick(files.at(-1));
    for (let part=1;part<4;part++) {
      const region=ranked.filter(r=>Math.floor(r.i*4/lines.length)===part);
      pick(top(region,1)[0]);
    }
  }
  for(let i=1;i<4;i++)for(const b of buckets)if(sources.length<16)pick(b[i]);
  for(const p of top(ranked,16)) if(sources.length<16)pick(p);
  return {buckets,sources,lines:lines.length};
}
export type Analysis = ReturnType<typeof analyze>;
