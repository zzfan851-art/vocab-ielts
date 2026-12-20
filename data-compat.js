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
  // 旧版首次答错后退出的记录没有复习时间。
  for (const [key, word] of Object.entries(out.words)) {
    if (word.status === 'learning' && !(Number(word.nextAt) > 0)) {
      out.words[key] = { ...word, nextAt: stamp(word.lastAt) + 600000 };
    }
  }
  out.daily = normalizeDaily(raw.daily);
  out.practice = objectOf(raw.practice);
  out.writing = objectOf(raw.writing);
  out.translation = objectOf(raw.translation);
  out.mistakes = Array.isArray(raw.mistakes) ? raw.mistakes.filter(item => isObject(item) && typeof item.id === 'string' && typeof item.q === 'string' && Array.isArray(item.options) && Number.isInteger(item.answer)) : [];
  out.plan = Array.isArray(raw.plan) ? raw.plan.filter(item => isObject(item) && typeof item.id === 'string' && typeof item.title === 'string').map(item => ({ ...item, done: !!item.done })) : [];
  out.examDate = typeof raw.examDate === 'string' ? raw.examDate : '';
  out.streak = Number.isFinite(Number(raw.streak)) ? Math.max(0, Math.round(Number(raw.streak))) : 0;
  out.lastStudy = typeof raw.lastStudy === 'string' ? raw.lastStudy : '';
  out.exams = Array.isArray(raw.exams)
    ? raw.exams.filter(item => isObject(item) && typeof item.id === 'string' && Number.isFinite(Number(item.totalScore))).slice(0, 30)
    : [];
  out.mockDraft = isObject(raw.mockDraft) && typeof raw.mockDraft.id === 'string' && Number.isFinite(Number(raw.mockDraft.remainingSec))
    ? { ...raw.mockDraft, answers: isObject(raw.mockDraft.answers) ? raw.mockDraft.answers : {}, flags: isObject(raw.mockDraft.flags) ? raw.mockDraft.flags : {}, writingText: typeof raw.mockDraft.writingText === 'string' ? raw.mockDraft.writingText : '', translationText: typeof raw.mockDraft.translationText === 'string' ? raw.mockDraft.translationText : '' }
    : null;
  return out;
}

export function normalizeCet6(raw) {
  const c = normalizeCet4(raw);
  return {
    words: c.words,
    daily: c.daily,
    streak: c.streak,
    lastStudy: c.lastStudy
  };
}


function wordScore(state) {
  if (!isObject(state)) return -1;
  let score = Number(state.seen) || 0;
  if (state.status === 'mastered') score += 100;
  else if (state.status === 'learning') score += 10;
  const modes = isObject(state.modes) ? state.modes : {};
  score += Object.values(modes).filter(Boolean).length * 5;
  return score;
}
function stamp(value) {
  return Number(new Date(value || 0)) || 0;
}

// 同一账号多设备同步：收藏等非学习改动不能覆盖另一台设备的学习进度。

export function mergeCet4Exams(local = [], remote = []) {
  const map = new Map();
  for (const item of [...(remote || []), ...(local || [])]) {
    if (!isObject(item) || !item.id) continue;
    const prev = map.get(item.id);
    if (!prev || Number(item.completedAt || 0) >= Number(prev.completedAt || 0)) map.set(item.id, item);
  }
  return [...map.values()].sort((a, b) => Number(b.completedAt || 0) - Number(a.completedAt || 0)).slice(0, 30);
}
export function mergeCet4Draft(local, remote, exams=[]) {
  const submitted=new Set(exams.map(exam=>exam.id));
  if(submitted.has(local?.id))local=null;
  if(submitted.has(remote?.id))remote=null;
  if (!isObject(local)) return isObject(remote) ? remote : null;
  if (!isObject(remote)) return local;
  return Number(remote.updatedAt || 0) > Number(local.updatedAt || 0) ? remote : local;
}

export function mergeWordRecord(local, remote) {
  if (!isObject(local)) return remote;
  if (!isObject(remote)) return local;
  const localProgress = stamp(local.progressAt);
  const remoteProgress = stamp(remote.progressAt);
  const localScore = wordScore(local);
  const remoteScore = wordScore(remote);
  let base;
  if (localProgress || remoteProgress) {
    base = remoteProgress > localProgress ? remote : local;
  } else if (remoteScore > localScore) base = remote;
  else if (localScore > remoteScore) base = local;
  else base = stamp(remote.updatedAt) > stamp(local.updatedAt) ? remote : local;
  const localModes = isObject(local.modes) ? local.modes : {};
  const remoteModes = isObject(remote.modes) ? remote.modes : {};
  const modes = {};
  for (const key of ['recognition', 'listening', 'typing']) modes[key] = !!(localModes[key] || remoteModes[key]);
  return {
    ...base,
    saved: !!(local.saved || remote.saved),
    modes,
    updatedAt: stamp(remote.updatedAt) > stamp(local.updatedAt) ? remote.updatedAt : local.updatedAt,
    progressAt: stamp(remote.progressAt) > stamp(local.progressAt) ? remote.progressAt : local.progressAt
  };
}

export function mergeCet4WordRecord(local, remote) {
  if (!isObject(local)) return remote;
  if (!isObject(remote)) return local;
  // 同时作答时优先保留待加强状态，其次取更早的复习时间。
  const delta = stamp(remote.lastAt) - stamp(local.lastAt)
    || Number(remote.status === 'learning') - Number(local.status === 'learning')
    || (Number(local.nextAt) || 0) - (Number(remote.nextAt) || 0);
  const base = delta > 0 ? remote : local;
  const localModes = isObject(local.modes) ? local.modes : {};
  const remoteModes = isObject(remote.modes) ? remote.modes : {};
  const modes = {};
  for (const key of ['recognition', 'listening', 'typing']) modes[key] = !!(localModes[key] || remoteModes[key]);
  return {
    ...base,
    modes,
    seen: Math.max(Number(local.seen) || 0, Number(remote.seen) || 0),
    known: Math.max(Number(local.known) || 0, Number(remote.known) || 0),
    wrong: Math.max(Number(local.wrong) || 0, Number(remote.wrong) || 0),
    status: base.status ?? (base === local ? remote : local).status
  };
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
  out.cet6 = normalizeCet6(raw.cet6);
  return out;
}
