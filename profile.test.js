import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_PROFILE, AVATAR_PRESETS, normalizeProfile, displayName, initialsOf, presetStyle } from './profile.js';

test('normalizeProfile 兜底与裁剪', () => {
  assert.deepEqual(normalizeProfile(null), { ...DEFAULT_PROFILE });
  assert.equal(normalizeProfile({ name: '  Alice  ' }).name, 'Alice');
  assert.equal(normalizeProfile({ name: 'x'.repeat(50) }).name.length, 20);
  assert.equal(normalizeProfile({ avatarType: 'photo', photo: 'https://x/y.png' }).avatarType, 'initial');
  assert.equal(normalizeProfile({ avatarIndex: 99 }).avatarIndex, AVATAR_PRESETS.length - 1);
});

test('displayName 昵称优先，其次邮箱前缀', () => {
  assert.equal(displayName({ name: '小明' }, 'a@b.com'), '小明');
  assert.equal(displayName({ name: '' }, 'alice@example.com'), 'alice');
  assert.equal(displayName({}, ''), '学员');
});

test('initialsOf 支持中英文', () => {
  assert.equal(initialsOf('小明'), '小');
  assert.equal(initialsOf('Alice Zhang'), 'AZ');
  assert.equal(initialsOf('bob'), 'BO');
  assert.equal(initialsOf(''), 'V');
});

test('presetStyle 返回预设渐变', () => {
  assert.equal(presetStyle(0), AVATAR_PRESETS[0].bg);
  assert.equal(presetStyle(999), AVATAR_PRESETS[AVATAR_PRESETS.length - 1].bg);
});
