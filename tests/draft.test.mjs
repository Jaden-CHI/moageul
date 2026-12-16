import assert from 'node:assert/strict';
import test from 'node:test';
import {drafts,readDraft,draftChecks,draftRequest,draftLines,missing} from '../rhwp-studio/src/personal/draft-core.ts';
const meta={office:'연습기관',author:'TEST-작성자-7810',date:'TEST-작성일-7810',recipient:'수신처',issuer:'발신 명의'};
for (const [kind,d] of Object.entries(drafts)){
 const brief={kind,notes:d.sample,title:d.sampleTitle};
 const response=Object.fromEntries(d.sections.map((key,i)=>[key,d.output[i]]));
 test(kind+' validates output and separates metadata',()=>{
   const request=draftRequest({...brief,...meta});
   assert.deepEqual(JSON.parse(request.response_format.schema).required,d.sections);
   for(const s of Object.values(meta))assert.ok(!JSON.stringify(request).includes(s));
   assert.deepEqual(readDraft(kind,'<think>\n\n</think>\n'+JSON.stringify(response)),d.output);
   const lines=draftLines(brief,meta,d.output);
   assert.ok(lines.some(l=>l.text.includes(d.sampleTitle)));
   assert.ok(lines.some(l=>l.text.includes(meta.author)));
   assert.ok(lines.some(l=>l.text.includes(meta.issuer))===(kind==='letter'));
 });
 test(kind+' rejects incomplete model output',()=>{
   for(const bad of ['{}','<think>private</think>'+JSON.stringify(response),'not JSON',JSON.stringify({...response,[d.sections[0]]:'문'.repeat(901)})])
     assert.throws(()=>readDraft(kind,bad));
 });
}
test('checks invented and missing numbers and empty fields',()=>{
 const warnings=draftChecks({kind:'report',notes:'참여 320명, 만족도 92%',title:'보고'},['참여 320명, 만족도 90%',missing]);
 assert.equal(warnings.length,3);
 assert.ok(warnings[0].includes('90%'));
 assert.ok(warnings[1].includes('92%'));
});
test('retains manual paragraphs and appends one end mark',()=>{
 const result=draftLines({kind:'letter',title:'요청',notes:''},meta,['목적','첫째\n둘째','회신.  끝.']);
 assert.equal(result.filter(l=>l.level===0).length,4);
 assert.equal(result.filter(l=>l.text.endsWith('끝.')).length,1);
});
