import test from 'node:test';
import assert from 'node:assert/strict';
import { CET6_PLAN } from './cet6.js';

test('六级分区骨架包含完整规划模块且标识唯一', () => {
  assert.ok(CET6_PLAN.length >= 8);
  const keys = CET6_PLAN.map(item => item.key);
  assert.equal(new Set(keys).size, keys.length);
  for (const item of CET6_PLAN) {
    assert.ok(item.title && item.desc && item.phase);
    assert.ok(['第一阶段', '第二阶段', '第三阶段', '后续规划'].includes(item.phase));
  }
});
