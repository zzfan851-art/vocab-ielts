import test from 'node:test';
import assert from 'node:assert/strict';
import { hasOwn, randomId, timeoutSignal } from './compat.js';

test('hasOwn 在缺失对象和原型链场景下安全', () => {
  assert.equal(hasOwn({ a: 1 }, 'a'), true);
  assert.equal(hasOwn({ a: 1 }, 'toString'), false);
  assert.equal(hasOwn(null, 'a'), false);
});

test('randomId 生成非空且不重复的 id', () => {
  const ids = new Set(Array.from({ length: 20 }, () => randomId()));
  assert.equal(ids.size, 20);
  for (const id of ids) assert.ok(typeof id === 'string' && id.length > 8);
});

test('crypto.randomUUID 缺失时 randomId 仍能生成稳定 id', () => {
  const original = crypto.randomUUID;
  try {
    Object.defineProperty(crypto, 'randomUUID', { value: undefined, configurable: true });
    const value = randomId();
    assert.ok(typeof value === 'string' && value.length > 8);
    assert.notEqual(value, randomId());
  } finally {
    Object.defineProperty(crypto, 'randomUUID', { value: original, configurable: true });
  }
});

test('timeoutSignal 会返回可用的 AbortSignal', async () => {
  const signal = timeoutSignal(20);
  assert.ok(signal);
  assert.equal(signal.aborted, false);
  await new Promise(resolve => setTimeout(resolve, 60));
  assert.equal(signal.aborted, true);
});

test('timeoutSignal 在 AbortSignal.timeout 缺失时回退到 AbortController', async () => {
  const original = AbortSignal.timeout;
  let signal;
  try {
    Object.defineProperty(AbortSignal, 'timeout', { value: undefined, configurable: true });
    signal = timeoutSignal(15);
    assert.ok(signal);
    await new Promise(resolve => setTimeout(resolve, 50));
    assert.equal(signal.aborted, true);
  } finally {
    Object.defineProperty(AbortSignal, 'timeout', { value: original, configurable: true });
  }
});
