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

  async function disable(client) {
    const subscription = await (await activeRegistration()).pushManager.getSubscription();
    if (subscription) {
      const { error } = await client.rpc('vocab_delete_push_reminder', { push_endpoint: subscription.endpoint });
      if (error) throw new Error('未能关闭云端推送，请稍后重试');
      await subscription.unsubscribe();
    }
    try { localStorage.removeItem(SUBSCRIPTION_KEY); } catch { /* 忽略 */ }
    refresh();
  }

  async function enable() {
    const user = getUser();
    const client = getClient();
    if (!client || !user) throw new Error('登录后可开启手机推送');
    if (!supported()) throw new Error('iPhone / iPad 请先添加到主屏幕，再从图标打开。其他设备请使用支持推送的系统浏览器。');
    if (Notification.permission !== 'granted') {
      const permission = await requestPermission();
      if (permission !== 'granted') throw new Error('请在系统或浏览器设置中允许通知');
    }
    const config = getConfig();
    const response = await fetch(new URL('/functions/v1/vocab-push', config.url));
    if (!response.ok) throw new Error('云端推送暂不可用');
    const { publicKey } = await response.json();
    if (!publicKey) throw new Error('云端推送尚未配置');
    const registration = await activeRegistration();
    const existing = await registration.pushManager.getSubscription();
    const subscription = existing || await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: Uint8Array.from(atob(publicKey.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))
    });
    if (getUser()?.id !== user.id) throw new Error('账号已切换，请重新尝试');
    await save(client, subscription, getTime());
    try { localStorage.setItem(SUBSCRIPTION_KEY, user.id); } catch { /* 忽略 */ }
    refresh();
    return true;
  }

  button?.addEventListener('click', async () => {
    const user = getUser();
    const client = getClient();
    if (!client || !user) { status.textContent = '登录后可开启手机推送。'; return; }
    if (!supported()) {
      status.textContent = 'iPhone / iPad 请先添加到主屏幕，再从图标打开。其他设备请使用支持推送的系统浏览器。';
      return;
    }
    if (changing) return;
    changing = button.disabled = true;
    try {
      if (refresh()) {
        await disable(client);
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
      if (!refresh()) return;
      const subscription = await (await activeRegistration()).pushManager.getSubscription();
      if (!subscription) {
        try { localStorage.removeItem(SUBSCRIPTION_KEY); } catch { /* 忽略 */ }
        refresh();
        throw new Error('推送订阅已失效，请重新开启手机推送');
      }
      await save(getClient(), subscription, getTime());
      status.textContent = '手机推送时间已更新。';
    },
    async stopForSignOut() {
      if (!getUser() || owner() !== getUser().id) return;
      try { await disable(getClient()); }
      catch (error) {
        const subscription = await (await activeRegistration()).pushManager.getSubscription();
        if (subscription) await subscription.unsubscribe();
        try { localStorage.removeItem(SUBSCRIPTION_KEY); } catch { /* 忽略 */ }
        refresh();
      }
    }
  };
}
