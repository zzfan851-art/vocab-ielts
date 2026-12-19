import test from 'node:test';
import assert from 'node:assert/strict';
import {dailyWordsForPlan,daysUntil,isAutoSchedulable,minutesForDailyWords,modeOrderForPlan,planFor} from './study-plan.js';
import {readFileSync} from 'node:fs';

test('study plan maps minutes to daily CET6 words',()=>{
  assert.equal(dailyWordsForPlan({minutes:15}),10);
  assert.equal(dailyWordsForPlan({minutes:30}),20);
  assert.equal(dailyWordsForPlan({minutes:60}),40);
  assert.equal(dailyWordsForPlan({minutes:90}),60);
  assert.equal(dailyWordsForPlan({minutes:45},20),20);
  assert.equal(dailyWordsForPlan(null,20),20);
});
test('study plan reads the current exam plan and weak-skill order',()=>{
  const data={journey:{'cet6-plan':{value:{minutes:60,weak:'听力'}}}};
  const p=planFor(data,'cet6');
  assert.equal(p.minutes,60);
  assert.deepEqual(modeOrderForPlan(p),['listening','recognition','typing']);
  assert.deepEqual(modeOrderForPlan({weak:'翻译'}),['typing','recognition','listening']);
  assert.deepEqual(modeOrderForPlan({weak:'阅读'}),['recognition','listening','typing']);
  assert.equal(planFor(data,'cet4'),null);
});
test('study plan countdown uses local calendar days',()=>{
  assert.equal(daysUntil('2026-12-20',new Date('2026-12-19T12:00:00')),1);
  assert.equal(daysUntil('2026-12-19',new Date('2026-12-19T23:59:00')),0);
  assert.equal(daysUntil('2026-12-18',new Date('2026-12-19T00:01:00')),-1);
  assert.equal(daysUntil('',new Date()),null);
});

test('reverse maps a manual goal back to plan minutes',()=>{
  assert.equal(minutesForDailyWords(20,30),30);
  assert.equal(minutesForDailyWords(40,30),60);
  assert.equal(minutesForDailyWords(60,30),90);
  assert.equal(minutesForDailyWords(10,30),15);
  assert.equal(minutesForDailyWords('bad',25),25);
});

test('study queue never overshoots remaining goal and exposes extra due', async () => {
  const {buildStudyQueue} = await import('./study-plan.js');
  const due = Array.from({length: 12}, (_, i) => ({word: 'd' + i}));
  const fresh = Array.from({length: 30}, (_, i) => ({word: 'f' + i}));
  const q = buildStudyQueue({goal: 10, done: 8, due, fresh});
  assert.equal(q.remaining, 2);
  assert.equal(q.items.length, 2);
  assert.deepEqual(q.items.map(x => x.word), ['d0', 'd1']);
  assert.equal(q.extraDue, 10);
  const q2 = buildStudyQueue({goal: 10, done: 8, due, fresh, allowExtra: true});
  assert.equal(q2.extra, true);
  assert.equal(q2.items.length, 12);
  assert.deepEqual(q2.items.map(x => x.word)[0], 'd0');
  const q3 = buildStudyQueue({goal: 10, done: 4, due: due.slice(0, 2), fresh});
  assert.equal(q3.items.length, 6);
  assert.deepEqual(q3.items.map(x => x.word), ['d0', 'd1', 'f0', 'f1', 'f2', 'f3']);
  const q4 = buildStudyQueue({goal: 10, done: 10, due, fresh});
  assert.equal(q4.items.length, 0);
  assert.equal(q4.extraDue, 12);
});

test('basic-word rule distinguishes schedulable and manual-only words',()=>{
  const cet4=JSON.parse(readFileSync('public/cet4/words.json','utf8'));
  const cet6=JSON.parse(readFileSync('public/cet6/words.json','utf8'));
  assert.equal(cet4.filter(isAutoSchedulable).length,4861);
  assert.equal(cet4.length-cet4.filter(isAutoSchedulable).length,65);
  assert.equal(cet6.filter(isAutoSchedulable).length,5805);
  assert.equal(cet6.length-cet6.filter(isAutoSchedulable).length,4);
  assert.equal(isAutoSchedulable({word:'what',frq:34}),false);
  assert.equal(isAutoSchedulable({word:'abandon',frq:0}),true);
});
