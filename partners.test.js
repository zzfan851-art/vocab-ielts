import test from 'node:test';
import assert from 'node:assert/strict';
import { pickLatestPresence } from './partners.js';

test('pickLatestPresence 选择 online_at 最新的记录', () => {
  const older = { mode: 'ielts', online_at: 1000 };
  const newer = { mode: 'cet4', online_at: 2000 };
  assert.equal(pickLatestPresence([older, newer]), newer);
  assert.equal(pickLatestPresence([newer, older]), newer);
});

test('pickLatestPresence 同时间取后出现的记录，缺时间按 0 处理', () => {
  const first = { mode: 'ielts' };
  const second = { mode: 'cet4', online_at: 0 };
  assert.equal(pickLatestPresence([first, second]), second);
  assert.equal(pickLatestPresence([]), null);
  assert.equal(pickLatestPresence(null), null);
});

test('pickLatestPresence 保留单端在线状态', () => {
  const only = { mode: 'ielts', online_at: 42 };
  assert.equal(pickLatestPresence([only]), only);
});
