// CET-6 词汇学习、复习与计划联动
import { loadCet6Library, updateCet6HomeMeta } from './cet6-lib.js';
import { isAnswerCorrect } from './learning-engine.js';
import { dailyWordsForPlan, daysUntil, modeOrderForPlan } from './study-plan.js';

const MODES = ['recognition', 'listening', 'typing'];
const MODE_NAMES = { recognition: '看词记忆', listening: '听发音拼词', typing: '看意思拼单词' };
let deps = {};
let session = null;
let bound = false;

const $ = id => document.getElementById(String(id).replace(/^#/, ''));
function node(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined) el.textContent = text;
  return el;
}
function state() { return deps.getState?.() || {}; }
function save() { return deps.save?.(); }
function plan() { return deps.getPlan?.() || null; }
function goal() { return dailyWordsForPlan(plan(), 20); }
function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function todayLearned() { return (state().daily || {})[todayKey()]?.length || 0; }
function dueCount() {
  const now = Date.now();
  return Object.values(state().words || {}).filter(w => w && w.nextAt && w.nextAt <= now).length;
}
function updateStreak() {
  const s = state(), today = todayKey();
  if (s.lastStudy === today) return;
  const yesterday = new Date(Date.now() - 86400000);
  const y = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;
  s.streak = s.lastStudy === y ? (Number(s.streak) || 0) + 1 : 1;
  s.lastStudy = today;
}
function statMini(label, value, note) {
  const card = node('div', 'cet4-mini-stat');
  card.append(node('strong', undefined, String(value)), node('span', undefined, label), node('small', undefined, note));
  return card;
}
function planText(p) {
  if (!p) return '先完成能力测试或直接定计划，今天的六级词会按默认目标安排。';
  const days = daysUntil(p.date);
  const parts = [`目标 ${p.goal || 500} 分`, `每日 ${p.minutes || 30} 分钟（约 ${goal()} 词）`];
  if (p.weak) parts.push(`先练${p.weak}`);
  if (days !== null) parts.push(days >= 0 ? `距考试 ${days} 天` : '考试日已过');
  return parts.join(' · ');
}

export function setupCet6(options) {
  deps = options || {};
  if (!bound) {
    bound = true;
    for (const id of ['cet6-start', 'cet6-start-study']) $(id)?.addEventListener('click', startStudy);
    $('#cet6-study-close')?.addEventListener('click', closeStudy);
    $('#cet6-study-modal')?.addEventListener('click', event => { if (event.target.id === 'cet6-study-modal') closeStudy(); });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && $('#cet6-study-modal')?.classList.contains('open')) closeStudy();
    });
  }
  updateCet6Home();
  void updateCet6HomeMeta().catch(() => {});
}

async function startStudy() {
  const s = state();
  let lib;
  try { lib = await loadCet6Library(); }
  catch (error) { deps.toast?.('六级词库加载失败：' + (error.message || '请稍后重试')); return; }
  const now = Date.now(), words = s.words || {}, g = goal();
  const due = lib.words.filter(w => words[w.word] && words[w.word].nextAt && words[w.word].nextAt <= now);
  const fresh = lib.words.filter(w => !words[w.word] && w.word.length > 2 && (!w.frq || w.frq > 100))
    .sort((a, b) => a.word.localeCompare(b.word, 'en'));
  const items = [...due.slice(0, 12), ...fresh.slice(0, Math.max(0, g - Math.min(due.length, 12)))];
  if (!items.length) { deps.toast?.('今天的六级词已经学完了'); return; }
  session = { items, index: 0, mode: 0, order: modeOrderForPlan(plan()), revealed: false, attempts: 0, known: 0, wrong: 0, spoken: '' };
  $('#cet6-study-modal')?.classList.add('open');
  $('#cet6-study-modal')?.setAttribute('aria-hidden', 'false');
  renderStudyCard();
}

function closeStudy() {
  $('#cet6-study-modal')?.classList.remove('open');
  $('#cet6-study-modal')?.setAttribute('aria-hidden', 'true');
  session = null;
  updateCet6Home();
}

