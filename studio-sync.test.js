import test from 'node:test'
import assert from 'node:assert/strict'
import {mergeStudio, reportFor, setNote, recordWord, legacyStudio,studyDay} from './studio-sync.js'
const k='ielts2026-12-28',note='ieltsnote00'
test('separate device edits, deletes and repeated merges converge',()=>{
 const a=mergeStudio(),b=mergeStudio()
 setNote(a,note,'a');setNote(b,'cet4note01','b')
 const c=mergeStudio(a,b)
 assert.equal(c.notes[note].text,'a');assert.equal(c.notes.cet4note01.text,'b')
 setNote(c,note,'')
 assert.equal(mergeStudio(a,c).notes[note].text,'')
 assert.deepEqual(mergeStudio(c,a),mergeStudio(a,c))
})
test('hybrid logical clock advances on same-millisecond and backward-clock edits',()=>{
 const state=mergeStudio()
 setNote(state,note,'first','device-a',1000)
 assert.equal(state.notes[note].at,1000)
 setNote(state,note,'second','device-a',1000)
 assert.equal(state.notes[note].at,1001)
 setNote(state,note,'third','device-a',900)
 assert.equal(state.notes[note].at,1002)
 assert.equal(state.notes[note].device,'device-a')
})
test('concurrent same-note edits converge deterministically regardless of merge order',()=>{
 const a=mergeStudio(),b=mergeStudio()
 setNote(a,note,'phone edit','phone',5000)
 setNote(b,note,'desktop edit','desktop',5000)
 const ab=mergeStudio(a,b),ba=mergeStudio(b,a)
 assert.deepEqual(ab,ba)
 assert.equal(ab.notes[note].device,'phone')
 assert.equal(mergeStudio(ab,a).notes[note].text,'phone edit')
 assert.equal(mergeStudio(ba,b).notes[note].text,'phone edit')
})
test('concurrent different-note edits are both retained after stale replica retry',()=>{
 const base=mergeStudio()
 const phone=mergeStudio(base),desktop=mergeStudio(base)
 setNote(phone,'ieltsnote00','phone','phone',100)
 setNote(desktop,'ieltsnote01','desktop','desktop',100)
 const winner=mergeStudio(phone,desktop)
 const retriedDesktop=mergeStudio(desktop,winner)
 const retriedPhone=mergeStudio(phone,retriedDesktop)
 assert.equal(retriedPhone.notes.ieltsnote00.text,'phone')
 assert.equal(retriedPhone.notes.ieltsnote01.text,'desktop')
 assert.deepEqual(mergeStudio(retriedPhone,winner),mergeStudio(winner,retriedPhone))
})
test('independent timers, unique attempts and vocabulary across repeated sync',()=>{
 const a=mergeStudio(),b=mergeStudio()
 for(const state of [a,b])recordWord(state,'ielts','2026-12-28','hot')
 const d=studyDay(a,k);d.clocks.a=3000;d.attempts.a=[3,4]
 const e=studyDay(b,k);e.clocks.a=2000;e.clocks.b=4000;e.attempts.b=[3,4]
 const combined=mergeStudio(mergeStudio(a,b),b)
 const r=reportFor(combined,k)
 assert.equal(r.ms,7000);assert.equal(r.scores.length,2);assert.deepEqual(r.new,['hot'])
 recordWord(combined,'ielts','2026-12-29','hot')
 assert.deepEqual(reportFor(combined,'ielts2026-12-29').review,['hot'])
})
test('1.4.0 reads only current prefix, no drafts or other accounts',()=>{
 const rows={'a:ieltsnote00':'"ok"','b:ieltsnote00':'"secret"','a:ieltsdraftshort':'{}',['a:'+k]:'{"ms":500,"scores":[[2,3]]}'}
 const read=()=>legacyStudio({length:4,key:i=>Object.keys(rows)[i],getItem:k=>rows[k]},'a:','abc')
 const state=mergeStudio(read(),read())
 assert.deepEqual(Object.keys(state.notes),[note]);assert.equal(state.notes[note].text,'ok')
 assert.equal(reportFor(state,k).ms,500);assert.equal(reportFor(state,k).scores.length,1)
})
test('malformed payload does not contaminate state',()=>{
 const state=mergeStudio({days:{[k]:{new:{},clocks:{x:-1},attempts:{bad:[10,1]}}},notes:{[note]:{at:1,text:[]}}})
 assert.equal(reportFor(state,k).ms,0);assert.deepEqual(reportFor(state,k).scores,[]);assert.deepEqual(state.notes,{})
})
import {progressOnly} from './legacy-recovery.js'
import {guestProgress} from './progress.js'
test('only explicit full guest import includes studio content',()=>{
 const studio=mergeStudio();setNote(studio,note,'private')
 const raw=JSON.stringify({studio})
 assert.throws(()=>progressOnly(raw))
 assert.equal(guestProgress(raw),null)
 assert.deepEqual(progressOnly(raw,true),{studio})
})
