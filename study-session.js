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
