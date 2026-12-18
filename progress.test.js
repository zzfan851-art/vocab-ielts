import test from "node:test";
import assert from "node:assert/strict";
import {mergeQuizzes,attempts,guestProgress,updateBusy} from "./progress.js";
const day="2026-12-18";
const quiz=(answers,id="same")=>({attemptId:id,questions:[1,2,3].map(n=>({word:String(n),meaning:"题"+n})),answers});
const combine=(a,b)=>mergeQuizzes({[day]:a},{[day]:b})[day];

test("prefix checkpoints collapse, but different independent papers survive",()=>{
  const a=quiz([true]),b=quiz([true,false]),c=quiz([true,false],"other");
  assert.deepEqual(combine(a,b),b);
  assert.equal(attempts(combine(b,c)).length,2);
  assert.deepEqual(combine(b,c),combine(c,b));
});
test("offline forks of the same paper retain both answer paths after repeated sync",()=>{
  const a=quiz([true,false]),b=quiz([true,true]);
  const merged=combine(a,b);
  assert.deepEqual(attempts(merged).map(q=>q.answers),[[true,false],[true,true]]);
  assert.deepEqual(combine(merged,a),merged);
  assert.deepEqual(combine(merged,merged),merged);
  assert.deepEqual(combine(merged,quiz([true,false,true])).alternatives,[b]);
});
test("legacy questions and invalid alternatives cannot displace valid answers",()=>{
  const a=quiz([false]),b=quiz([true]);
  delete a.attemptId;delete b.attemptId;
  a.alternatives=[null,{questions:[],answers:[]}];
  assert.equal(attempts(combine(a,b)).length,2);
  assert.deepEqual(combine(b,{questions:[],answers:[]}),b);
});
test("guest import only whitelists learning fields",()=>{
  const guest=guestProgress(JSON.stringify({words:{w:{saved:true}},profile:{name:"private"},goal:99,aiGrades:[{}],deletedCustomWords:{a:"today"},journey:{}}));
  assert.deepEqual(Object.keys(guest).sort(),["customWords","daily","history","quizzes","sessions","words"]);
  assert.equal(guestProgress(null),null);
  assert.equal(guestProgress('{"profile":{"name":"private"}}'),null);
});
test("defer updates during exams, study, quiz, account changes and typing",()=>{
  const root={querySelector:()=>null};
  for(const view of ["mock","practice","cet4-mock","cet4-practice","cet4-review","cet4-vocab"])
    assert.ok(updateBusy(view,root,false,false));
  assert.ok(updateBusy("home",root,true,false));
  assert.ok(updateBusy("home",root,false,true));
  assert.ok(updateBusy("home",{querySelector:s=>s.includes("dialog[open]")},false,false));
  assert.ok(updateBusy("home",{...root,activeElement:{matches:()=>true}},false,false));
  assert.equal(updateBusy("home",root,false,false),false);
});
