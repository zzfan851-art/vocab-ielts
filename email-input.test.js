import test from 'node:test';
import assert from 'node:assert/strict';
import {emailFormatProblem,isValidEmail} from './email-input.js';

test('accepts normal, plus-addressed and uppercase emails', () => {
  for (const email of ['student@example.com', 'a.b+tag@sub.example.co.uk', 'UPPER@EXAMPLE.COM', '  user@example.com  '])
    assert.equal(emailFormatProblem(email), '', email);
});

test('rejects malformed emails before calling auth', () => {
  for (const email of ['abc', 'a@', '@b.com', 'a@b', 'a b@c.com', 'a@b..com', 'a@b.com.', 'a@-b.com', 'a@b-.com', '测试@例子.中国', '<img src=x>@x.com', 'a'.repeat(300)+'@example.com'])
    assert.equal(emailFormatProblem(email), '邮箱格式不正确', email);
  for (const email of ['', '   ']) assert.equal(emailFormatProblem(email), '请输入邮箱地址');
  assert.equal(isValidEmail('student@example.com'), true);
  assert.equal(isValidEmail('abc'), false);
});
