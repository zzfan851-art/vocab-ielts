import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceWordRound, canAdvancePending, DAY_MS, recordWordError, RETRY_MS, VOCAB_MODES} from './vocab-round.js';

const NOW = Date.UTC(2026, 11, 19, 10, 0, 0);
const day = '2026-12-19';

function passRound(state, round, word = 'alpha') {
  let out;
  for (const mode of VOCAB_MODES) {
    out = advanceWordRound(state, {word, mode, round, now: NOW, dayKey: day});
    round = {modes: out.roundModes, wrong: round.wrong};
  }
  return out;
}

test('A3: passing one mode does not count as learned or add to daily', () => {
  const state = {words: {}, daily: {}};
  const out = advanceWordRound(state, {word: 'alpha', mode: 'recognition', round: {modes: {}, wrong: 0}, now: NOW, dayKey: day});
  assert.equal(out.complete, false);
  assert.deepEqual(state.daily, {});
  assert.equal(state.words.alpha.status, 'learning');
  assert.equal(state.words.alpha.known, 0);
  assert.ok(state.words.alpha.nextAt >= NOW + RETRY_MS);
});

test('A3: only all three modes complete marks mastered and adds to daily', () => {
  const state = {words: {}, daily: {}};
  const out = passRound(state, {modes: {}, wrong: 0});
  assert.equal(out.complete, true);
  assert.equal(out.clean, true);
  assert.deepEqual(state.daily[day], ['alpha']);
  assert.equal(state.words.alpha.status, 'mastered');
  assert.equal(state.words.alpha.known, 1);
  assert.equal(state.words.alpha.nextAt, NOW + DAY_MS);
});

test('A4: historical modes never let a new review round skip modes', () => {
  const state = {words: {}, daily: {}};
  passRound(state, {modes: {}, wrong: 0});
  state.words.alpha.nextAt = NOW;
  state.daily = {};
  const out = advanceWordRound(state, {word: 'alpha', mode: 'recognition', round: {modes: {}, wrong: 0}, now: NOW, dayKey: '2026-12-20'});
  assert.equal(out.complete, false);
  assert.deepEqual(state.daily, {});
  assert.equal(state.words.alpha.known, 1);
  assert.equal(state.words.alpha.nextAt, NOW + RETRY_MS);
});

test('A4: wrong attempts persist immediately, survive correction, and schedule 10 minutes', () => {
  const state = {words: {}, daily: {}};
  recordWordError(state, 'alpha', NOW);
  recordWordError(state, 'alpha', NOW);
  recordWordError(state, 'alpha', NOW);
  assert.equal(state.words.alpha.wrong, 3);
  assert.equal(state.words.alpha.status, 'learning');
  assert.deepEqual(state.daily, {});
  const out = passRound(state, {modes: {}, wrong: 3});
  assert.equal(out.complete, true);
  assert.equal(out.clean, false);
  assert.equal(state.words.alpha.wrong, 3);
  assert.equal(state.words.alpha.status, 'learning');
  assert.equal(state.words.alpha.known, 0);
  assert.equal(state.words.alpha.nextAt, NOW + RETRY_MS);
  assert.deepEqual(state.daily[day], ['alpha']);
});

test('A4: one mistake is enough to keep the round in learning', () => {
  const state = {words: {}, daily: {}};
  recordWordError(state, 'alpha', NOW);
  const out = passRound(state, {modes: {}, wrong: 1});
  assert.equal(out.complete, true);
  assert.equal(out.clean, false);
  assert.equal(state.words.alpha.wrong, 1);
  assert.equal(state.words.alpha.status, 'learning');
  assert.equal(state.words.alpha.nextAt, NOW + RETRY_MS);
});

test('A5: pending advance is bound to round, day, question and account', () => {
  const captured = {index: 0, mode: 0, items: [{word: 'alpha'}], dayKey: day, account: 'user-a'};
  const env = {dayKey: day, account: 'user-a', index: 0, mode: 0, word: 'alpha'};
  assert.equal(canAdvancePending(captured, captured, env), true);
  assert.equal(canAdvancePending(captured, {...captured}, env), false, 'reopened round');
  assert.equal(canAdvancePending(captured, captured, {...env, dayKey: '2026-12-20'}), false, 'midnight');
  assert.equal(canAdvancePending(captured, captured, {...env, account: 'user-b'}), false, 'account switch');
  assert.equal(canAdvancePending(captured, captured, {...env, index: 1}), false, 'next question');
  assert.equal(canAdvancePending(captured, captured, {...env, mode: 1}), false, 'next mode');
  assert.equal(canAdvancePending(captured, captured, {...env, word: 'beta'}), false, 'different word');
});

test('首次答错即退出仍会在十分钟后复习',()=>{
  const state={words:{}};
  recordWordError(state,'alpha',NOW);
  assert.equal(state.words.alpha.nextAt,NOW+RETRY_MS);
  assert.equal(state.daily,undefined);
});
