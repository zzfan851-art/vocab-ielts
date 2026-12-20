import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSavedData, normalizeCet4, mergeWordRecord, mergeCet4WordRecord, mergeCet4Exams, mergeCet4Draft } from './data-compat.js';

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

test('收藏变动不能覆盖另一设备的已掌握学习状态', () => {
  const learned = {
    status: 'mastered', seen: 1, repetitions: 1, intervalDays: 1, dueAt: '2026-12-14T00:00:00.000Z',
    saved: false, updatedAt: '2026-12-13T11:15:16.000Z', progressAt: '2026-12-13T11:15:16.000Z',
    modes: { recognition: true, listening: true, typing: true }
  };
  const favoriteOnly = {
    status: 'new', seen: 0, repetitions: 0, intervalDays: 0, dueAt: null,
    saved: true, updatedAt: '2026-12-13T11:15:24.000Z'
  };
  const merged = mergeWordRecord(learned, favoriteOnly);
  assert.equal(merged.saved, true);
  assert.equal(merged.status, 'mastered');
  assert.equal(merged.modes.typing, true);
});

test('两端都有学习进度时按 progressAt 取更新的一条，但保留收藏状态', () => {
  const older = { status: 'learning', seen: 1, saved: true, updatedAt: '2026-12-13T10:00:00.000Z', progressAt: '2026-12-13T10:00:00.000Z', modes: { recognition: true } };
  const newer = { status: 'mastered', seen: 2, saved: false, updatedAt: '2026-12-13T11:00:00.000Z', progressAt: '2026-12-13T11:00:00.000Z', modes: { recog: true, listening: true, typing: true } };
  const merged = mergeWordRecord(older, newer);
  assert.equal(merged.status, 'mastered');
  assert.equal(merged.saved, true);
});

test('模式合并不被 false 覆盖', () => {
  const a = { status: 'mastered', saved: false, modes: { recognition: true, listening: true, typing: true }, updatedAt: '2026-12-13T10:00:00.000Z', progressAt: '2026-12-13T10:00:00.000Z' };
  const b = { status: 'learning', saved: false, modes: { recognition: true, listening: true, typing: false }, updatedAt: '2026-12-13T11:00:00.000Z', progressAt: '2026-12-13T11:00:00.000Z' };
  const merged = mergeWordRecord(a, b);
  assert.deepEqual(merged.modes, { recognition: true, listening: true, typing: true });
});

test('四级单词多端合并保留历史模式并采用最新学习状态', () => {
  const a = { seen: 3, known: 1, wrong: 0, status: 'mastered', lastAt: '2026-12-13T10:00:00.000Z', modes: { recognition: true, listening: true, typing: true } };
  const b = { seen: 1, known: 0, wrong: 0, status: 'learning', lastAt: '2026-12-13T11:00:00.000Z', modes: { recognition: true } };
  const merged = mergeCet4WordRecord(a, b);
  assert.equal(merged.known, 1);
  assert.equal(merged.status, 'learning');
  assert.equal(merged.seen, 3);
  assert.deepEqual(merged.modes, { recognition: true, listening: true, typing: true });
});

test('四级模考记录与未交卷草稿能被旧数据归一化保留', () => {
  const normalized = normalizeCet4({
    exams: [
      { id: 'e1', totalScore: 500, completedAt: 1700000000000 },
      { id: 'bad', totalScore: 'not-a-number' }
    ],
    mockDraft: { id: 'd1', remainingSec: 7200, answers: { 'l1:0': 1 }, writingText: 'hello' }
  });
  assert.equal(normalized.exams.length, 1);
  assert.equal(normalized.exams[0].id, 'e1');
  assert.equal(normalized.mockDraft.remainingSec, 7200);
  assert.equal(normalized.mockDraft.answers['l1:0'], 1);
  const broken = normalizeCet4({ mockDraft: { id: 'd2', remainingSec: 'x' } });
  assert.equal(broken.mockDraft, null);
});

test('四级模考跨端合并按 id 取最新，草稿取较新的一台', () => {
  const merged = mergeCet4Exams(
    [{ id: 'a', totalScore: 400, completedAt: 100 }, { id: 'b', totalScore: 520, completedAt: 300 }],
    [{ id: 'a', totalScore: 450, completedAt: 200 }, { id: 'c', totalScore: 600, completedAt: 250 }]
  );
  assert.deepEqual(merged.map(item => item.id), ['b', 'c', 'a']);
  assert.equal(merged.find(item => item.id === 'a').totalScore, 450);
  const draft = mergeCet4Draft({ id: 'local', updatedAt: 10 }, { id: 'remote', updatedAt: 20 });
  assert.equal(draft.id, 'remote');
  assert.equal(mergeCet4Draft({ id: 'local', updatedAt: 30 }, { id: 'remote', updatedAt: 20 }).id, 'local');
});

test("a submitted mock is not resurrected by a stale remote draft",()=>{
  const draft={id:"old",updatedAt:5};
  assert.equal(mergeCet4Draft(null,draft,[{id:"old"}]),null);
  assert.equal(mergeCet4Draft({id:"new",updatedAt:1},draft,[{id:"old"}]).id,"new");
});

test('四六级缺失复习时间自动修复，时间相同时优先复习，交换合并顺序结果一致', () => {
  const lastAt='2026-12-20T01:00:00Z';
  const learning={status:'learning',lastAt,wrong:1};
  const mastered={status:'mastered',lastAt,known:2,nextAt:Date.parse(lastAt)+86400000};
  const raw={words:{a:learning}};
  const normalized=normalizeSavedData({cet4:raw,cet6:raw});
  for(const s of [normalized.cet4,normalized.cet6]){
    const word=s.words.a;
    assert.equal(word.nextAt,Date.parse(lastAt)+600000);
    const merged=mergeCet4WordRecord(mastered,word);
    assert.deepEqual(merged,mergeCet4WordRecord(word,mastered));
    assert.equal(merged.status,'learning');
    assert.equal(merged.nextAt,word.nextAt);
    assert.equal(merged.known,2);
  }
});
