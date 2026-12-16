import test from 'node:test';
import assert from 'node:assert/strict';
import { compareCopy } from '../src/personal/save-compatibility.ts';
import type { HwpDocument } from '../../pkg/rhwp.js';

function documentAt(x: number, text='모아글') {
  return {
    getSourceFormat: ()=>'hwp',
    getTextFileUnicode: ()=>text,
    getSectionCount: ()=>1, getObjectCount: ()=>'{}', pageCount: ()=>1,
    getPageSourceImageKeys: ()=>'{"keys":[]}',
    getPageRenderTree: ()=>JSON.stringify({type:'Page',children:[
      {type:'TextRun',text,bbox:{x,y:10,w:30,h:10}},
    ]}),
  } as unknown as HwpDocument;
}

test('같은 글꼴 환경에서도 실제 위치 차이와 본문 불일치는 각각 안내한다',()=>{
  const doc=documentAt(0);
  assert.deepEqual(compareCopy(doc,documentAt(0),'hwp'),{changed:[],layout:[]});
  assert.match(compareCopy(doc,documentAt(1.1),'hwp').layout[0],/1쪽/);
  assert.deepEqual(compareCopy(doc,documentAt(0,'누락'),'hwp').changed,['본문']);
});
