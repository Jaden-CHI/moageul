import { classify } from './korean-context.ts';

export const categories = ['공문체', '맞춤법', '다듬기', '요일 확인', '개인정보'] as const;
export type Category = typeof categories[number];
export type Change = { start: number; end: number; to: string; kind: Category; why: string };
export const personal: Category = '개인정보';
const identifiers: [RegExp, string][] = [
  [/(?<!\d)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])[- ]?[1-8]\d{6}(?!\d)/gu, '주민·외국인등록번호'],
  [/[a-z0-9.!#$%&'*+/=?^_\x60{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/giu, '이메일'],
  [/(?<!\d)(?:\+82[ .-]?(?:10|2|[3-6][1-5])|0(?:1[016789]|2|[3-6][1-5]|70|50[2-8]))[ .-]?\d{3,4}[ .-]?\d{4}(?!\d)/gu, '전화번호'],
  [/(?<!\d)\d{4}[- ]?\d{4}[- ]?\d{4}[- ]?\d{4}(?!\d)/gu, '카드번호'],
  [/(?<!\d)\d{2}[- ]\d{2}[- ]\d{6}[- ]\d{2}(?!\d)/gu, '운전면허번호'],
  [/(?:계좌(?:번호)?|입금처)\s*[:：]?\s*(?:[가-힣]{2,8}\s*)?(\d(?:[ -]?\d){9,15})(?!\d)/gu, '계좌번호'],
  [/여권\s*번호\s*[:：]?\s*([a-z](?:\d{8}|\d{3}[a-z]\d{4}))(?![a-z0-9])/giu, '여권번호'],
];

type Rule = [RegExp, string, string];
const spelling: Rule[] = [
  [/다음주(?=\s|까지|부터|에|$)/g, '다음 주', '‘다음’과 ‘주’를 띄웁니다.'],
  [/기한내(?=에|까지|\s|$)/g, '기한 내', '범위를 나타내는 ‘내’는 띄어 씁니다.'],
  [/수 밖에/g, '수밖에', '조사 ‘밖에’를 붙입니다.'],
  [/가능한한(?=\s|$)/g, '가능한 한', '한도를 뜻하는 ‘한’은 띄어 씁니다.'],
  [/할수(?=있|없)/g, '할 수 ', '의존 명사 ‘수’는 띄어 씁니다.'],
  [/할수(?= 없)/g, '할 수', '의존 명사 앞뒤를 띄웁니다.'],
  [/할수(?= 있| 있도록)/g, '할 수', '의존 명사 ‘수’ 앞을 띄웁니다.'],
  [/할 수(?=있|없)/g, '할 수 ', '‘수’와 ‘있다’를 띄웁니다.'],
  [/됨니다/g, '됩니다', '종결 어미를 바로잡습니다.'],
  [/되었읍니다/g, '되었습니다', '종결 어미를 바로잡습니다.'],
  [/됬/g, '됐', '‘되었’의 준말은 ‘됐’입니다.'],
  [/되요(?=[.!?…\s]|$)/g, '돼요', '‘되어요’의 준말은 ‘돼요’입니다.'],
  [/되서(?=\s|$)/g, '돼서', '‘되어서’는 ‘돼서’로 줄입니다.'],
  [/되야/g, '돼야', '‘되어야’는 ‘돼야’로 줄입니다.'],
  [/바램입니다/g, '바람입니다', '소망을 나타내는 명사는 ‘바람’입니다.'],
  [/몇일/g, '며칠', '날짜와 기간에는 ‘며칠’을 씁니다.'],
  [/금새(?=\s|[,.]|$)/g, '금세', '‘금시에’의 준말입니다.'],
  [/왠만/g, '웬만', '‘웬만하다’가 바른 표기입니다.'],
  [/반듯이(?=\s*(?:제출|참석|확인|회신))/g, '반드시', '의무나 필요를 나타냅니다.'],
  [/바랍니다[.]{2}(?!\.)/g, '바랍니다.', '마침표가 중복됐습니다.'],
  [/하실때/g, '하실 때', '‘때’ 앞을 띄웁니다.'],
  [/할경우/g, '할 경우', '‘경우’ 앞을 띄웁니다.'],
  [/하여주시기/g, '하여 주시기', '보조 용언을 띄어 씁니다.'],
  [/해주시기/g, '해 주시기', '공문에서 보조 용언을 띄어 표기를 통일합니다.'],
  [/부탁 드립니다/g, '부탁드립니다', '공손한 행위를 나타내는 접미사 ‘-드리다’를 붙입니다.'],
  [/바쁘시겠지만은/g, '바쁘시겠지만', '불필요하게 덧붙인 조사를 줄입니다.'],
  [/로써(?=\s*(?:책임|의무|역할)을)/g, '로서', '자격이나 지위를 나타내는 조사입니다.'],
];
const concise: Rule[] = [
  [/사전에 미리|미리 사전에/g, '미리', '같은 뜻을 한 번만 씁니다.'],
  [/각각의 모든/g, '모든', '겹치는 표현을 줄입니다.'],
  [/가급적이면/g, '가급적', '조건의 뜻을 유지하며 줄입니다.'],
  [/현재 (?:지금|현 시점에서)|지금 현재/g, '현재', '시점을 한 번만 나타냅니다.'],
  [/관련하여서는/g, '관련해서는', '연결 표현을 줄입니다.'],
  [/에 대하여/g, '에 대해', '조사 뒤의 표현을 줄입니다.'],
  [/하기 위하여/g, '하기 위해', '목적을 간결하게 나타냅니다.'],
  [/및 기타/g, '및 그 밖의', '쉬운 말로 바꿉니다.'],
  [/(?<=[을를] )검토를 실시하/g, '검토하', '서술어로 직접 표현합니다.'],
  [/(?<=[을를] )조사를 실시하/g, '조사하', '서술어로 직접 표현합니다.'],
  [/진행할 예정에 있습니다/g, '진행할 예정입니다', '예정된 일을 간결하게 표현합니다.'],
  [/하시기 바라겠습니다/g, '하시기 바랍니다', '요청을 분명하게 표현합니다.'],
  [/하기 위한 목적으로/g, '하기 위해', '목적 표현이 겹칩니다.'],
  [/빠른 시일 (?:내에|내)/g, '이른 시일 안에', '쉬운 말로 바꿉니다.'],
  [/부득이한 사유로 인하여/g, '부득이한 사유로', '인과 표현을 줄입니다.'],
  [/에 의거하여/g, '에 따라', '근거를 쉬운 말로 나타냅니다.'],
  [/상기의/g, '위의', '쉬운 말로 바꿉니다.'],
];
const formal: Rule[] = [
  [/(?<=받아|도와|읽어|보아|살펴봐|보내|알려|나와|들어와|적어|작성하여)주세요(?=[.!?…\s]|$)/g, ' 주시기 바랍니다', '요청 표현을 정중하게 씁니다.'],
  [/해\s?주시면 감사하겠습니다/g, '해 주시기 바랍니다', '요청 사항을 직접 전달합니다.'],
  [/검토 부탁드립니다/g, '검토해 주시기 바랍니다', '요청하는 행동을 분명하게 나타냅니다.'],
  [/답변 부탁드립니다/g, '답변해 주시기 바랍니다', '요청하는 행동을 분명하게 나타냅니다.'],
  [/금일(?=\s|까지|부터|은|의|중|$)/g, '오늘', '알기 쉬운 날짜 표현입니다.'],
  [/명일(?=\s|까지|부터|은|의|중|$)/g, '내일', '알기 쉬운 날짜 표현입니다.'],
  [/익일(?=\s|까지|부터|은|의|중|$)/g, '다음 날', '상대적인 날짜의 뜻을 유지합니다.'],
  [/문의해\s?주세요/g, '문의해 주시기 바랍니다', '공손한 안내문으로 바꿉니다.'],
  [/해\s?(?:주세요|줘요|줘|주십시오)(?=[.!?…\s]|$)/g, '해 주시기 바랍니다', '정중한 요청 표현입니다.'],
  [/(?<=\s)주세요(?=[.!?…\s]|$)/g, '주시기 바랍니다', '요청을 공문체로 표현합니다.'],
  [/할(?:게요|께요)(?=[.!?…\s]|$)/g, '하겠습니다', '계획이나 약속을 격식 있게 표현합니다.'],
  [/했어요(?=[.!?…\s]|$)/g, '했습니다', '과거 시제를 유지합니다.'],
  [/됐어요(?=[.!?…\s]|$)/g, '되었습니다', '과거 시제를 유지합니다.'],
  [/있어요(?=[.!?…\s]|$)/g, '있습니다', '격식 있는 종결 어미로 바꿉니다.'],
  [/없어요(?=[.!?…\s]|$)/g, '없습니다', '격식 있는 종결 어미로 바꿉니다.'],
  [/예정이에요/g, '예정입니다', '계획을 격식 있게 알립니다.'],
  [/부탁(?:드려요|해요|할게요)(?=[.!?…\s]|$)/g, '부탁드립니다', '정중한 요청 표현입니다.'],
  [/(?<=진행|검토|개최|요청|제출|안내|확인|시행|참석|보고)해요/g, '합니다', '격식 있는 종결 어미로 바꿉니다.'],
];

function privateSpans(text:string, add:(start:number,from:string,to:string,kind:Category,why:string)=>void) {
  for (const [pattern, label] of identifiers) for (const m of text.matchAll(pattern)) {
    const value = m[1] ?? m[0];
    add(m.index! + m[0].length - value.length, value, '[' + label + ']', personal, label);
  }
}

export function maskedText(text: string) {
  const changes: Change[] = [];
  privateSpans(text,(start,from,to,kind,why)=>{
    const end=start+from.length;
    if (!changes.some(c=>start<c.end && end>c.start)) changes.push({start,end,to,kind,why});
  });
  return revised(text,changes);
}

export function review(text: string) {
  const changes: Change[] = [];
  function add(start: number, from: string, to: string, kind: Category, why: string) {
    const end = start + from.length;
    if (from === to || changes.some(c => start < c.end && c.start < end)) return;
    changes.push({start,end,to,kind,why});
  }
  // Reserve private spans first. The UI never renders their matched values.
  privateSpans(text,add);
  // Do not rewrite URLs, addresses or quoted examples.
  const blocked = [...text.matchAll(/https?:\/\/[^\s]+|“[^”]*”|‘[^’]*’|"[^"]*"/gu)]
    .map(m=>({start:m.index!,end:m.index!+m[0].length}));
  const editable = (start:number, size:number) => !blocked.some(b=>start<b.end && start+size>b.start);
  // Check complete dates only. A weekday mismatch needs an explicit choice.
  const dated = /(?<!\d)((?:19|20)\d{2})\s*[.년/-]\s*(\d{1,2})\s*[.월/-]\s*(\d{1,2})[.일]?\s*\(([일월화수목금토])(?:요일)?\)/gu;
  for (const m of text.matchAll(dated)) {
    const [full,y,month,day,weekday] = m;
    const date = new Date(Date.UTC(+y,+month-1,+day));
    if (!editable(m.index!,full.length) || date.getUTCMonth() !== +month-1 || date.getUTCDate() !== +day) continue;
    const correct = '일월화수목금토'[date.getUTCDay()];
    add(m.index!,full,full.replace('('+weekday,'('+correct),'요일 확인',
      '표기한 날짜와 요일이 다릅니다. 날짜가 맞을 때만 선택하세요.');
  }
  for (const m of text.matchAll(/결재|결제|(?:보내|알려|와|내)\s?(?:주세요|줘요|줘|주십시오)(?=[.!?…\s]|$)/gu)) {
    const start = m.index!;
    if (!editable(start,m[0].length)) continue;
    const left = text.slice(Math.max(0,start-48),start).split(/[.!?。;\n]/).at(-1)!;
    const verb = m[0];
    if (verb.startsWith('결')) {
      const right = text.slice(start+2,start+24).split(/[.!?。;\n]|결[재제]/)[0];
      const near = left.split(/결[재제]/).at(-1)!;
      const intent = classify(near, ['approval','payment']) ?? classify(right, ['approval','payment']);
      if (intent) add(start, verb, intent === 'approval' ? '결재' : '결제', '맞춤법',
        intent === 'approval' ? '문맥상 문서 승인을 뜻하는지 확인하세요.' : '문맥상 대금 지급을 뜻하는지 확인하세요.');
      continue;
    }
    if (/[가-힣]$/.test(left)) continue;
    let action = '';
    if (verb.startsWith('와')) {
      const intent = classify(left, ['attend','visit']);
      action = intent === 'attend' ? '참석해' : intent === 'visit' ? '방문해' : '와';
    } else {
      const intent = classify(left, ['submit','reply']);
      action = intent === 'reply' && !verb.startsWith('내') ? '회신해' :
        intent === 'submit' && !verb.startsWith('알려') ? '제출해' : verb.split(/주|줘/)[0].trim();
    }
    add(start,verb,action + ' 주시기 바랍니다','공문체','요청의 대상과 동사를 확인하세요.');
  }
  for (const [kind, rules] of [['공문체',formal],['맞춤법',spelling],['다듬기',concise]] as const) {
    for (const [pattern,to,why] of rules) for (const m of text.matchAll(pattern)) {
      if (editable(m.index!,m[0].length)) add(m.index!,m[0],to,kind,why);
    }
  }
  return changes.sort((a,b)=>a.start-b.start);
}

export function revised(text: string, changes: Change[]) {
  for (const change of [...changes].sort((a,b)=>b.start-a.start)) {
    text = text.slice(0,change.start) + change.to + text.slice(change.end);
  }
  return text;
}

