import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const {notes,latest}=JSON.parse(readFileSync(new URL('./public/release-notes.json',import.meta.url)));
test('公开公告区分内部修复与功能更新',()=>{
  assert.equal(notes[0].version,latest);
  assert.ok(['feature','maintenance'].includes(notes[0].kind));
  for(const version of ['1.2.2','1.2.3']){
    assert.equal(notes.find(n=>n.version===version)?.kind,'maintenance');
  }
  for(const n of notes.filter(n=>n.kind==='maintenance')){
    assert.equal(n.title,'解决了一些已知问题');
    assert.equal(n.summary,'');
    assert.deepEqual(n.items,[]);
  }
});