function renderStudyCard() {
  const body = $('#cet6-study-body');
  if (!body || !session) return;
  body.replaceChildren();
  if (session.index >= session.items.length) return renderStudyDone(body);
  const item = session.items[session.index];
  const mode = session.order[session.mode] || 'recognition';
  const top = node('div', 'cet4-study-top');
  top.append(node('span', 'eyebrow', `CET-6 词汇 · ${session.index + 1}/${session.items.length} · 模式 ${session.mode + 1}/3`));
  top.append(node('span', 'cet4-study-count', `通过 ${session.known} · 待加强 ${session.wrong}`));
  body.append(top);
  const card = node('div', 'flashcard cet4-flashcard');
  const sound = () => {
    const button = node('button', 'sound-button', '🔊');
    button.type = 'button';
    button.setAttribute('aria-label', '播放发音');
    button.addEventListener('click', () => window.__vocabSpeak?.(item.word));
    return button;
  };
  if (mode === 'recognition') {
    const line = node('div', 'cet4-word-line');
    line.append(node('div', 'card-prompt', item.word), sound());
    card.append(line, node('div', 'card-phonetic', item.phonetic ? `/${item.phonetic}/` : ''));
    if (session.revealed) {
      const answer = node('div', 'card-answer');
      answer.append(node('strong', undefined, item.translation));
      if (item.pos) answer.append(node('span', undefined, item.pos));
      if (item.stars) answer.append(node('span', 'cet4-study-stars', '★'.repeat(item.stars)));
      card.append(answer);
    } else {
      const reveal = node('button', 'reveal-button', '显示释义 ↓');
      reveal.type = 'button';
      reveal.addEventListener('click', () => { session.revealed = true; renderStudyCard(); });
      card.append(reveal);
    }
  } else if (mode === 'listening') {
    card.append(node('div', 'card-prompt', '听发音，写出英文单词'));
    card.append(node('div', 'card-phonetic', '点击喇叭可重播，拼写正确后进入下一模式'));
    card.append(sound());
  } else {
    card.append(node('div', 'card-prompt', item.translation));
    card.append(node('div', 'card-phonetic', '看意思，拼出对应的英文单词'));
  }
  body.append(card);
  if (mode === 'recognition') {
    const actions = node('div', 'study-actions');
    if (!session.revealed) {
      const show = node('button', 'primary-button', '显示释义');
      show.type = 'button';
      show.addEventListener('click', () => { session.revealed = true; renderStudyCard(); });
      actions.append(show);
    } else {
      const no = node('button', 'secondary-button', '还不熟');
      no.type = 'button';
      no.addEventListener('click', () => { session.revealed = true; session.wrong += 1; updateCet6Home(); renderStudyCard(); });
      const yes = node('button', 'primary-button', '认识这个词');
      yes.type = 'button';
      yes.addEventListener('click', () => advanceCet6(item, 'recognition'));
      actions.append(no, yes);
    }
    body.append(actions);
  } else {
    const form = node('form', 'cet4-study-form');
    const input = document.createElement('input');
    input.type = 'text'; input.placeholder = '输入英文单词…'; input.autocapitalize = 'off'; input.autocomplete = 'off'; input.spellcheck = false;
    const submit = node('button', 'primary-button', '检查答案');
    submit.type = 'submit';
    const feedback = node('p', 'cet4-study-feedback');
    form.append(input, submit);
    form.addEventListener('submit', event => {
      event.preventDefault();
      if (!session) return;
      if (isAnswerCorrect(item.word, input.value)) {
        feedback.textContent = '正确！进入下一步…'; feedback.className = 'cet4-study-feedback good';
        input.disabled = true; submit.disabled = true;
        setTimeout(() => { if ($('#cet6-study-modal')?.classList.contains('open')) advanceCet6(item, mode); }, 450);
      } else {
        session.attempts += 1; session.wrong += 1; updateCet6Home();
        if (session.attempts >= 3) {
          session.attempts = 0;
          feedback.textContent = `正确答案：${item.word}。请照着输入一次，通过这一关。`;
        } else {
          feedback.textContent = `还差一点，再试一次（剩余 ${3 - session.attempts} 次机会）`;
        }
        feedback.className = 'cet4-study-feedback bad';
        input.value = ''; input.focus();
      }
    });
    body.append(form, feedback);
  }
  const hint = node('p', 'cet4-study-hint');
  hint.textContent = mode === 'recognition' ? '先回想意思，再显示释义；认识后进入听音拼词。'
    : mode === 'listening' ? '根据发音拼写单词；三次错误会显示答案，照写一次即可通过。'
    : '根据中文意思拼写单词；通过后这个单词才算背过。';
  body.append(hint);
  if ((mode === 'recognition' || mode === 'listening') && session.spoken !== `${session.index}:${session.mode}`) {
    session.spoken = `${session.index}:${session.mode}`;
    const index = session.index, currentMode = session.mode;
    setTimeout(() => {
      if ($('#cet6-study-modal')?.classList.contains('open') && session?.index === index && session?.mode === currentMode) {
        window.__vocabAutoSpeak?.(item.word);
      }
    }, 280);
  }
}

