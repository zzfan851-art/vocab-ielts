import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CET4_MOCK_DURATION, buildCet4MockRecord, createCet4MockDraft,
  estimateCet4Translation, estimateCet4Writing
} from './cet4-mock-score.js';

const pack = {
  listening: [
    { id: 'l1', title: '听力 1', questions: [
      { q: 'Q1', options: ['A', 'B'], answer: 0, explain: '解析1' },
      { q: 'Q2', options: ['A', 'B'], answer: 1, explain: '解析2' }
    ] }
  ],
  reading: [
    { id: 'r1', title: '阅读 1', questions: [
      { q: 'R1', options: ['A', 'B'], answer: 0 },
      { q: 'R2', options: ['A', 'B'], answer: 1 }
    ] }
  ],
  writing: [{ id: 'w1', title: '写作 1', prompt: 'Write a letter.', words: 120 }],
  translation: [{ id: 't1', title: '翻译 1', zh: '中国的传统节日。', reference: 'Traditional Chinese festivals are celebrated across the country.' }]
};

test('四级模考客观题估分、错题与总分计算', () => {
  const draft = createCet4MockDraft(pack, 0, 'mock-test');
  draft.answers['l1:0'] = 0;
  draft.answers['l1:1'] = 0; // 错
  draft.answers['r1:0'] = 0;
  draft.answers['r1:1'] = 1;
  draft.writingText = 'This is a test essay. '.repeat(30);
  draft.translationText = 'Traditional Chinese festivals are celebrated across the country.';
  const record = buildCet4MockRecord({ draft, pack, completedAt: 1700000000000 });
  assert.equal(record.listening.score, 1);
  assert.equal(record.listening.total, 2);
  assert.equal(record.listening.scaled, 124.3);
  assert.equal(record.reading.score, 2);
  assert.equal(record.reading.scaled, 248.5);
  assert.equal(record.wrong.length, 1);
  assert.equal(record.wrong[0].id, 'l1:1');
  assert.equal(record.wrong[0].source, 'mock');
  assert.equal(record.flags && typeof record.flags, 'object');
  assert.equal(record.totalScore, record.listening.scaled + record.reading.scaled + record.writing.score + record.translation.score);
  assert.equal(record.maxScore, 710);
  assert.equal(record.elapsedSec, 0);
});

test('翻译估分随关键词覆盖和长度提升，空文本为 0', () => {
  const empty = estimateCet4Translation('', pack.translation[0].reference);
  assert.equal(empty.score, 0);
  const partial = estimateCet4Translation('Chinese festivals are celebrated.', pack.translation[0].reference);
  const full = estimateCet4Translation(pack.translation[0].reference, pack.translation[0].reference);
  assert.ok(full.score > partial.score);
  assert.ok(partial.score > 0);
});

test('写作估分与空文本处理', () => {
  assert.equal(estimateCet4Writing('').score, 0);
  const result = estimateCet4Writing('Time management is important for students. '.repeat(30));
  assert.ok(result.score > 0 && result.score <= 106.5);
  assert.ok(result.band >= 4);
});

test('新模考草稿默认 125 分钟并分配写译题目', () => {
  const draft = createCet4MockDraft(pack, 0, 'x');
  assert.equal(draft.remainingSec, CET4_MOCK_DURATION);
  assert.equal(draft.writingId, 'w1');
  assert.equal(draft.translationId, 't1');
  assert.deepEqual(draft.answers, {});
  assert.deepEqual(draft.flags, {});
});

import {remainingSeconds} from "./cet4-mock-score.js";
test("mock clock observes elapsed wall time without expiring pre-upgrade drafts",()=>{
  assert.equal(remainingSeconds({remainingSec:220}),220);
  const draft={remainingSec:200,deadline:500000};
  assert.equal(remainingSeconds(draft,0),200);
  assert.equal(remainingSeconds(draft,430300),70);
  assert.equal(remainingSeconds(draft,500001),0);
});
