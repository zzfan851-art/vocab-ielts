// 从 0.8.0 起的本地/云端/备份数据归一化：坏数据只丢弃，不让整个应用崩掉。
const isObject = value => !!value && typeof value === 'object' && !Array.isArray(value);
const stringArray = value => Array.isArray(value) ? [...new Set(value.filter(item => typeof item === 'string'))] : [];
const objectOf = value => isObject(value) ? value : {};

function normalizeWords(raw) {
  if (!isObject(raw)) return {};
  const out = {};
  for (const [id, value] of Object.entries(raw)) {
    if (!id || !isObject(value)) continue;
    out[id] = value;
  }
  return out;
}

function normalizeCustomWords(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  return raw.filter(item => isObject(item) && typeof item.id === 'string' && typeof item.word === 'string' && typeof item.meaning === 'string' && !seen.has(item.id) && seen.add(item.id));
}

function normalizeDaily(raw) {
  if (!isObject(raw)) return {};
  const out = {};
  for (const [day, ids] of Object.entries(raw)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) continue;
    out[day] = stringArray(ids);
  }
  return out;
}

function normalizeQuizzes(raw) {
  if (!isObject(raw)) return {};
  const out = {};
  for (const [day, quiz] of Object.entries(raw)) {
    if (!isObject(quiz) || !Array.isArray(quiz.questions) || !Array.isArray(quiz.answers)) continue;
    if (!quiz.questions.every(q => isObject(q) && typeof q.word === 'string' && typeof q.meaning === 'string')) continue;
    if (!quiz.answers.every(answer => typeof answer === 'boolean')) continue;
    out[day] = quiz;
  }
  return out;
}

function normalizeSessions(raw) {
  if (!isObject(raw)) return {};
  const out = {};
  for (const [id, session] of Object.entries(raw)) {
    if (!isObject(session) || typeof session.day !== 'string') continue;
    const ms = Number(session.ms);
    out[id] = { ...session, ms: Number.isFinite(ms) && ms >= 0 ? ms : 0 };
  }
  return out;
}


export function normalizeCet4(raw) {
  if (!isObject(raw)) return {};
  const out = { ...raw };
  out.words = normalizeWords(raw.words);
  out.daily = normalizeDaily(raw.daily);
  out.practice = objectOf(raw.practice);
  out.writing = objectOf(raw.writing);
  out.translation = objectOf(raw.translation);
  out.mistakes = Array.isArray(raw.mistakes) ? raw.mistakes.filter(item => isObject(item) && typeof item.id === 'string' && typeof item.q === 'string' && Array.isArray(item.options) && Number.isInteger(item.answer)) : [];
  out.plan = Array.isArray(raw.plan) ? raw.plan.filter(item => isObject(item) && typeof item.id === 'string' && typeof item.title === 'string').map(item => ({ ...item, done: !!item.done })) : [];
  out.examDate = typeof raw.examDate === 'string' ? raw.examDate : '';
  out.streak = Number.isFinite(Number(raw.streak)) ? Math.max(0, Math.round(Number(raw.streak))) : 0;
  out.lastStudy = typeof raw.lastStudy === 'string' ? raw.lastStudy : '';
  return out;
}

export function normalizeSavedData(raw) {
  if (!isObject(raw)) return {};
  const out = { ...raw };
  out.words = normalizeWords(raw.words);
  out.customWords = normalizeCustomWords(raw.customWords);
  out.deletedCustomWords = objectOf(raw.deletedCustomWords);
  out.daily = normalizeDaily(raw.daily);
  out.sessions = normalizeSessions(raw.sessions);
  out.quizzes = normalizeQuizzes(raw.quizzes);
  out.history = stringArray(raw.history).slice(0, 10);
  out.aiGrades = Array.isArray(raw.aiGrades) ? raw.aiGrades.filter(item => isObject(item) && Number.isFinite(Number(item.at))) : [];
  out.examArchive = Array.isArray(raw.examArchive) ? raw.examArchive.filter(item => isObject(item) && item.examId) : [];
  out.examEntries = objectOf(raw.examEntries);
  const goal = Number(raw.goal);
  out.goal = Number.isFinite(goal) ? Math.max(5, Math.min(100, Math.round(goal))) : 20;
  const streak = Number(raw.streak);
  out.streak = Number.isFinite(streak) && streak >= 0 ? Math.round(streak) : 0;
  out.lastStudy = typeof raw.lastStudy === 'string' ? raw.lastStudy : '';
  out.updatedAt = typeof raw.updatedAt === 'string' ? raw.updatedAt : '';
  out.cet4 = normalizeCet4(raw.cet4);
  return out;
}
