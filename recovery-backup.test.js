import test from 'node:test';
import assert from 'node:assert/strict';
import {backupStorageKey,clearMergeBackup,describeMergeBackup,readMergeBackup,writeMergeBackup} from './recovery-backup.js';

function store() {
  const map = new Map();
  return {map,getItem:k=>map.has(k)?map.get(k):null,setItem:(k,v)=>map.set(k,String(v)),removeItem:k=>map.delete(k)};
}

test('merge backup is per storage key and round-trips target metadata', () => {
  const s = store();
  writeMergeBackup(s, 'data:a', {kind: 'guest-full', before: '{"a":1}', targetId: 'user-a', targetLabel: 'a@example.test', at: 123});
  assert.equal(s.getItem(backupStorageKey('data:a')), JSON.stringify({version:1,kind:'guest-full',targetId:'user-a',targetLabel:'a@example.test',at:123,before:'{"a":1}'}));
  assert.equal(readMergeBackup(s, 'data:b'), null);
  const rec = readMergeBackup(s, 'data:a');
  assert.equal(rec.before, '{"a":1}');
  assert.match(describeMergeBackup(rec), /完整游客记录导入/);
  clearMergeBackup(s, 'data:a');
  assert.equal(readMergeBackup(s, 'data:a'), null);
});

test('invalid or corrupt backups are ignored and empty before is allowed', () => {
  const s = store();
  s.setItem(backupStorageKey('x'), '{"version":1,"before":"","targetId":"guest","kind":"guest","at":1}');
  assert.equal(readMergeBackup(s, 'x').before, '');
  s.setItem(backupStorageKey('x'), 'not-json');
  assert.equal(readMergeBackup(s, 'x'), null);
  s.setItem(backupStorageKey('x'), '{"version":2}');
  assert.equal(readMergeBackup(s, 'x'), null);
});

test('backup write surfaces storage quota failures instead of silently proceeding', () => {
  const s = {getItem:()=>null,setItem:()=>{const e=new Error('quota');e.name='QuotaExceededError';throw e;},removeItem() {}};
  assert.throws(() => writeMergeBackup(s, 'data', {before: '{}'}), /quota/);
});

import {undoLocalMerge} from './recovery-backup.js';
test('撤销只释放匹配且尚未上传的认领，保留后续进度',()=>{
  for(const scenario of ['local','changed','uploaded','quota','stale']){
    const s=store();
    const rec=writeMergeBackup(s,'a',{kind:'legacy',before:'{}',after:'{"old":1}',targetId:'a',claim:'local:one'});
    s.setItem('claim',scenario==='uploaded'?'claimed':'local:one');
    s.setItem('a',scenario==='changed'?'{"old":1,"later":1}':rec.after);
    if(scenario==='quota')s.setItem=()=>{throw Error('quota')};
    if(scenario==='stale')writeMergeBackup(s,'a',{targetId:'a',before:'{"new":2}'});
    const undo=()=>undoLocalMerge(s,'a',rec,'a','claim');
    if(['changed','quota','stale'].includes(scenario)){
      const current=s.getItem('a');
      assert.throws(undo);
      assert.equal(s.getItem('a'),current);
      assert.equal(s.getItem('claim'),'local:one');
      assert.ok(readMergeBackup(s,'a'));
    }else{
      assert.equal(undo(),scenario==='local');
      assert.equal(s.getItem('a'),'{}');
      assert.equal(s.getItem('claim'),scenario==='local'?null:'claimed');
      assert.equal(s.getItem('a:cloud'),'paused');
    }
  }
});
