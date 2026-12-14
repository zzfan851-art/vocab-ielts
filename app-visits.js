import { randomId } from './compat.js';

const desk = 'https://vocab-ielts-product-workspace.astutewombat16.chatgpt.site';
const key = 'vocab-visit-state-v1';
const day = time => new Date(time + 8 * 3600000).toISOString().slice(0, 10);
export function nextVisit(previous, now, user) {
  const fresh = !previous || previous.user !== user && previous.user !== null ||
    now - previous.last >= 30 * 60000 || now < previous.last || day(now) !== day(previous.last);
  return fresh ? {id: randomId(), start: now, last: now, user} : {...previous, last: now, user};
}

export function trackVisits(client, getUser) {
  if (location.hostname !== 'ielts.games' || new URLSearchParams(location.search).has('ops')) return;
  let sending = false;
  let lastTouch = 0;
  async function touch(force = false) {
    if (document.hidden || sending) return;
    const now = Date.now();
    if (!force && now - lastTouch < 15000) return;
    lastTouch = now;
    try {
      const user = getUser()?.id || null;
      const previous = JSON.parse(localStorage.getItem(key) || 'null');
      const visit = nextVisit(previous, now, user);
      localStorage.setItem(key, JSON.stringify(visit));
      const sent = visit.id + ':' + user;
      if (!navigator.onLine || localStorage.getItem(key + '-sent') === sent) return;
      let browser = localStorage.getItem('vocab-ops-device-v1');
      if (!browser) {
        browser = randomId();
        localStorage.setItem('vocab-ops-device-v1', browser);
      }
      sending = true;
      const {error} = await client.rpc('vocab_log_visit', {
        visit_id: visit.id, browser_id: browser, started: new Date(visit.start).toISOString()
      });
      if (!error) localStorage.setItem(key + '-sent', sent);
    } catch { /* Analytics must not block the app. */ }
    finally { sending = false; }
  }
  const resume = () => void touch(true);
  for (const type of ['pointerdown','keydown','scroll']) {
    window.addEventListener(type, () => void touch(), {passive:true});
  }
  document.addEventListener('visibilitychange', resume);
  window.addEventListener('online', resume);
  client.auth.onAuthStateChange(() => setTimeout(resume, 0));
  resume();
}

export async function sendActivity(client, download = false) {
  const {data,error} = await client.rpc('vocab_daily_activity');
  if (error) throw error;
  const report = {type:'vocab-activity-v1',generated:data.generated,days:data.days||[]};
  if (!download && window.opener && !window.opener.closed) {
    window.opener.postMessage(report, desk);
    return;
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify(report)],{type:'application/json'}));
  link.download = 'vocab-activity.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
