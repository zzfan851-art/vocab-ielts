import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const worker = await readFile(new URL('./public/sw.js', import.meta.url), 'utf8');
const scope = 'https://example.test/vocab/';

function boot() {
  const listeners = new Map();
  const notifications = [];
  const opened = [];
  const focused = [];
  const navigated = [];
  const client = {
    url: scope,
    focus: async () => { focused.push('home'); },
    navigate: async url => { navigated.push(url); }
  };
  const self = {
    location: { href: scope + 'sw.js' },
    registration: {
      scope,
      showNotification: async (title, options) => { notifications.push({ title, options }); }
    },
    clients: {
      matchAll: async () => [client],
      openWindow: async url => { opened.push(url); }
    },
    addEventListener(name, callback) { listeners.set(name, callback); }
  };
  runInNewContext(worker, { self, caches: {}, fetch: async () => new Response(''), URL, Response, Promise, Set, Map, console });
  async function dispatch(name, event) {
    let wait;
    const wrapped = { ...event, waitUntil(value) { wait = value; } };
    listeners.get(name)(wrapped);
    if (wait) await wait;
  }
  return { dispatch, notifications, opened, focused, navigated, client };
}

test('好友消息 push 使用消息标题、内容和深链', async () => {
  const app = boot();
  await app.dispatch('push', {
    data: { json: () => ({ type: 'friend-message', title: '学习伙伴A 发来一条消息', body: '晚上一起练听力吗？', url: './?view=partners&tab=messages', tag: 'vocab-message-abc' }) }
  });
  assert.equal(app.notifications.length, 1);
  assert.equal(app.notifications[0].title, '学习伙伴A 发来一条消息');
  assert.equal(app.notifications[0].options.body, '晚上一起练听力吗？');
  assert.equal(app.notifications[0].options.tag, 'vocab-message-abc');
  assert.match(app.notifications[0].options.data.url, /view=partners/);
});

test('没有 payload 的每日提醒保持原有默认文案', async () => {
  const app = boot();
  await app.dispatch('push', { data: { json: () => ({ type: 'daily-review' }) } });
  assert.equal(app.notifications[0].title, 'Vocab IELTS');
  assert.match(app.notifications[0].options.body, /每日复习/);
});

test('点击消息通知会导航到对应页面', async () => {
  const app = boot();
  let closed = false;
  await app.dispatch('notificationclick', {
    notification: {
      close: () => { closed = true; },
      data: { url: scope + '?view=partners&tab=messages' }
    }
  });
  assert.equal(closed, true);
  assert.equal(app.focused.length, 1);
  assert.equal(app.navigated[0], scope + '?view=partners&tab=messages');
});
