export function localDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function normalizeAnswer(value) {
  return String(value ?? "")
    .normalize("NFKC")
    .toLocaleLowerCase("en-US")
    .replace(/[’‘]/g, "'")
    .replace(/[‐‑‒–—]/g, "-")
    .trim()
    .replace(/\s+/g, " ");
}

export function calculateNextReview(previous = {}, rating = "good", now = new Date()) {
  const reps = Number.isFinite(previous.repetitions) ? previous.repetitions : 0;
  let intervalDays = Number.isFinite(previous.intervalDays) ? previous.intervalDays : 0;
  let ease = Number.isFinite(previous.ease) && previous.ease > 0 ? previous.ease : 2.5;
  let status = "learning";
  let due;

  if (rating === "again") {
    intervalDays = 0;
    ease = Math.max(1.3, ease - 0.2);
    due = new Date(now.getTime() + 10 * 60 * 1000);
  } else {
    if (reps === 0) intervalDays = 1;
    else if (reps === 1) intervalDays = 3;
    else intervalDays = Math.max(4, Math.round(intervalDays * ease));
    ease = Math.min(3.0, ease + 0.05);
    status = intervalDays >= 14 ? "mastered" : "learning";
    due = new Date(now.getTime() + intervalDays * 86400000);
  }

  return {
    status,
    seen: (previous.seen || 0) + 1,
    repetitions: rating === "again" ? 0 : reps + 1,
    intervalDays,
    ease,
    dueAt: due.toISOString(),
    lastSeen: now.toISOString(),
    updatedAt: now.toISOString()
  };
}

export function isDateDue(dueAt, now = new Date()) {
  if (!dueAt) return false;
  const due = new Date(dueAt).getTime();
  return Number.isFinite(due) && due <= now.getTime();
}

export function mergeTimestampedItems(localItems = [], remoteItems = [], deleted = {}) {
  const byId = new Map();
  for (const item of [...localItems, ...remoteItems]) {
    if (!item?.id) continue;
    const current = byId.get(item.id);
    if (!current || new Date(item.updatedAt || 0) >= new Date(current.updatedAt || 0)) {
      byId.set(item.id, item);
    }
  }
  for (const [id, deletedAt] of Object.entries(deleted || {})) {
    const item = byId.get(id);
    if (item && new Date(deletedAt) >= new Date(item.updatedAt || 0)) byId.delete(id);
  }
  return [...byId.values()];
}

export function isAnswerCorrect(expected, actual) {
  return normalizeAnswer(expected) === normalizeAnswer(actual);
}

// New quizzes carry stable IDs. Old quizzes can only be linked when the
// snapshot has exactly one matching entry in the fully loaded dictionary.
export function quizWord(question, words, loaded) {
  if (question.id) return words.find(w => w.id === question.id && w.word === question.word);
  if (!loaded) return;
  const matches = words.filter(w => w.word === question.word && w.meaning === question.meaning);
  return matches.length === 1 ? matches[0] : undefined;
}

export function scheduleMiss(previous, now = new Date()) {
  const next = calculateNextReview(previous, "again", now);
  return { ...previous, ...next, progressAt: next.updatedAt };
}
