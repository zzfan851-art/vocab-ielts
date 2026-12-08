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
