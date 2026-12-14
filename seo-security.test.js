import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('./', import.meta.url);
const read = path => readFile(new URL(path, root), 'utf8');

test('robots.txt 与 sitemap.xml 会随构建发布', async () => {
  const robots = await read('public/robots.txt');
  const sitemap = await read('public/sitemap.xml');
  assert.match(robots, /Sitemap: https:\/\/ielts\.games\/sitemap\.xml/);
  assert.match(sitemap, /<loc>https:\/\/ielts\.games\/<\/loc>/);
});

test('EdgeOne 安全响应头覆盖巡检要求且不误禁麦克风', async () => {
  const config = JSON.parse(await read('edgeone.json'));
  const headers = config.headers.flatMap(rule => rule.headers);
  const byKey = new Map(headers.map(header => [header.key, header.value]));
  assert.equal(byKey.get('X-Content-Type-Options'), 'nosniff');
  assert.equal(byKey.get('X-Frame-Options'), 'SAMEORIGIN');
  assert.equal(byKey.get('Referrer-Policy'), 'strict-origin-when-cross-origin');
  assert.match(byKey.get('Permissions-Policy'), /microphone=\(self\)/);
  assert.doesNotMatch(byKey.get('Permissions-Policy'), /microphone=\(\)/);
});
