import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>JSON.parse(readFileSync(file,'utf8'));
const cases=read('tests/corpus/sources.json');
const {results,pageErrors,externalRequests}=read('output/compatibility-browser/results.json');
assert.deepEqual(results.map(r=>r.id),cases.map(r=>r.id));
assert.deepEqual(externalRequests,[]);
assert.deepEqual(pageErrors,[]);
for(const r of results){
  assert.ok(r.downloaded && r.reopened && r.unicodePreserved,r.id);
  assert.deepEqual(r.warnings,[],r.id+' '+r.warnings.join(' '));
}
console.log('Checked',results.length,'browser round trips without layout warnings');
