import test from 'node:test';
import assert from 'node:assert/strict';
import {dailyWordsForPlan,daysUntil,minutesForDailyWords,modeOrderForPlan,planFor} from './study-plan.js';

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
