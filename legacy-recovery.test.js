import test from 'node:test';
import assert from 'node:assert/strict';
import {claimKey,legacyKey,eligible,commitRecovery,progressOnly} from './legacy-recovery.js';
const raw=JSON.stringify({profile:{name:"private"},history:["cat"],words:{cat:{seen:1}},cet4:{words:{dog:{seen:2}},mockDraft:{id:"private",remainingSec:120}},journey:{"cet6-plan":{at:2,value:{minutes:15}}}});
function store(){
 const m=new Map([[legacyKey,raw]]);
 return {get length(){return m.size},key:i=>[...m.keys()][i],getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};
}
test('migration only restores consented fields',()=>{
 const p=progressOnly(raw);
 assert.equal(p.words.cat.seen,1);assert.equal(p.cet4.words.dog.seen,2);
 assert.equal(p.journey['cet6-plan'].value.minutes,15);
 assert.ok(!JSON.stringify(p).includes('private'));
 for(const bad of ['bad','{}','null','[]'])assert.throws(()=>progressOnly(bad));
});
test('migration preserves original, detects stale inputs and prevents another claim',()=>{
 const s=store();
 assert.throws(()=>commitRecovery(s,'a',raw+' ',null,{}));
 assert.throws(()=>commitRecovery(s,'a',raw,'changed',{}));
 assert.ok(eligible(s));commitRecovery(s,'a',raw,null,progressOnly(raw));
 assert.equal(s.getItem(legacyKey),raw);assert.ok(!eligible(s));
 assert.throws(()=>commitRecovery(s,'b',raw,null,{}));assert.equal(s.getItem('b'),null);
});
test('quota error allows retry',()=>{
 const s=store(),write=s.setItem;
 s.setItem=(k,v)=>{if(k!==claimKey)throw Error('quota');write(k,v)};
 assert.throws(()=>commitRecovery(s,'a',raw,null,{}));assert.ok(eligible(s));
});
