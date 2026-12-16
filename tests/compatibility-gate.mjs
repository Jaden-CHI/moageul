import assert from 'node:assert/strict';
import fs from 'node:fs';

export function verifyResults(rows, results, baseline) {
  assert.ok(rows.length >= 50);
  assert.equal(new Set(rows.map(r => r.sha256)).size, rows.length);
  assert.equal(new Set(rows.map(r => r.id)).size, rows.length);
  assert.deepEqual(results.map(r => r.id), rows.map(r => r.id));
  for (const id of Object.keys(baseline)) assert.ok(rows.some(r => r.id === id), 'missing fixture ' + id);
  let differences = 0;
  for (const r of results) {
    const expected = baseline[r.id];
    assert.ok(!r.error && r.editableTextUnchanged, r.id + ' ' + (r.error || 'editable text'));
    assert.deepEqual(r.editableChanges, {}, r.id + ' editable layout');
    if (expected) for (const key of ['inputPages','objects','cellBoxes','imageAssets']) {
      assert.deepEqual(r[key], expected[key], r.id + ' original ' + key);
    }
    assert.equal(r.outputs.length, 4);
    const combinations = new Set(['roundtrip.hwp','roundtrip.hwpx','edited.hwp','edited.hwpx']);
    for (const o of r.outputs) {
      const name = (o.edited ? 'edited.' : 'roundtrip.') + o.format;
      const label = r.id + '/' + name;
      assert.ok(combinations.delete(name), label);
      assert.ok(!o.error && o.textEqual && o.markerPreserved && o.formatCorrect &&
        o.originalTextPreserved && o.lossCount === 0, label + ' ' + (o.error || 'content'));
      const known = expected?.[name];
      if (Object.keys(o.differences).length) differences++;
      for (const [key, pages] of Object.entries(o.differences)) {
        if (key === 'pageCount') {
          assert.ok(known?.diff.pageCount && known.before === o.beforePages && known.after === o.pages, label + ' page count');
        } else {
          // Only previously observed page-level variation is allowed. Global differences always fail.
          assert.ok(Array.isArray(pages) && pages.every(p => known?.diff[key]?.includes(p)), label + ' new ' + key);
        }
      }
    }
  }
  return differences;
}

if (process.argv[1]?.endsWith('/compatibility-gate.mjs')) {
  const read = path => JSON.parse(fs.readFileSync(path,'utf8'));
  const count = verifyResults(read('tests/corpus/sources.json'),read('output/compatibility/engine-results.json').results,read('tests/corpus/layout-baseline.json'));
  console.log('Layout differences within baseline:', count);
}
