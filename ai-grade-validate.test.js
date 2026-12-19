import test from 'node:test';
import assert from 'node:assert/strict';
import {validateGrade} from './supabase/functions/ai-grade/validate.js';

const writing = {
  band: 6.5,
  criteria: {
    taskResponse: {score: 6.5, comment: '切题'},
    coherence: {score: 6, comment: '衔接'},
    lexical: {score: 6.5, comment: '词汇'},
    grammar: {score: 6.5, comment: '语法'}
  },
  strengths: ['结构清楚'],
  improvements: ['增加例证'],
  corrections: [{original: 'I go', revised: 'I went', reason: '时态'}],
  summary: '整体稳定'
};
const speaking = {
  band: 6,
  criteria: {
    fluency: {score: 6, comment: '连贯'},
    lexical: {score: 6, comment: '词汇'},
    grammar: {score: 6, comment: '语法'}
  },
  strengths: ['表达自然'],
  improvements: ['补充细节'],
  sampleAnswers: ['One example is...'],
  summary: '基本流畅'
};

test('valid writing and speaking results pass', () => {
  assert.deepEqual(validateGrade('writing', writing), {ok: true});
  assert.deepEqual(validateGrade('speaking', speaking), {ok: true});
});

test('missing criteria, invalid bands/scores and empty fields are rejected', () => {
  const missing = structuredClone(writing); delete missing.criteria.grammar;
  assert.equal(validateGrade('writing', missing).ok, false);
  const outOfRange = structuredClone(writing); outOfRange.criteria.lexical.score = 10;
  assert.equal(validateGrade('writing', outOfRange).ok, false);
  assert.equal(validateGrade('writing', {...writing, band: 6.25}).ok, false);
  assert.equal(validateGrade('writing', {...writing, band: 9.5}).ok, false);
  assert.equal(validateGrade('writing', {...writing, corrections: []}).ok, false);
  assert.equal(validateGrade('writing', {...writing, summary: ' '}).ok, false);
  assert.equal(validateGrade('speaking', {...speaking, criteria: {fluency: speaking.criteria.fluency, lexical: speaking.criteria.lexical}}).ok, false);
  assert.equal(validateGrade('speaking', {...speaking, sampleAnswers: []}).ok, false);
  assert.equal(validateGrade('writing', null).ok, false);
});
