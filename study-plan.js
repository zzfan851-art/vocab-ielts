export const DAILY_WORDS_BY_MINUTES = Object.freeze({15: 10, 30: 20, 60: 40, 90: 60});

export function planFor(data, mode) {
  const plan = data?.journey?.[`${mode}-plan`]?.value;
  return plan && typeof plan === 'object' ? plan : null;
}

export function dailyWordsForPlan(plan, fallback = 20) {
  const minutes = Number(plan?.minutes);
  return Object.prototype.hasOwnProperty.call(DAILY_WORDS_BY_MINUTES, minutes)
    ? DAILY_WORDS_BY_MINUTES[minutes]
    : fallback;
}

export function minutesForDailyWords(words, fallback = 30) {
  const n = Number(words);
  if (!Number.isFinite(n)) return fallback;
  let best = fallback, bestDiff = Infinity;
  for (const [minutes, value] of Object.entries(DAILY_WORDS_BY_MINUTES)) {
    const diff = Math.abs(value - n);
    if (diff < bestDiff) { best = Number(minutes); bestDiff = diff; }
  }
  return best;
}

export function daysUntil(date, now = new Date()) {
  if (!date) return null;
  const target = new Date(`${date}T00:00:00`);
  if (Number.isNaN(target.getTime())) return null;
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  return Math.ceil((target.getTime() - start.getTime()) / 86400000);
}

export function modeOrderForPlan(plan) {
  const weak = String(plan?.weak || '');
  if (weak === '听力') return ['listening', 'recognition', 'typing'];
  if (weak === '写作' || weak === '翻译') return ['typing', 'recognition', 'listening'];
  return ['recognition', 'listening', 'typing'];
}

export function buildStudyQueue({goal, done = 0, due = [], fresh = [], allowExtra = false, maxDue = 12}) {
  const remaining = Math.max(0, (Number(goal) || 0) - (Number(done) || 0));
  if (allowExtra) {
    const extraItems = due.slice(0, maxDue);
    return {items: extraItems, remaining: Math.max(0, remaining - extraItems.length), target: Number(goal) || 0, done: Number(done) || 0, due: due.length, fresh: fresh.length, extraDue: Math.max(0, due.length - extraItems.length), extra: true};
  }
  const dueTake = due.slice(0, Math.min(due.length, remaining));
  const freshTake = fresh.slice(0, Math.max(0, remaining - dueTake.length));
  const items = [...dueTake, ...freshTake];
  return {items, remaining, target: Number(goal) || 0, done: Number(done) || 0, due: due.length, fresh: fresh.length, extraDue: Math.max(0, due.length - dueTake.length), extra: false};
}

export function isAutoSchedulable(item) {
  const word = typeof item === 'string' ? item : (Array.isArray(item) ? item[0] : item?.word);
  const frq = Number(Array.isArray(item) ? item[6] : item?.frq) || 0;
  return String(word || '').length > 2 && (!frq || frq > 100);
}
