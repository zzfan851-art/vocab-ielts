import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { existsSync, statSync } from 'node:fs';

const practice = JSON.parse(await readFile(new URL('./public/cet4/practice.json', import.meta.url), 'utf8'));
const manifest = JSON.parse(await readFile(new URL('./public/cet4/manifest.json', import.meta.url), 'utf8'));
const words = JSON.parse(await readFile(new URL('./public/cet4/words.json', import.meta.url), 'utf8'));

test('四级词库数量与 manifest 一致', () => {
  assert.equal(manifest.counts.total, words.length);
  assert.equal(words.length, 4926);
  assert.ok(words.every(row => Array.isArray(row) && row[0] && row[2]));
});

test('四级听力每篇都有完整音源与 5 道带解析的选择题', async () => {
  assert.equal(practice.listening.length, 6);
  for (const item of practice.listening) {
    assert.ok(item.id && item.title && item.script.length > 400, item.id);
    assert.ok(item.audio, `${item.id} 缺少 audio`);
    const file = new URL('./public/' + item.audio.replace(/^\.\//, ''), import.meta.url);
    assert.ok(existsSync(file), `${item.id} 音频不存在`);
    assert.ok(statSync(file).size > 10000, `${item.id} 音频过小`);
    const head = Buffer.from(await readFile(file)).subarray(4, 8).toString('ascii');
    assert.equal(head, 'ftyp');
    assert.equal(item.questions.length, 5);
    for (const q of item.questions) {
      assert.equal(q.options.length, 4);
      assert.ok(Number.isInteger(q.answer) && q.answer >= 0 && q.answer < 4);
      assert.ok(q.explain && q.explain.length > 4);
    }
  }
});

test('四级阅读与写译内容结构完整', () => {
  assert.equal(practice.reading.length, 4);
  for (const item of practice.reading) {
    assert.ok(item.text.length > 300);
    assert.equal(item.questions.length, 5);
    for (const q of item.questions) {
      assert.equal(q.options.length, 4);
      assert.ok(Number.isInteger(q.answer) && q.answer >= 0 && q.answer < 4);
      assert.ok(q.explain);
    }
  }
  assert.equal(practice.writing.length, 4);
  for (const item of practice.writing) {
    assert.ok(item.prompt && item.words > 0);
  }
  assert.equal(practice.translation.length, 4);
  for (const item of practice.translation) {
    assert.ok(item.zh && item.reference);
  }
});
