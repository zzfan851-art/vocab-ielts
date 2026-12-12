import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSavedData, normalizeCet4 } from './data-compat.js';

test('0.8.0 结构的本地数据可继续读取', () => {
  const legacy = {
    sessions: { 'session-1': { day: '2026-12-01', ms: 600000 } },
    quizzes: { '2026-12-01': { questions: [{ word: 'test', meaning: '测试' }], answers: [true] } },
    words: { test: { status: 'mastered', saved: true, seen: 3, repetitions: 2, intervalDays: 3, ease: 2.5, dueAt: '2026-12-10T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z' } },
    customWords: [{ id: 'custom-test', word: 'test', meaning: '测试', custom: true }],
    deletedCustomWords: {},
    daily: { '2026-12-01': ['test', 'test'] },
    goal: 20,
    streak: 2,
    lastStudy: '2026-12-01',
    history: ['test', 'test'],
    updatedAt: '2026-12-01T00:00:00.000Z'
  };
  const normalized = normalizeSavedData(legacy);
  assert.equal(normalized.words.test.status, 'mastered');
  assert.equal(normalized.customWords.length, 1);
  assert.equal(normalized.sessions['session-1'].ms, 600000);
  assert.equal(normalized.quizzes['2026-12-01'].answers[0], true);
  assert.deepEqual(normalized.daily['2026-12-01'], ['test']);
  assert.deepEqual(normalized.history, ['test']);
  assert.equal(normalized.goal, 20);
});

test('损坏或旧类型字段会被安全丢弃/修正', () => {
  const normalized = normalizeSavedData({
    words: [1, 2, 3],
    customWords: ['not-an-object', null, { id: 'ok', word: 'ok', meaning: '行' }],
    daily: { bad: ['x'], '2026-12-02': ['a', 3, 'a'] },
    quizzes: { bad: { questions: [] }, '2026-12-02': { questions: [{ word: 'w', meaning: 'm' }], answers: ['yes'] } },
    sessions: { bad: { day: 1 }, ok: { day: '2026-12-02', ms: 'abc' } },
    goal: '35',
    history: ['x', null, 'x'],
    aiGrades: ['bad', { at: 1 }],
    examArchive: [{ examId: 'ok' }, null],
    examEntries: 'bad',
    cet4: {
      words: [], daily: { '2026-12-02': ['w'] }, mistakes: [null, { id: 'm1', q: 'q', options: ['a'], answer: 0 }],
      plan: [null, { id: 'day1', title: 't', done: 1 }]
    }
  });
  assert.deepEqual(normalized.words, {});
  assert.equal(normalized.customWords.length, 1);
  assert.deepEqual(normalized.daily['2026-12-02'], ['a']);
  assert.deepEqual(normalized.quizzes, {});
  assert.deepEqual(normalized.sessions.ok, { day: '2026-12-02', ms: 0 });
  assert.equal(normalized.goal, 35);
  assert.deepEqual(normalized.history, ['x']);
  assert.equal(normalized.aiGrades.length, 1);
  assert.equal(normalized.examArchive.length, 1);
  assert.deepEqual(normalized.examEntries, {});
  assert.equal(normalized.cet4.mistakes.length, 1);
  assert.equal(normalized.cet4.plan[0].done, true);
});

test('normalizeCet4 校验冲刺复盘数据', () => {
  const value = normalizeCet4({
    words: { abandon: { seen: 1 } },
    daily: { '2026-12-02': ['abandon'] },
    mistakes: [{ id: 'l1:0', q: 'q', options: ['a', 'b'], answer: 1 }, { id: 'bad' }],
    plan: [{ id: 'day1', title: '词汇', done: false }],
    examDate: '2026-12-20'
  });
  assert.equal(value.words.abandon.seen, 1);
  assert.equal(value.mistakes.length, 1);
  assert.equal(value.plan.length, 1);
  assert.equal(value.examDate, '2026-12-20');
});
