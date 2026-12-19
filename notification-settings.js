const SUBSCRIPTION_KEY = 'vocab-ielts-push-owner';

function requestPermission() {
  return new Promise(resolve => {
    let settled = false;
    const done = permission => { if (!settled) { settled = true; resolve(permission || 'default'); } };
    try {
      const result = Notification.requestPermission(done);
      if (result && typeof result.then === 'function') result.then(done, () => done(Notification.permission));
    } catch { done('denied'); }
  });
}

function supported() {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

async function activeRegistration() {
  const registration = await navigator.serviceWorker.getRegistration();
  if (!registration?.active) throw new Error('请刷新页面，等待通知服务就绪后重试');
  return registration;
}

export function setupPushSettings({ getClient, getUser, getConfig, getTime }) {
  const button = document.querySelector('#push-reminder-toggle');
  const status = document.querySelector('#push-reminder-status');
  let changing = false;
  const owner = () => { try { return localStorage.getItem(SUBSCRIPTION_KEY); } catch { return null; } };

  let pending = Promise.resolve();
  let signingOut = false;
  let generation = 0;

  // The subscription belongs to the browser origin, not to one tab.
  const revisionKey = SUBSCRIPTION_KEY + ':revision';
  const revision = () => localStorage.getItem(revisionKey);
  function invalidate() {
    localStorage.setItem(revisionKey, String(Number(revision() || 0) + 1));
  }

  function capture() {
    const id = getUser()?.id;
    const client = getClient();
    const originalOwner = owner();
    const startedAt = revision();
    if (!id || !client) throw new Error('请先登录');
    function check() {
      if (getUser()?.id !== id || getClient() !== client || owner() !== originalOwner || revision() !== startedAt)
        throw new Error('账号或订阅归属已切换，请重新尝试');
    }
    return { id, client, check };
  }

  // Keep requests ordered, including updates started before sign-out.
  function enqueue(work) {
    const result = pending.then(() => navigator.locks?.request
      ? navigator.locks.request(SUBSCRIPTION_KEY, work)
      : work());
    pending = result.catch(() => {});
    return result;
  }

  function isEnabled() {
    return !!getUser() && owner() === getUser().id && supported() && Notification.permission === 'granted';
  }

  function refresh() {
    const active = isEnabled();
    if (button) button.textContent = active ? '关闭手机推送' : '开启手机推送';
    return active;
  }

  async function save(client, subscription, time) {
    const { error } = await client.rpc('vocab_save_push_reminder', {
      subscription: subscription.toJSON(),
      reminder_time: time,
      zone: Intl.DateTimeFormat().resolvedOptions().timeZone
    });
    if (error) throw new Error('推送设置同步失败，请稍后重试');
  }

  async function disable(context, allowOffline = false) {
    const { client, check } = context;
    check();
    const { pushManager } = await activeRegistration();
    check();
    const subscription = await pushManager.getSubscription();
    check();
    if (subscription) {
      try {
        const { error } = await client.rpc('vocab_delete_push_reminder', { push_endpoint: subscription.endpoint });
        if (error) throw new Error('未能关闭云端推送，请稍后重试');
      } catch (error) {
        check();
        if (!allowOffline) throw error;
      }
      check();
      // The browser may rotate endpoints without changing the stored owner.
      const current = await pushManager.getSubscription();
      check();
      if (current && current.endpoint !== subscription.endpoint)
        throw new Error('推送订阅已切换，请核对后重试');
      const removed = current ? await current.unsubscribe() : true;
      check();
      if (removed === false) {
        const remaining = await pushManager.getSubscription();
        check();
        if (remaining) throw new Error('本机退订未完成，请重试或在系统设置中关闭通知');
      }
    }
    localStorage.removeItem(SUBSCRIPTION_KEY);
    invalidate();
    refresh();
  }

  async function enable() {
    if (signingOut) throw new Error('正在退出登录');
    const { id, client, check } = capture();
    const started = generation;
    function checkEnable() {
      check();
      if (started !== generation) throw new Error('推送操作已取消');
    }
    if (!supported()) throw new Error('iPhone / iPad 请先添加到主屏幕，再从图标打开。其他设备请使用支持推送的系统浏览器。');
    if (Notification.permission !== 'granted') {
      const permission = await requestPermission();
      if (permission !== 'granted') throw new Error('请在系统或浏览器设置中允许通知');
    }
    checkEnable();
    const config = getConfig();
    const response = await fetch(new URL('/functions/v1/vocab-push', config.url));
    if (!response.ok) throw new Error('云端推送暂不可用');
    const { publicKey } = await response.json();
    if (!publicKey) throw new Error('云端推送尚未配置');
    return enqueue(async () => {
      checkEnable();
      const registration = await activeRegistration();
      const existing = await registration.pushManager.getSubscription();
      checkEnable();
      const subscription = existing || await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: Uint8Array.from(atob(publicKey.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))
      });
      checkEnable();
      await save(client, subscription, getTime());
      check();
      localStorage.setItem(SUBSCRIPTION_KEY, id);
      invalidate();
      refresh();
      return true;
    });
  }

  button?.addEventListener('click', async () => {
    const user = getUser();
    const client = getClient();
    if (!client || !user) { status.textContent = '登录后可开启手机推送。'; return; }
    if (!supported()) {
      status.textContent = 'iPhone / iPad 请先添加到主屏幕，再从图标打开。其他设备请使用支持推送的系统浏览器。';
      return;
    }
    if (changing || signingOut) return;
    changing = button.disabled = true;
    try {
      if (refresh()) {
        generation++;
        const context = capture();
        await enqueue(() => disable(context));
        status.textContent = '本机手机推送已关闭。';
        return;
      }
      status.textContent = '正在开启手机推送…';
      await enable();
      status.textContent = '手机推送已开启。每日提醒和好友消息会按此设备发送。';
    } catch (error) {
      status.textContent = (error instanceof Error && error.message) || '无法更新通知设置，请稍后重试';
    } finally {
      changing = button.disabled = false;
      refresh();
    }
  });

  return {
    refresh,
    isEnabled,
    isSupported: supported,
    enable,
    async updateTime() {
      if (signingOut || !refresh()) return;
      const { client, check } = capture();
      const time = getTime();
      return enqueue(async () => {
        check();
        const subscription = await (await activeRegistration()).pushManager.getSubscription();
        check();
        if (!subscription) {
          localStorage.removeItem(SUBSCRIPTION_KEY);
          invalidate();
          refresh();
          throw new Error('推送订阅已失效，请重新开启手机推送');
        }
        await save(client, subscription, time);
        check();
        if (status) status.textContent = '手机推送时间已更新。';
      });
    },
    async stopForSignOut() {
      if (!getUser() || signingOut) return;
      const id = getUser().id;
      const client = getClient();
      signingOut = true;
      generation++;
      try {
        await enqueue(async () => {
          if (getUser()?.id !== id || getClient() !== client) return;
          // Also cancel an enable still waiting on permission in another tab.
          invalidate();
          if (owner() !== id) return;
          const context = capture();
          await disable(context, true);
        });
      } finally {
        signingOut = false;
      }
    }
  };
}
