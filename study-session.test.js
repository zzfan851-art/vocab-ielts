import test from "node:test";
import assert from "node:assert/strict";
import {createClock, minimumMs, quizPool} from "./study-session.js";

test("only foreground intervals reach the ten minute minimum",()=>{
  let now=0;
  const clock=createClock(()=>now);
  clock.active(true);now=200000;clock.active(false);
  now+=900000;clock.active(false);
  assert.equal(clock.read(),200000);
  clock.active(true);now+=399999;clock.active(true);
  assert.ok(clock.read()<minimumMs);
  now++;assert.equal(clock.read(),minimumMs);
});
const ids=Array.from({length:40},(_,i)=>i);
test("ten current words plus five yesterday, without duplication",()=>{
  const quiz=quizPool(ids.slice(0,10),ids.slice(5,20));
  assert.equal(new Set(quiz).size,15);
  assert.equal(quiz.filter(id=>id>=10).length,5);
});
test("first day and scarce history use only studied words",()=>{
  assert.equal(quizPool(ids,[]).length,15);
  assert.deepEqual(quizPool([1],[1]),[1]);
  assert.equal(quizPool(ids.slice(0,14),[30]).length,15);
});

import {createStudyClock,validDraft,idleMs} from "./study-session.js";
test("idle cap survives throttled timers and input resumes without counting the gap",()=>{
  let time=0;
  const clock=createStudyClock(12000,()=>time);
  clock.active(true);
  time+=3600000;
  assert.equal(clock.read(),12000+idleMs);
  assert.ok(clock.idle());
  clock.interact();clock.active(true);
  time+=1234;clock.active(false);
  time+=120000;
  assert.equal(clock.read(),12000+idleMs+1234);
});
test("foreground input extends the clock and resume time excludes hidden periods",()=>{
  let time=0;
  const clock=createStudyClock(0,()=>time);
  for(let i=0;i<10;i++){
    clock.interact();clock.active(true);time+=60000;
  }
  assert.equal(clock.read(),minimumMs);
  clock.active(false);
  time+=900000;
  assert.equal(clock.read(),minimumMs);
});
test("study draft rejects expired, malformed and out-of-range records",()=>{
  const day="2026-12-18",draft={day,ms:12345,index:0,mode:2,ids:["word"]};
  assert.ok(validDraft(draft,day));
  for(const change of [{day:"2026-12-17"},{index:1},{mode:-1},{ms:Infinity},{ids:[]},{ms:-1}]){
    assert.equal(validDraft({...draft,...change},day),false);
  }
});
