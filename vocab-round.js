// 四六级词汇单轮学习状态：模式进度与历史掌握分开，错误按轮记录。
export const VOCAB_MODES = ['recognition', 'listening', 'typing'];
export const RETRY_MS = 10 * 60 * 1000;
export const DAY_MS = 24 * 60 * 60 * 1000;
export const REVIEW_MS = 3 * DAY_MS;

export function recordWordError(state, word, now = Date.now()) {
  const prev = state.words?.[word] || { seen: 0, known: 0, wrong: 0 };
  const next = {
    ...prev,
    wrong: (Number(prev.wrong) || 0) + 1,
    status: 'learning',
    nextAt: now + RETRY_MS,
    lastAt: new Date(now).toISOString()
  };
  state.words ??= {};
  state.words[word] = next;
  return next;
}

/**
 * 完成一个模式；只有当前轮三个模式全部完成才写入今日完成词。
 * 本轮出现过错误：10 分钟后复习，保持 learning，不计入 known；历史 modes 仅作兼容/统计。
 */
export function advanceWordRound(state, { word, mode, round, now = Date.now(), dayKey }) {
  state.words ??= {};
  const prev = state.words[word] || { seen: 0, known: 0, wrong: 0 };
  const roundModes = { ...(round?.modes || {}), [mode]: true };
  const roundWrong = Number(round?.wrong) || 0;
  const complete = VOCAB_MODES.every(key => roundModes[key]);
  // 只看本轮错误；prev.wrong 是历史累计，不阻断后续轮次掌握。
  const roundClean = roundWrong === 0;
  const next = {
    ...prev,
    modes: { ...(prev.modes || {}), [mode]: true },
    seen: (Number(prev.seen) || 0) + 1,
    lastAt: new Date(now).toISOString(),
    nextAt: complete
      ? now + (roundClean ? ((Number(prev.known) || 0) >= 1 ? REVIEW_MS : DAY_MS) : RETRY_MS)
      : now + RETRY_MS,
    status: complete ? (roundClean ? 'mastered' : 'learning') : (prev.status === 'mastered' ? 'mastered' : 'learning')
  };
  if (complete && roundClean) next.known = (Number(prev.known) || 0) + 1;
  state.words[word] = next;
  if (complete && dayKey) {
    state.daily ??= {};
    state.daily[dayKey] = [...new Set([...(state.daily[dayKey] || []), word])];
  }
  return { record: next, complete, clean: roundClean, roundModes, roundWrong, dayKey };
}

export function canAdvancePending(captured, current, { dayKey, account, index, mode, word } = {}) {
  if (!captured || !current || captured !== current) return false;
  if (index !== undefined && captured.index !== index) return false;
  if (mode !== undefined && captured.mode !== mode) return false;
  if (word !== undefined && captured.items?.[captured.index]?.word !== word) return false;
  if (captured.dayKey !== undefined && dayKey !== undefined && captured.dayKey !== dayKey) return false;
  if (captured.account !== undefined && account !== undefined && captured.account !== account) return false;
  return true;
}
