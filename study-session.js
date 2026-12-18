export const minimumMs = 600000;

export function createClock(now = () => performance.now()) {
  let elapsed = 0;
  let start = null;
  return {
    active(on) {
      if (on && start === null) start = now();
      if (!on && start !== null) {
        elapsed += now() - start;
        start = null;
      }
    },
    read() { return elapsed + (start === null ? 0 : now() - start); }
  };
}

function shuffle(items) {
  const copy = [...new Set(items)];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function quizPool(today, yesterday) {
  const previous = new Set(yesterday);
  const current = new Set(today);
  // Reserve yesterday-only items first so overlapping study days still yield 15 distinct words.
  const review = [...shuffle(yesterday.filter(id => !current.has(id))), ...shuffle(yesterday.filter(id => current.has(id)))].slice(0, 5);
  const used = new Set(review);
  const fresh = [...shuffle(today.filter(id => !previous.has(id))), ...shuffle(today.filter(id => previous.has(id) && !used.has(id)))];
  return shuffle([...review, ...fresh.slice(0, 15 - review.length)]);
}

export const idleMs = 90000;

// Clamp elapsed time even if the browser throttles timers in the background.
export function createStudyClock(initial = 0, now = () => performance.now()) {
  let deadline = now() + idleMs;
  const clock = createClock(() => Math.min(now(), deadline));
  return {
    active: clock.active,
    read: () => initial + clock.read(),
    idle: () => now() >= deadline,
    interact() {
      clock.active(false);
      deadline = now() + idleMs;
    }
  };
}

export function validDraft(draft, day) {
  return draft?.day === day && Array.isArray(draft.ids) && draft.ids.length > 0 &&
    draft.ids.every(id => typeof id === "string" && id.length > 0) &&
    Number.isInteger(draft.index) && draft.index >= 0 && draft.index < draft.ids.length &&
    [0,1,2].includes(draft.mode) && Number.isSafeInteger(draft.ms) &&
    draft.ms >= 0 && draft.ms <= 86400000;
}