function advanceCet6(item, mode) {
  const s = state(), prev = s.words[item.word] || { seen: 0, known: 0, wrong: 0 };
  const modes = { ...(prev.modes || {}), [mode]: true };
  const complete = MODES.every(key => modes[key]);
  const now = Date.now();
  const next = {
    ...prev, modes, seen: (prev.seen || 0) + 1, lastAt: new Date(now).toISOString(),
    nextAt: complete ? now + (((prev.known || 0) >= 1 ? 3 : 1) * 86400000) : now + 10 * 60000,
    status: complete ? 'mastered' : 'learning'
  };
  if (complete) next.known = (prev.known || 0) + 1;
  s.words[item.word] = next;
  s.daily ??= {};
  const today = todayKey();
  s.daily[today] = [...new Set([...(s.daily[today] || []), item.word])];
  updateStreak();
  save();
  updateCet6Home();
  if (complete) {
    session.known += 1; session.index += 1; session.mode = 0; session.revealed = false; session.attempts = 0;
  } else {
    session.mode += 1; session.revealed = false; session.attempts = 0;
  }
  renderStudyCard();
}

function goView(id) {
  document.querySelector(`[data-view="${id}"]`)?.click();
}

function renderStudyDone(body) {
  body.append(node('div', 'eyebrow', 'SESSION COMPLETE'));
  body.append(node('h2', undefined, '今天的一组六级词完成了'));
  body.append(node('p', 'cet4-study-summary', `三模式通过 ${session.known} 个 · 今日已学 ${todayLearned()} / ${goal()} 词`));
  body.append(node('p', 'cet4-study-hint', '明天会自动安排复习；计划中的目标日期、重点和每日次数会继续生效。'));
  const actions = node('div', 'cet4-study-done-actions');
  const again = node('button', 'secondary-button', '再来一组'); again.type = 'button'; again.addEventListener('click', () => { closeStudy(); setTimeout(startStudy, 150); });
  const library = node('button', 'primary-button', '查看六级词库'); library.type = 'button'; library.addEventListener('click', () => { closeStudy(); setTimeout(() => goView('cet6-vocab'), 120); });
  const home = node('button', 'text-button', '返回六级首页'); home.type = 'button'; home.addEventListener('click', () => { closeStudy(); setTimeout(() => goView('cet6'), 120); });
  actions.append(again, library, home);
  body.append(actions);
}

export function updateCet6Home() {
  if (!deps.getState) return;
  const s = state(), p = plan(), g = goal();
  const words = Object.values(s.words || {});
  const learned = words.filter(w => w && w.seen > 0).length;
  const mastered = words.filter(w => w.status === 'mastered').length;
  const due = dueCount(), today = todayLearned();
  const set = (id, value) => { const el = $(id); if (el) el.textContent = String(value); };
  set('cet6-plan-summary', planText(p));
  set('cet6-target-score', p?.goal ? p.goal : '—');
  const days = p?.date ? daysUntil(p.date) : null;
  set('cet6-countdown', days === null ? '先定考试日' : days >= 0 ? `距考试 ${days} 天` : '考试日已过');
  set('cet6-daily-goal', `每日 ${g} 词`);
  set('cet6-today-learned', today); set('cet6-goal', g); set('cet6-due', due);
  const title = $('#cet6-daily-title'), hint = $('#cet6-daily-hint'), progress = $('#cet6-progress');
  if (title) title.textContent = today >= g ? '今日六级目标已达成' : today > 0 ? '继续完成今天的六级词' : '今天还没有学习六级词汇';
  if (hint) hint.textContent = p?.weak ? `计划重点：${p.weak} · 每天 ${p.minutes} 分钟` : '先了解能力，再制定你的六级词计划。';
  if (progress) progress.style.width = `${Math.min(100, g ? today / g * 100 : 0)}%`;
  const stats = $('#cet6-home-stats');
  if (stats) stats.replaceChildren(
    statMini('已学六级词', learned, '开始学习后累计'),
    statMini('已掌握', mastered, '三模式通过'),
    statMini('待复习', due, '到期的词'),
    statMini('今日已学', today, `目标 ${g} 词`)
  );
}
