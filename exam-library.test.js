import test from 'node:test';import assert from 'node:assert/strict';import {validatePack,countWords} from './exam-library.js';
const item={book:20,test:4,skill:'reading',text:'A text.'};
test('import validated units and retain attachment',()=>{const file=new Blob(['audio']);assert.equal(validatePack({items:[{...item,audio:'a.mp3'}]},new Map([['a.mp3',file]]))[0].audio,file);});
test('reject malformed, duplicate, or incomplete packs',()=>{for(const items of [[item,item],[{...item,book:21}],[{...item,pdf:'missing.pdf'}],[{...item,skill:'invalid'}],[]])assert.throws(()=>validatePack({items}));});
test('English word count',()=>assert.equal(countWords("It's a well-known place."),4));

test('real-exam reading packs validate and keep source metadata',()=>{
  const rows=validatePack({items:[{source:'real_exam',examId:'p1-high-01',title:'A Brief History of Tea',category:'P1',sourceLabel:'实考 2026-05 T65 P1',month:'2026-05',testNo:65,passage:1,text:'Passage text.',questions:'Q1 ...',key:'1. A'}]});
  assert.equal(rows[0].id,'real/p1-high-01');
  assert.equal(rows[0].source,'real_exam');
  assert.equal(rows[0].month,'2026-05');
  assert.equal(rows[0].key,'1. A');
});
test('real-exam packs reject missing id/text and duplicates',()=>{
  for(const items of [[{source:'real_exam',text:'x'}],[{source:'real_exam',examId:'a'}],[{source:'real_exam',examId:'a',text:'x'},{source:'real_exam',examId:'a',text:'y'}]])assert.throws(()=>validatePack({items}));
});
test('cambridge packs still work alongside real-exam schema',()=>{
  const rows=validatePack({items:[{book:7,test:1,skill:'reading',text:'Cambridge text.'}]});
  assert.equal(rows[0].id,'7/1/reading');
  assert.equal(rows[0].source,undefined);
});
