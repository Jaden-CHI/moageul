// Supervised character n-gram classifier. Examples are original, fixed and bundled.
// Fit once from the examples. No document text enters the model or persistent storage.
const corpus = {
  approval: [
    '기안문을 상신합니다', '부서장 승인 후 시행', '결재권자의 서명', '담당 과장님께 보고서를 올립니다',
    '전자문서 기안과 전자 승인', '내부 공문을 올려 주십시오', '공문서 전결 처리', '국장님 재가 요청',
    '휴가 신청서에 서명', '사업계획서 검토 후 승인', '출장 신청을 허가합니다', '문서 승인 요청',
    '팀장님께 품의서를 올립니다', '예산 집행 품의 상신', '지출결의서 승인 후 처리', '승인권자 부재 시 대리',
  ],
  payment: [
    '법인카드로 대금을 지불합니다', '신용카드로 비용 지불', '현금과 카드 사용', '온라인 구매 금액',
    '물품 대금 지급', '수수료와 요금을 납부', '교통비와 숙박비 지출', '참가비를 카드로 납부합니다',
    '계좌이체 후 영수증 발행', '거래 금액 환불', '매장 간편 지불 수단', '구매 비용을 지불합니다',
    '카드 매출 전표', '주문 금액 취소', '이용료를 납부합니다', '대금 지급 일자',
  ],
  submit: [
    '신청서를 작성하여 제출합니다', '신청 서류를 내다', '필수 증빙 자료 첨부', '기한 내 증명서 원본 제출',
    '사업 계획서 제출 요청', '실적 보고서를 제출합니다', '지원서와 동의서 제출', '제출 서류 및 구비 자료',
    '참가 신청 양식을 작성합니다', '정산 내역서 제출', '신분증 사본과 이력서', '공모 제안서를 접수합니다',
  ],
  reply: [
    '참석 여부를 회신합니다', '의견을 회신합니다', '참석자 명단을 회신합니다', '검토 결과 회신',
    '설문 답변을 회신합니다', '문의하신 사항에 답변', '가능한 날짜를 알려 주십시오', '참여 여부 응답',
    '담당자 연락처를 알려 주십시오', '수요 조사 결과 회신', '희망 일정을 회신합니다', '변경된 내용을 회신합니다',
  ],
  attend: [
    '정기 회의에 참석합니다', '설명회에 참석합니다', '행사에 함께합니다', '간담회에 참석합니다',
    '위원회 회의에 참석합니다', '교육에 참석합니다', '워크숍에 참가합니다', '세미나에 참석합니다',
    '토론회에 참석합니다', '개회식 참석', '협의회에 참석합니다', '공청회 참석',
  ],
  visit: [
    '주민센터로 방문합니다', '민원실에 방문합니다', '구청에 방문합니다', '접수처로 직접 방문',
    '행정복지센터에 방문합니다', '기관을 직접 방문합니다', '시청으로 방문합니다', '사무실로 방문합니다',
    '청사에 방문합니다', '창구로 방문합니다', '도서관으로 방문합니다', '보건소에 방문합니다',
  ],
} as const;
type Intent = keyof typeof corpus;
type Vector = Map<string, number>;

// 2–4 syllables give short nouns and longer phrases a vote without word segmentation.
function features(text: string) {
  const grams = new Set<string>();
  for (const token of text.match(/[가-힣]+/g) ?? []) {
    const word = token.replace(/(?:하여|합니다|하신|해주세요|드립니다|하십시오)$/, '').replace(/^([가-힣]{2,}?)(?:으로|에게|께서|에서|까지|으로는|을|를|이|가|에|로|와|과|께|은|는|도|의)$/, '$1');
    if (['요청','검토','처리','이후','관련','합니다','드립니다','바랍니다','까지','확인','직접','주세요'].includes(word)) continue;
    for (let n = 2; n <= 4; n++) {
      for (let i = n; i <= word.length; i++) grams.add(word.slice(i - n, i));
    }
  }
  return grams;
}
function unit(v: Vector) {
  const norm = Math.hypot(...v.values()) || 1;
  for (const [term, value] of v) v.set(term, value / norm);
  return v;
}
function fit() {
  const docs = (Object.keys(corpus) as Intent[]).flatMap(label =>
    corpus[label].map(line => ({label, grams: features(line)})));
  const idf: Vector = new Map();
  for (const {grams} of docs) for (const g of grams) idf.set(g, 1 + (idf.get(g) ?? 0));
  for (const [g, count] of idf) idf.set(g, Math.log((1 + docs.length) / (1 + count)));
  const vector = (grams: Set<string>) => unit(new Map([...grams].filter(g => idf.has(g)).map(g => [g, idf.get(g)!])));
  const samples = docs.map(({label, grams}) => ({label, v: vector(grams)}));
  return (context: string, labels: Intent[]): Intent | undefined => {
    const query = vector(features(context));
    const scores = labels.map(label => {
      const neighbors = samples.filter(s => s.label === label).map(s => {
        let dot = 0;
        for (const [g, weight] of s.v) dot += weight * (query.get(g) ?? 0);
        return dot;
      }).sort((a,b) => b-a);
      return {label, score: neighbors[0] + 0.4 * neighbors[1] + 0.2 * neighbors[2]};
    }).sort((a,b) => b.score-a.score);
    if (scores[0].score < 0.22 || scores[0].score - scores[1].score < 0.13) return undefined;
    return scores[0].label;
  };
}
export const classify = fit();
