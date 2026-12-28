// CET-4 功能：词汇学习/复习、原创听力/阅读/写作/翻译练习、统计
import { loadCet4Library } from './cet4-lib.js';
import { analyzeWriting } from './grading.js';
import { isAnswerCorrect } from './learning-engine.js';
import { createListenAudio, listenRate, listenRateSelect } from './listening-audio.js';
import { openCet4WrongPractice } from './cet4-wrong-practice.js';
import { buildStudyQueue, dailyWordsForPlan, isAutoSchedulable, modeOrderForPlan } from './study-plan.js';
import { advanceWordRound, canAdvancePending, recordWordError } from './vocab-round.js';

const DEFAULT_GOAL = 20;
function goal() { return dailyWordsForPlan(deps.getPlan?.(), DEFAULT_GOAL); }
let deps = {};
let practicePack = null;
let practicePackData = null;
let practiceTab = 'listening';
let activePractice = null;
let reviewFilter = 'all';
let session = null;
let advanceTimer = null;
let sessionSeq = 0;
const CET4_MODES = ['recognition', 'listening', 'typing'];
const CET4_MODE_LABELS = { recognition: '看词记忆', listening: '听发音拼词', typing: '看意思拼单词' };
let bound = false;

const $ = id => document.getElementById(String(id).replace(/^#/, ''));
function node(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined) el.textContent = text;
  return el;
}
function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function state() { return deps.getState(); }
function save() { return deps.save(); }
function startOfToday() { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); }
function dueCount() {
  const now = Date.now();
  return Object.values(state().words || {}).filter(w => w && w.nextAt && w.nextAt <= now).length;
}
function todayLearned() {
  return (state().daily || {})[todayKey()]?.length || 0;
}
function updateStreak() {
  const s = state();
  const today = todayKey();
  if (s.lastStudy === today) return;
  const yesterday = new Date(Date.now() - 86400000);
  const yKey = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;
  s.streak = s.lastStudy === yKey ? (Number(s.streak) || 0) + 1 : 1;
  s.lastStudy = today;
}

export function setCet4ReviewFilter(filter='all'){ if(['all','listening','reading','mock','practice'].includes(filter))reviewFilter=filter; }

export function setupCet4(options) {
  deps = options || {};
  if (!bound) {
    bound = true;
    for (const id of ['cet4-start', 'cet4-start-study']) $(id)?.addEventListener('click', () => startStudy(false));
    $('#cet4-extra-review')?.addEventListener('click', () => startStudy(true));
    $('#cet4-start-practice')?.addEventListener('click', () => { setPracticeTab('listening'); openPracticeView(); });
    document.querySelectorAll('[data-cet4-practice]').forEach(btn => btn.addEventListener('click', () => {
      setPracticeTab(btn.dataset.cet4Practice);
      openPracticeView();
    }));
    document.querySelectorAll('[data-cet4-tab]').forEach(btn => btn.addEventListener('click', () => {
      setPracticeTab(btn.dataset.cet4Tab);
      activePractice = null;
      renderCet4Practice();
    }));
    $('#cet4-study-close')?.addEventListener('click', closeStudy);
    $('#cet4-study-modal')?.addEventListener('click', e => { if (e.target.id === 'cet4-study-modal') closeStudy(); });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && $('#cet4-study-modal')?.classList.contains('open')) closeStudy();
    });
  }
  updateCet4Home();
}

function setPracticeTab(tab) {
  if (!['listening', 'reading', 'writing'].includes(tab)) return;
  practiceTab = tab;
  activePractice = null;
  document.querySelectorAll('[data-cet4-tab]').forEach(b => b.classList.toggle('active', b.dataset.cet4Tab === tab));
}
function openPracticeView() {
  document.querySelector('[data-view=cet4-practice]')?.click();
}

export async function loadCet4PracticePacks() {
  if (!practicePack) {
    practicePack = fetch(new URL('./cet4/practice.json', document.baseURI).href, { cache: 'no-cache' }).then(res => {
      if (!res.ok) throw new Error('找不到四级练习内容（HTTP ' + res.status + '）');
      return res.json();
    }).catch(error => { practicePack = null; throw error; });
  }
  practicePackData = await practicePack;
  return practicePackData;
}

/* ---------------- 词汇学习 / 复习 ---------------- */
async function startStudy(extra = false) {
  const s = state();
  let lib;
  try { lib = await loadCet4Library(); } catch (err) { deps.toast?.('四级词库加载失败：' + (err.message || '请稍后重试')); return; }
  const now = Date.now();
  const words = s.words || {};
  const due = lib.words.filter(w => words[w.word] && words[w.word].nextAt && words[w.word].nextAt <= now);
  const fresh = lib.words.filter(w => !words[w.word] && isAutoSchedulable(w)).sort((a, b) => a.word.localeCompare(b.word, 'en'));
  const queue = buildStudyQueue({goal: goal(), done: todayLearned(), due, fresh, allowExtra: extra});
  const items = queue.items;
  if (!items.length) {
    const schedulable = lib.words.filter(isAutoSchedulable);
    const allDone = schedulable.every(w => words[w.word]);
    deps.toast?.(extra ? '目前没有到期词' : allDone
      ? `可自动排程的 ${schedulable.length} 个四级词已全部完成；其余基础词可在词库中手动加入`
      : (due.length ? '今日目标已完成，可选择额外复习到期词' : '今天的四级词都学完了，去练一组听力或阅读吧'));
    return;
  }
  if (advanceTimer) { clearTimeout(advanceTimer); advanceTimer = null; }
  session = { items, extra, index: 0, mode: 0, order: modeOrderForPlan(deps.getPlan?.()), revealed: false, attempts: 0, known: 0, wrong: 0, spoken: '', roundModes: {}, roundWrong: 0, token: ++sessionSeq, account: deps.getAccountKey?.(), dayKey: todayKey() };
  $('#cet4-study-modal').classList.add('open');
  $('#cet4-study-modal').setAttribute('aria-hidden', 'false');
  renderStudyCard();
}

function closeStudy() {
  if (advanceTimer) { clearTimeout(advanceTimer); advanceTimer = null; }
  $('#cet4-study-modal')?.classList.remove('open');
  $('#cet4-study-modal')?.setAttribute('aria-hidden', 'true');
  session = null;
  updateCet4Home();
}

function renderStudyCard() {
  const body = $('#cet4-study-body');
  if (!body || !session) return;
  body.replaceChildren();
  if (session.index >= session.items.length) return renderStudyDone(body);
  const item = session.items[session.index];
  const captured = session, cardIndex = captured.index, cardMode = captured.mode;
  function activeCard() {
    if (captured !== session || cardIndex !== captured.index || cardMode !== captured.mode) return false;
    if (canAdvancePending(captured, session, { dayKey: todayKey(), account: deps.getAccountKey?.() })) return true;
    closeStudy();
    deps.toast?.('日期或账号已变更，请重新开始本轮学习');
    return false;
  }
  const mode = session.order?.[session.mode] || CET4_MODES[session.mode] || 'recognition';
  const top = node('div', 'cet4-study-top');
  top.append(node('span', 'eyebrow', `CET-4 词汇 · ${session.index + 1}/${session.items.length} · 模式 ${session.mode + 1}/3`));
  top.append(node('span', 'cet4-study-count', `通过 ${session.known} · 待加强 ${session.wrong}`));
  body.append(top);
  const card = node('div', 'flashcard cet4-flashcard');
  const sound = () => {
    const b = node('button', 'sound-button', '🔊');
    b.type = 'button'; b.setAttribute('aria-label', '播放发音');
    b.addEventListener('click', () => window.__vocabSpeak?.(item.word));
    return b;
  };
  if (mode === 'recognition') {
    const wordLine = node('div', 'cet4-word-line');
    wordLine.append(node('div', 'card-prompt', item.word), sound());
    card.append(wordLine, node('div', 'card-phonetic', item.phonetic ? `/${item.phonetic}/` : ''));
    if (session.revealed) {
      const answer = node('div', 'card-answer');
      answer.append(node('strong', undefined, item.translation));
      if (item.pos) answer.append(node('span', undefined, item.pos));
      if (item.stars) answer.append(node('span', 'cet4-study-stars', '★'.repeat(item.stars)));
      card.append(answer);
    } else {
      const reveal = node('button', 'reveal-button', '显示释义 ↓');
      reveal.type = 'button'; reveal.addEventListener('click', () => { if (!activeCard()) return; session.revealed = true; renderStudyCard(); });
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
      show.type = 'button'; show.addEventListener('click', () => { if (!activeCard()) return; session.revealed = true; renderStudyCard(); });
      actions.append(show);
    } else {
      const no = node('button', 'secondary-button', '还不熟');
      no.type = 'button'; no.addEventListener('click', () => { if (!activeCard()) return; window.leaveWord?.(false); session.revealed = true; session.wrong += 1; session.roundWrong += 1; recordWordError(state(), item.word); save(); updateCet4Home(); renderStudyCard(); });
      const yes = node('button', 'primary-button', '认识这个词');
      yes.type = 'button'; yes.addEventListener('click', () => activeCard() && advanceCet4(item, 'recognition'));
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
      if (input.disabled || !activeCard()) return;
      if (isAnswerCorrect(item.word, input.value)) {
        feedback.textContent = '正确！进入下一步…'; feedback.className = 'cet4-study-feedback good';
        input.disabled = true; submit.disabled = true;
        advanceTimer = setTimeout(() => {
          advanceTimer = null;
          if (!activeCard()) return;
          advanceCet4(item, mode);
        }, 450);
      } else {
        session.attempts += 1; session.wrong += 1; session.roundWrong += 1; recordWordError(state(), item.word); save(); updateCet4Home();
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
  const nextMode = session.order[session.mode + 1];
  const nextLabel = nextMode ? (CET4_MODE_LABELS[nextMode] || nextMode) : '';
  const hint = node('p', 'cet4-study-hint');
  hint.textContent = mode === 'recognition'
    ? (nextLabel ? `先回想意思，再显示释义；认识后进入「${nextLabel}」。` : '先回想意思，再显示释义；本轮完成。')
    : mode === 'listening'
      ? `根据发音拼写单词；三次错误会显示答案，照写一次即可通过。${nextLabel ? `通过后进入「${nextLabel}」。` : '通过后本轮完成。'}`
      : (nextLabel ? `根据中文意思拼写单词；通过后进入「${nextLabel}」。` : '根据中文意思拼写单词；通过后本轮完成。');
  body.append(hint);
  if ((mode === 'recognition' || mode === 'listening') && session.spoken !== `${session.index}:${session.mode}`) {
    session.spoken = `${session.index}:${session.mode}`;
    const index = session.index, currentMode = session.mode;
    setTimeout(() => {
      if ($('#cet4-study-modal')?.classList.contains('open') && session?.index === index && session?.mode === currentMode) {
        window.__vocabAutoSpeak?.(item.word);
      }
    }, 280);
  }
}

function advanceCet4(item, mode) {
  const s = state();
  if(mode==='recognition')window.leaveWord?.(true);
  const result = advanceWordRound(s, {
    word: item.word, mode, now: Date.now(), dayKey: todayKey(),
    round: { modes: session.roundModes || {}, wrong: session.roundWrong || 0 }
  });
  session.roundModes = result.roundModes;
  updateStreak();
  save();
  updateCet4Home();
  if (result.complete) {
    window.studyHit?.(item.word);
    if (result.clean) session.known += 1;
    session.index += 1; session.mode = 0; session.revealed = false; session.attempts = 0;
    session.roundModes = {}; session.roundWrong = 0;
  } else {
    session.mode += 1; session.revealed = false; session.attempts = 0;
  }
  renderStudyCard();
}

function speakText(text, onDone, rate = 0.92) {
  const onError = error => {
    onDone?.();
    window.__vocabSpeechError(error);
  };
  if (!window.__vocabSpeakLong(text, rate, null, onDone, onError)) {
    onError({ error: 'synthesis-unavailable' });
  }
}

function renderStudyDone(body) {
  body.append(node('div', 'eyebrow', 'SESSION COMPLETE'));
  body.append(node('h2', undefined, '今天的一组四级词完成了'));
  const summary = node('p', 'cet4-study-summary', `三模式通过 ${session.known} 个 · 今日已学 ${todayLearned()} / ${goal()} 词`);
  body.append(summary);
  const hint = node('p', 'cet4-study-hint', '明天会自动安排复习；也可以现在去练一组听力或阅读。');
  body.append(hint);
  const actions = node('div', 'cet4-study-done-actions');
  const again = node('button', 'secondary-button', '再来一组');
  again.type = 'button';
  again.addEventListener('click', () => { closeStudy(); setTimeout(() => startStudy(false), 150); });
  const practice = node('button', 'primary-button', '去四级练习');
  practice.type = 'button';
  practice.addEventListener('click', () => { closeStudy(); openPracticeView(); });
  const done = node('button', 'text-button', '返回四级首页');
  done.type = 'button';
  done.addEventListener('click', closeStudy);
  actions.append(again, practice, done);
  body.append(actions);
}

export function updateCet4Home() {
  if (!deps.getState) return;
  const s = state();
  const totalToday = todayLearned();
  const setText = (id, value) => { const el = $(id); if (el) el.textContent = value; };
  setText('cet4-today-learned', totalToday);
  setText('cet4-goal', goal());
  setText('cet4-due', dueCount());
  const progress = $('cet4-progress');
  if (progress) progress.style.width = `${Math.min(100, totalToday / goal() * 100)}%`;
  const title = $('cet4-daily-title');
  const target = goal(), remaining = Math.max(0, target - totalToday), due = dueCount();
  if (title) title.textContent = totalToday >= target ? '今日四级目标已达成' : totalToday > 0 ? '继续完成今天的四级词' : '今天还没有学习四级词汇';
  const hint = $('cet4-daily-hint');
  const extraBtn = $('cet4-extra-review');
  if (extraBtn) {
    extraBtn.classList.toggle('hidden', due <= remaining);
    extraBtn.textContent = `复习到期词（${due}）`;
  }
  if (hint) hint.textContent = totalToday >= target
    ? (due > 0 ? `今日目标已达成 · 到期复习 ${due} 词，可额外复习` : '可以去四级练习保持手感。')
    : `今日目标 ${target} 词，还剩 ${remaining} 词${due > 0 ? ` · 到期复习 ${due} 词` : ''}`;
  const stats = $('cet4-home-stats');
  if (stats) {
    const words = Object.values(s.words || {});
    const learned = words.filter(w => w && w.seen > 0).length;
    const mastered = words.filter(w => w.status === 'mastered').length;
    const practiceCount = Object.keys(s.practice || {}).length;
    const exams = Array.isArray(s.exams) ? s.exams : [];
    const bestExam = exams.reduce((max, item) => Math.max(max, Number(item.totalScore) || 0), 0);
    stats.replaceChildren(
      statMini('已学四级词', learned, '开始学习后累计'),
      statMini('已掌握', mastered, '三模式通过'),
      statMini('待复习', dueCount(), '到期的词'),
      statMini('练习记录', practiceCount, '听力/阅读完成数'),
      statMini('模考记录', exams.length, exams.length ? `最高 ${bestExam} 分` : '尚无全真模考')
    );
    setText('cet4-mock-count', exams.length ? String(exams.length) : '新');
  }
}

function statMini(label, value, note) {
  const card = node('div', 'cet4-mini-stat');
  card.append(node('strong', undefined, String(value)), node('span', undefined, label), node('small', undefined, note));
  return card;
}

/* ---------------- 四级练习 ---------------- */
export function leaveCet4Practice() {
  const body = $('#cet4-practice-body');
  body?.querySelector('audio')?.pause();
  body?.querySelector('.cet4-listen-stop:not([hidden])')?.click();
}

export async function renderCet4Practice() {
  const body = $('#cet4-practice-body');
  if (!body) return;
  document.querySelectorAll('[data-cet4-tab]').forEach(b => b.classList.toggle('active', b.dataset.cet4Tab === practiceTab));
  leaveCet4Practice();
  body.replaceChildren(node('p', 'partner-loading', '正在加载四级练习…'));
  let pack;
  try { pack = await loadCet4PracticePacks(); } catch (err) {
    body.replaceChildren(node('p', 'empty-state', '练习内容加载失败：' + (err.message || '请稍后重试')));
    const retry = node('button', 'secondary-button', '重新加载');
    retry.type = 'button'; retry.addEventListener('click', renderCet4Practice);
    body.append(retry);
    return;
  }
  if (practiceTab === 'writing') return renderWritingTranslation(body, pack);
  const list = practiceTab === 'listening' ? pack.listening : pack.reading;
  if (activePractice) {
    const item = list.find(x => x.id === activePractice);
    if (item) return renderMcqPractice(body, item, practiceTab);
  }
  body.replaceChildren();
  const totalWriting = (pack.writing || []).length + (pack.translation || []).length;
  const intro = node('p', 'cet4-practice-note', `以下为原创 CET-4 风格练习，不是历年真题；听力 ${(pack.listening || []).length} 组完整录音 · 阅读 ${(pack.reading || []).length} 篇 · 写作/翻译 ${totalWriting} 题。`);
  body.append(intro);
  const tabCounts = { listening: (pack.listening || []).length, reading: (pack.reading || []).length, writing: totalWriting };
  document.querySelectorAll('[data-cet4-tab]').forEach(btn => {
    const base = btn.dataset.cet4Tab === 'writing' ? '写作与翻译' : btn.dataset.cet4Tab === 'listening' ? '听力' : '阅读';
    const count = tabCounts[btn.dataset.cet4Tab];
    btn.textContent = count ? `${base} ${count}` : base;
  });
  const grid = node('div', 'cet4-pack-grid');
  const done = state().practice || {};
  list.forEach(item => {
    const card = node('article', 'cet4-pack-card');
    const head = node('div', 'cet4-pack-head');
    head.append(node('span', 'cet4-chip', practiceTab === 'listening' ? '听力' : '阅读'));
    head.append(node('small', undefined, `${item.questions.length} 题 · 约 ${item.minutes} 分钟`));
    card.append(head, node('h3', undefined, item.title));
    card.append(node('p', undefined, practiceTab === 'listening' ? (item.audio ? '含完整录音 · 播放后作答，交卷自动评分。' : '播放后作答，交卷自动评分。') : '阅读短文后完成选择题，交卷查看解析。'));
    const record = done[item.id];
    if (record) card.append(node('em', 'cet4-pack-done', `已完成 · ${record.score}/${record.total} 题`));
    const start = node('button', 'primary-button', record ? '再练一次' : '开始练习');
    start.type = 'button';
    start.addEventListener('click', () => { activePractice = item.id; renderCet4Practice(); });
    card.append(start);
    grid.append(card);
  });
  body.append(grid);
}

function renderMcqPractice(body, item, kind) {
  body.replaceChildren();
  const back = node('button', 'text-button', '← 返回练习列表');
  back.type = 'button';
  back.addEventListener('click', () => { activePractice = null; renderCet4Practice(); });
  body.append(back);
  body.append(node('h2', 'cet4-pack-title', item.title));
  if (kind === 'listening') {
    const controls = node('div', 'cet4-listen-controls');
    const fallback = node('button', 'text-button', '朗读原文（备用）');
    const stop = node('button', 'secondary-button cet4-listen-stop', '停止朗读');
    const reset = () => { fallback.disabled = false; stop.hidden = true; };
    fallback.type = stop.type = 'button';
    stop.hidden = true;
    let audio;
    if (item.audio) {
      const player = createListenAudio(item.audio, { type: 'audio/mp4', title: '四级练习录音' });
      audio = player.audio;
      audio.addEventListener('play', () => { if (!stop.hidden) stop.click(); });
      body.append(player.wrap);
    }
    controls.append(listenRateSelect(rate => { if (audio) audio.playbackRate = rate; }));
    fallback.addEventListener('click', () => {
      audio?.pause();
      fallback.disabled = true;
      stop.hidden = false;
      speakText(item.script, reset, listenRate());
    });
    stop.addEventListener('click', () => { window.__vocabStopSpeech?.(); reset(); });
    controls.append(fallback, stop);
    body.append(controls);
  } else {
    const passage = node('article', 'cet4-passage');
    passage.textContent = item.text;
    body.append(passage);
  }
  const form = node('form', 'cet4-quiz-form');
  item.questions.forEach((q, qi) => {
    const field = node('div', 'cet4-question');
    const titleRow = node('div', 'cet4-question-head');
    const title = node('p', 'cet4-question-title', `${qi + 1}. ${q.q}`);
    const read = node('button', 'cet4-read-button', '🔊 朗读题目');
    read.type = 'button';
    read.setAttribute('aria-label', `朗读第 ${qi + 1} 题`);
    read.addEventListener('click', () => {
      const options = q.options.map((opt, oi) => `${String.fromCharCode(65 + oi)}. ${opt}`).join('. ');
      speakText(`Question ${qi + 1}. ${q.q}. ${options}`, null);
    });
    titleRow.append(title, read);
    field.append(titleRow);
    q.options.forEach((opt, oi) => {
      const label = node('label', 'cet4-option');
      const input = document.createElement('input');
      input.type = 'radio'; input.name = `cet4-${item.id}-${qi}`; input.value = String(oi);
      const text = node('span', undefined, `${String.fromCharCode(65 + oi)}. ${opt}`);
      label.append(input, text);
      field.append(label);
    });
    form.append(field);
  });
  const submit = node('button', 'primary-button', '交卷并查看分数');
  submit.type = 'submit';
  form.append(submit);
  body.append(form);
  const strip=node('div','question-strip');
  const summary=node('strong');
  const fields=[...form.querySelectorAll('.cet4-question')];
  const numbers=fields.map((field,i)=>{
    const jump=node('button','num',String(i+1));jump.type='button';
    jump.onclick=()=>field.scrollIntoView({block:'start'});
    return jump;
  });
  strip.append(summary,...numbers);form.prepend(strip);
  function countDone(){
    let total=0;
    fields.forEach((f,i)=>{const done=!!f.querySelector('input:checked');numbers[i].classList.toggle('answered',done);if(done)total++});
    summary.textContent='已答 '+total+' / '+fields.length;
    return total;
  }
  countDone();form.onchange=countDone;
  const resultBox = node('div', 'cet4-practice-result');
  body.append(resultBox);
  form.addEventListener('submit', e => {
    e.preventDefault();
    const left=fields.length-countDone();
    if(left&&!confirm('还有 '+left+' 题未答，仍要交卷吗？'))return;
    const answers = item.questions.map((q, qi) => {
      const picked = form.querySelector(`input[name="cet4-${item.id}-${qi}"]:checked`);
      return picked ? Number(picked.value) : null;
    });
    let score = 0;
    item.questions.forEach((q, qi) => { if (answers[qi] === q.answer) score += 1; });
    const s = state();
    s.practice ??= {};
    s.practice[item.id] = { score, total: item.questions.length, at: Date.now(), kind };
    s.mistakes = Array.isArray(s.mistakes) ? s.mistakes : [];
    item.questions.forEach((q, qi) => {
      const id = `${item.id}:${qi}`;
      if (answers[qi] === q.answer) {
        s.mistakes = s.mistakes.filter(m => m.id !== id);
        return;
      }
      const entry = { id, packId: item.id, packTitle: item.title, kind, q: q.q, options: q.options, answer: q.answer, picked: answers[qi], explain: q.explain || '', at: Date.now(), source: 'practice' };
      s.mistakes = [entry, ...s.mistakes.filter(m => m.id !== id)].slice(0, 200);
    });
    save(); updateCet4Home();
    resultBox.replaceChildren();
    resultBox.append(node('h3', undefined, `本次得分：${score} / ${item.questions.length}`));
    if (kind === 'listening') {
      const details = node('details', 'cet4-script');
      details.append(node('summary', undefined, '查看听力原文'));
      const p = node('p'); p.textContent = item.script; details.append(p); resultBox.append(details);
    }
    item.questions.forEach((q, qi) => {
      const row = node('div', 'cet4-explain' + (answers[qi] === q.answer ? ' correct' : ' wrong'));
      row.append(node('strong', undefined, `${qi + 1}. ${answers[qi] === q.answer ? '正确' : '错误'}（答案 ${String.fromCharCode(65 + q.answer)}）`));
      if (q.explain) row.append(node('small', undefined, q.explain));
      resultBox.append(row);
    });
    const retry = node('button', 'secondary-button', '再做一次');
    retry.type = 'button';
    retry.addEventListener('click', () => renderCet4Practice());
    resultBox.append(retry);
    const pack = practicePackData;
    const list = pack ? (kind === 'reading' ? pack.reading : pack.listening) : [];
    const at = list.findIndex(x => x.id === item.id);
    if (at >= 0 && at < list.length - 1) {
      const next = node('button', 'primary-button', '下一组练习');
      next.type = 'button';
      next.addEventListener('click', () => { activePractice = list[at + 1].id; renderCet4Practice(); });
      resultBox.append(next);
    }
  });
}

function renderWritingTranslation(body, pack) {
  body.replaceChildren();
  const writing = pack.writing || [];
  const translation = pack.translation || [];
  const s = state();
  body.append(node('p', 'cet4-practice-note', '写作可做本地智能分析或 AI 批改；翻译可先自己写，再对照参考译文。'));
  const wrap = node('div', 'cet4-writing-grid');
  writing.forEach(item => {
    const card = node('article', 'cet4-pack-card');
    card.append(node('h3', undefined, item.title));
    card.append(node('p', undefined, item.prompt));
    const record = (s.writing || {})[item.id];
    if (record) card.append(node('em', 'cet4-pack-done', `已练习${record.band ? ` · 约 Band ${Number(record.band).toFixed(1)}` : ''}`));
    const open = node('button', 'primary-button', record ? '再写一次' : '开始写作');
    open.type = 'button';
    open.addEventListener('click', () => openWriting(body, item));
    card.append(open);
    wrap.append(card);
  });
  translation.forEach(item => {
    const card = node('article', 'cet4-pack-card');
    card.append(node('h3', undefined, item.title));
    card.append(node('p', undefined, '汉译英：先翻译下面这段中文，再对照参考译文。'));
    const open = node('button', 'primary-button', '开始翻译');
    open.type = 'button';
    open.addEventListener('click', () => openTranslation(body, item));
    card.append(open);
    wrap.append(card);
  });
  body.append(wrap);
  const back = node('button', 'text-button', '← 返回四级首页');
  back.type = 'button';
  back.addEventListener('click', () => document.querySelector('[data-view=cet4]')?.click());
  body.append(back);
}

function renderBack(body, label) {
  const back = node('button', 'text-button', '← 返回' + (label || ''));
  back.type = 'button';
  back.addEventListener('click', () => renderCet4Practice());
  return back;
}

// Keep unfinished text out of submitted work, grades and synced statistics.
function bindDraft(textarea,kind,id){
  const key=deps.draftScope()+":cet4-draft:"+kind+":"+id;
  let warned=false;
  try{textarea.value=localStorage.getItem(key)??textarea.value;}catch{}
  const persist=()=>{
    try{localStorage.setItem(key,textarea.value);}
    catch{if(!warned)deps.toast?.("本机无法保存草稿，请先复制原文");warned=true;}
  };
  textarea.addEventListener("input",persist);
  return ()=>{
    try{if(localStorage.getItem(key)===textarea.value)localStorage.removeItem(key);}catch{}
  };
}
function openWriting(body, item) {
  body.replaceChildren(renderBack(body, '写作列表'));
  body.append(node('h2', 'cet4-pack-title', item.title));
  const prompt = node('article', 'cet4-passage');
  prompt.textContent = item.prompt;
  body.append(prompt);
  const textarea = document.createElement('textarea');
  textarea.className = 'cet4-writing-area';
  textarea.rows = 10;
  textarea.placeholder = `建议至少 ${item.words} 词`;
  const record = (state().writing || {})[item.id];
  if (record?.text) textarea.value = record.text;
  const clearDraft=bindDraft(textarea,"writing",item.id);
  const count = node('small', 'cet4-word-count', '0 词');
  const updateCount = () => { count.textContent = `${textarea.value.trim().split(/\s+/).filter(Boolean).length} 词`; };
  textarea.addEventListener('input', updateCount); updateCount();
  body.append(textarea, count);
  const actions = node('div', 'cet4-writing-actions');
  const analyze = node('button', 'secondary-button', '本地智能分析');
  analyze.type = 'button';
  const ai = node('button', 'primary-button', 'AI 批改（登录可用）');
  ai.type = 'button';
  const saveBtn = node('button', 'text-button', '保存练习记录');
  saveBtn.type = 'button';
  const output = node('div', 'cet4-writing-output');
  actions.append(analyze, ai, saveBtn);
  body.append(actions, output);
  analyze.addEventListener('click', () => {
    const text = textarea.value.trim();
    if (text.split(/\s+/).filter(Boolean).length < 30) { deps.toast?.('先写至少 30 个词再做分析'); return; }
    const result = analyzeWriting(text, 2, { minWords: Number(item.words) || 120 });
    output.replaceChildren();
    output.append(node('h3', undefined, `本地分析：估分约 Band ${result.band.toFixed(1)}`));
    output.append(node('p', undefined, `${result.words} 词 · ${result.sentences} 句 · 不同实词 ${result.uniqueWords} · 连接词 ${result.linkers}`));
    result.tips.forEach(tip => output.append(node('p', undefined, '• ' + tip)));
    if(recordWriting(item, textarea.value, result.band))clearDraft();
  });
  ai.addEventListener('click', async () => {
    const original=textarea.value;
    const text = original.trim();
    if (text.split(/\s+/).filter(Boolean).length < 40) { deps.toast?.('先写至少 40 个词再做 AI 批改'); return; }
    if (!window.__aiGrade) { deps.toast?.('AI 批改暂不可用'); return; }
    ai.disabled = true; ai.textContent = 'AI 批改中…';
    try {
      const data = await window.__aiGrade({ kind: 'writing', task: 2, prompt: item.prompt, text });
      if(!textarea.isConnected||textarea.value!==original){deps.toast?.("原文已变更，请重新批改");return;}
      output.replaceChildren();
      output.append(node('h3', undefined, `AI 批改：Band ${Number(data.band || 0).toFixed(1)}`));
      (data.improvements || []).forEach(x => output.append(node('p', undefined, '• ' + x)));
      if (data.summary) output.append(node('p', undefined, data.summary));
      if(recordWriting(item, original, data.band))clearDraft();
      window.__recordAiGrade?.({ at: Date.now(), kind: 'writing', band: Number(data.band || 0), source: '四级练习', summary: (data.summary || '').slice(0, 80) });
    } catch (err) { deps.toast?.('AI 批改失败：' + (err.message || '请稍后再试')); }
    finally { ai.disabled = false; ai.textContent = 'AI 批改（登录可用）'; }
  });
  saveBtn.addEventListener('click', () => { if(!recordWriting(item, textarea.value, null))return;clearDraft(); deps.toast?.('已保存写作练习记录'); });
}

function recordWriting(item, text, band) {
  const s = state();
  s.writing ??= {};
  s.writing[item.id] = { at: Date.now(), words: text.trim().split(/\s+/).filter(Boolean).length, band: band ?? (s.writing[item.id]?.text===text?s.writing[item.id].band:null), text };
  const ok=save(); updateCet4Home();return ok;
}

function openTranslation(body, item) {
  body.replaceChildren(renderBack(body, '翻译列表'));
  body.append(node('h2', 'cet4-pack-title', item.title));
  const source = node('article', 'cet4-passage');
  source.textContent = item.zh;
  body.append(source);
  const textarea = document.createElement('textarea');
  textarea.className = 'cet4-writing-area';
  textarea.rows = 8;
  textarea.placeholder = '在这里写下你的英文翻译…';
  const record = (state().translation || {})[item.id];
  if (record?.text) textarea.value = record.text;
  const clearDraft=bindDraft(textarea,"translation",item.id);
  body.append(textarea);
  const actions = node('div', 'cet4-writing-actions');
  const saveBtn = node('button', 'primary-button', '保存并查看参考译文');
  saveBtn.type = 'button';
  actions.append(saveBtn);
  const output = node('div', 'cet4-writing-output');
  if (record?.text) {
    output.append(node('h3', undefined, '参考译文'));
    output.append(node('p', undefined, item.reference));
  }
  body.append(actions, output);
  saveBtn.addEventListener('click', () => {
    const s = state();
    s.translation ??= {};
    s.translation[item.id] = { at: Date.now(), text: textarea.value };
    if(!save())return;
    clearDraft();updateCet4Home();
    output.replaceChildren();
    output.append(node('h3', undefined, '参考译文'));
    output.append(node('p', undefined, item.reference));
    deps.toast?.('翻译已保存');
  });
}

/* ---------------- 冲刺复盘 ---------------- */
const PLAN_TEMPLATE = [
  { id: 'day1', title: '词汇：完成 20 个四级词的三模式学习' },
  { id: 'day2', title: '听力：完成 1 组完整录音练习并核对原文' },
  { id: 'day3', title: '阅读：完成 1 篇仔细阅读，整理错题原因' },
  { id: 'day4', title: '写作：完成 1 篇写作并使用本地分析' },
  { id: 'day5', title: '翻译：完成 1 篇汉译英并对照参考译文' },
  { id: 'day6', title: '错题：复盘错题本，重做至少 1 组错题' },
  { id: 'day7', title: '综合：听力 + 阅读各 1 组，睡前过一遍高频词' }
];
function ensurePlan() {
  const s = state();
  if (!Array.isArray(s.plan) || !s.plan.length) {
    s.plan = PLAN_TEMPLATE.map(item => ({ ...item, done: false }));
    save();
  }
  return s.plan;
}
function reviewStats() {
  const s = state();
  const practice = Object.entries(s.practice || {});
  const listening = practice.filter(([, r]) => r?.kind === 'listening');
  const reading = practice.filter(([, r]) => r?.kind === 'reading');
  const rate = list => list.length ? Math.round(list.reduce((sum, [, r]) => sum + (Number(r.score) || 0) / Math.max(1, Number(r.total) || 1), 0) / list.length * 100) : null;
  return {
    listening: rate(listening), reading: rate(reading),
    listeningCount: listening.length, readingCount: reading.length,
    writing: Object.keys(s.writing || {}).length,
    translation: Object.keys(s.translation || {}).length,
    mistakes: Array.isArray(s.mistakes) ? s.mistakes : [],
    words: Object.values(s.words || {}).filter(w => w?.seen > 0).length,
    mastered: Object.values(s.words || {}).filter(w => w?.status === 'mastered').length
  };
}
function reviewAdvice(stats) {
  const tips = [];
  if (stats.mistakes.length) tips.push(`错题本还有 ${stats.mistakes.length} 道待复盘，优先看解析后重做。`);
  if (stats.listening !== null && stats.listening < 70) tips.push('听力正确率低于 70%，建议每天 1 组完整录音，先听再做。');
  else if (stats.listening === null) tips.push('还没有听力练习记录，先完成一组校园对话热身。');
  if (stats.reading !== null && stats.reading < 70) tips.push('阅读正确率低于 70%，放慢速度，先定位原文再选答案。');
  else if (stats.reading === null) tips.push('还没有阅读练习记录，先完成 1 篇仔细阅读。');
  if (stats.writing < 1) tips.push('至少完成 1 篇写作并做一次本地分析，熟悉字数与结构。');
  if (stats.translation < 1) tips.push('至少完成 1 篇翻译，对照参考译文积累表达。');
  if (stats.mastered < 20) tips.push('已掌握词汇还不多，优先完成每日 20 词的三模式。');
  if (!tips.length) tips.push('状态不错：保持每天 20 词 + 1 组听力/阅读，考前重点看错题本。');
  return tips.slice(0, 4);
}
function examDateText() {
  const value = state().examDate;
  if (!value) return '还没有设置考试日期';
  const days = Math.ceil((new Date(value + 'T00:00:00').getTime() - Date.now()) / 86400000);
  if (!Number.isFinite(days)) return '考试日期无效';
  if (days < 0) return `考试日期已过 ${Math.abs(days)} 天，可重新设置`;
  return `距离考试还有 ${days} 天`;
}
export function renderCet4Review() {
  const body = $('#cet4-review-body');
  if (!body) return;
  const s = state();
  const stats = reviewStats();
  const plan = ensurePlan();
  body.replaceChildren();

  const head = node('div', 'cet4-review-head');
  const countdown = node('div', 'cet4-review-countdown');
  countdown.append(node('div', 'eyebrow', 'EXAM COUNTDOWN'), node('h2', undefined, examDateText()));
  const date = document.createElement('input');
  date.type = 'date'; date.className = 'cet4-review-date'; date.value = s.examDate || '';
  date.addEventListener('change', () => {
    s.examDate = date.value; save(); renderCet4Review();
  });
  countdown.append(date);
  head.append(countdown);
  const planCard = node('div', 'cet4-review-progress');
  const done = plan.filter(x => x.done).length;
  planCard.append(node('div', 'eyebrow', '7-DAY PLAN'), node('strong', undefined, `${done} / ${plan.length} 天完成`));
  const bar = node('div', 'progress-track'); const fill = node('div', 'progress-fill'); fill.style.width = `${done / plan.length * 100}%`; bar.append(fill); planCard.append(bar);
  head.append(planCard);
  body.append(head);

  const grid = node('div', 'cet4-review-grid');
  // 错题本
  const mistakesCard = node('article', 'cet4-review-card');
  const mistakeHead = node('div', 'cet4-review-card-head');
  mistakeHead.append(node('h2', undefined, '错题本'), node('span', 'cet4-chip', String(stats.mistakes.length)));
  mistakesCard.append(mistakeHead);
  const filterOptions = [
    ['all', '全部', stats.mistakes.length],
    ['listening', '听力', stats.mistakes.filter(m => m.kind === 'listening').length],
    ['reading', '阅读', stats.mistakes.filter(m => m.kind === 'reading').length],
    ['mock', '模考同步', stats.mistakes.filter(m => m.source === 'mock').length],
    ['practice', '练习', stats.mistakes.filter(m => m.source !== 'mock').length]
  ];
  const filters = node('div', 'cet4-review-filters');
  filterOptions.forEach(([id, label, count]) => {
    const btn = node('button', 'cet4-filter' + (reviewFilter === id ? ' active' : ''), `${label}${count ? ` ${count}` : ''}`);
    btn.type = 'button';
    btn.addEventListener('click', () => { reviewFilter = id; renderCet4Review(); });
    filters.append(btn);
  });
  mistakesCard.append(filters);
  const visibleMistakes = stats.mistakes.filter(item => {
    if (reviewFilter === 'all') return true;
    if (reviewFilter === 'mock') return item.source === 'mock';
    if (reviewFilter === 'practice') return item.source !== 'mock';
    return item.kind === reviewFilter;
  });
  const practiceQueue = visibleMistakes.filter(item => item && Array.isArray(item.options) && Number.isInteger(item.answer) && ['listening', 'reading'].includes(item.kind));
  if (practiceQueue.length) {
    const practiceBar = node('div', 'cet4-review-practice-bar');
    const startPractice = node('button', 'primary-button', `错题速练（${practiceQueue.length}）`);
    startPractice.type = 'button'; startPractice.id = 'cet4-review-practice';
    startPractice.addEventListener('click', () => openCet4WrongPractice({
      mistakes: practiceQueue,
      onCorrect: item => { s.mistakes = (s.mistakes || []).filter(m => m.id !== item.id); save(); },
      onWrong: item => { item.tries = (Number(item.tries) || 0) + 1; item.lastTriedAt = Date.now(); save(); },
      onClose: () => { renderCet4Review(); updateCet4Home(); }
    }));
    practiceBar.append(startPractice, node('small', 'cet4-practice-note', '答对立即移出错题本，答错保留并记录复习次数'));
    mistakesCard.append(practiceBar);
  }
  if (!stats.mistakes.length) {
    mistakesCard.append(node('p', 'cet4-practice-note', '还没有错题。做完一组听力/阅读后，答错的题会自动收进这里。'));
  } else if (!visibleMistakes.length) {
    mistakesCard.append(node('p', 'cet4-practice-note', '当前筛选下没有错题。'));
  } else {
    visibleMistakes.slice(0, 8).forEach(item => {
      const details = node('details', 'cet4-mistake');
      const summary = node('summary');
      summary.append(node('strong', undefined, item.q), node('small', undefined, `${item.packTitle} · 第 ${Number(item.id.split(':')[1]) + 1} 题 · ${item.source === 'mock' ? '模考同步' : '练习'}${item.tries ? ` · 已复习 ${item.tries} 次` : ''}`));
      details.append(summary);
      const options = node('div', 'cet4-mistake-options');
      item.options.forEach((opt, oi) => {
        const row = node('div', 'cet4-mistake-option' + (oi === item.answer ? ' correct' : oi === item.picked ? ' wrong' : ''));
        row.textContent = `${String.fromCharCode(65 + oi)}. ${opt}`;
        options.append(row);
      });
      details.append(options);
      if (item.explain) details.append(node('p', 'cet4-mistake-explain', item.explain));
      const ops = node('div', 'cet4-mistake-actions');
      const redo = node('button', 'secondary-button', '重练这一组');
      redo.type = 'button';
      redo.addEventListener('click', () => {
        setPracticeTab(item.kind === 'reading' ? 'reading' : 'listening');
        activePractice = item.packId;
        openPracticeView();
      });
      const remove = node('button', 'text-button', '移除');
      remove.type = 'button';
      remove.addEventListener('click', () => {
        s.mistakes = (s.mistakes || []).filter(m => m.id !== item.id); save(); renderCet4Review();
      });
      ops.append(redo, remove); details.append(ops);
      mistakesCard.append(details);
    });
  }
  grid.append(mistakesCard);

  // 薄弱项
  const weakCard = node('article', 'cet4-review-card');
  weakCard.append(node('h2', undefined, '薄弱项'));
  const rows = [
    ['听力', stats.listening, `${stats.listeningCount} 组`],
    ['阅读', stats.reading, `${stats.readingCount} 篇`],
    ['写作', stats.writing ? null : null, `${stats.writing} 篇`],
    ['翻译', null, `${stats.translation} 篇`]
  ];
  rows.forEach(([label, rate, note]) => {
    const row = node('div', 'cet4-review-stat');
    row.append(node('span', undefined, label));
    const track = node('div', 'progress-track');
    if (rate !== null) { const f = node('div', 'progress-fill'); f.style.width = `${rate}%`; track.append(f); }
    row.append(track, node('small', undefined, rate !== null ? `${rate}% · ${note}` : note));
    weakCard.append(row);
  });
  const advice = node('div', 'cet4-review-advice');
  reviewAdvice(stats).forEach(tip => advice.append(node('p', undefined, '• ' + tip)));
  weakCard.append(advice);
  grid.append(weakCard);

  // 最近一次全真模考
  const mockCard = node('article', 'cet4-review-card');
  mockCard.append(node('h2', undefined, '全真模考'));
  const exams = Array.isArray(s.exams) ? s.exams : [];
  if (!exams.length) {
    mockCard.append(node('p', 'cet4-practice-note', '还没有模考记录。完成一次 125 分钟全真模考后，这里会显示估分与薄弱部分。'));
  } else {
    const latest = exams[0];
    const scoreRow = node('div', 'cet4-review-stat');
    scoreRow.append(node('span', undefined, '最近'), node('div', 'progress-track'));
    const fill = node('div', 'progress-fill'); fill.style.width = `${Math.min(100, (Number(latest.totalScore) || 0) / 710 * 100)}%`; scoreRow.children[1].append(fill);
    scoreRow.append(node('small', undefined, `${latest.totalScore || 0}/710 · ${latest.passed ? '已达 425' : '未到 425'}`));
    mockCard.append(scoreRow);
    mockCard.append(node('p', 'cet4-practice-note', `听力 ${latest.listening?.scaled || 0} / 阅读 ${latest.reading?.scaled || 0} / 写作 ${latest.writing?.score || 0} / 翻译 ${latest.translation?.score || 0}`));
  }
  const mockGo = node('button', 'secondary-button', '查看模考成绩');
  mockGo.type = 'button'; mockGo.addEventListener('click', () => document.querySelector('[data-view=cet4-mock]')?.click());
  mockCard.append(mockGo);
  grid.append(mockCard);

  // 7 天计划
  const planListCard = node('article', 'cet4-review-card cet4-review-plan');
  planListCard.append(node('h2', undefined, '7 天考前计划'));
  plan.forEach((item, index) => {
    const label = node('label', 'cet4-plan-item');
    const check = document.createElement('input'); check.type = 'checkbox'; check.checked = !!item.done;
    const text = document.createElement('span'); text.textContent = `Day ${index + 1} · ${item.title}`;
    label.classList.toggle('done', !!item.done);
    check.addEventListener('change', () => { item.done = check.checked; s.plan = plan; label.classList.toggle('done', check.checked); save(); renderCet4Review(); });
    label.append(check, text); planListCard.append(label);
  });
  const reset = node('button', 'text-button', '重置计划进度');
  reset.type = 'button';
  reset.addEventListener('click', () => { s.plan = plan.map(item => ({ ...item, done: false })); save(); renderCet4Review(); });
  planListCard.append(reset);
  grid.append(planListCard);
  body.append(grid);
}

/* ---------------- 统计 ---------------- */
export async function renderCet4Stats() {
  const body = $('#cet4-stats-body');
  if (!body) return;
  const s = state();
  const words = Object.values(s.words || {});
  const learned = words.filter(w => w && w.seen > 0).length;
  const mastered = words.filter(w => w.status === 'mastered').length;
  const practice = Object.entries(s.practice || {});
  const practiceDone = practice.length;
  const scored = practice.filter(([, r]) => r && Number.isFinite(r.score) && Number.isFinite(r.total) && r.total > 0);
  const accuracy = scored.length ? Math.round(scored.reduce((sum, [, r]) => sum + r.score / r.total, 0) / scored.length * 100) : 0;
  const writing = Object.keys(s.writing || {}).length;
  const translation = Object.keys(s.translation || {}).length;
  body.replaceChildren();
  const grid = node('div', 'stats-grid stats-grid-wide');
  grid.append(
    statBig('已学四级词', learned, '累计学过的词'),
    statBig('已掌握', mastered, '三模式通过'),
    statBig('今日学习', todayLearned(), `目标 ${goal()} 词`),
    statBig('连续学习', Number(s.streak) || 0, '天')
  );
  body.append(grid);
  const exams = Array.isArray(s.exams) ? s.exams : [];
  const bestExam = exams.reduce((max, item) => Math.max(max, Number(item.totalScore) || 0), 0);
  const practiceStats = node('div', 'cet4-practice-stats');
  practiceStats.append(
    statMini('练习完成', practiceDone, '听力/阅读'),
    statMini('平均正确率', accuracy + '%', '已完成练习'),
    statMini('写作练习', writing, '保存过的作文'),
    statMini('翻译练习', translation, '保存过的翻译'),
    statMini('全真模考', exams.length, '710 分制'),
    statMini('模考最高', exams.length ? bestExam : '—', '参考估分')
  );
  body.append(node('div', 'section-heading', ''), practiceStats);
  const heading = node('div', 'section-heading');
  heading.append(node('div', 'eyebrow', 'RECENT'));
  heading.append(node('h2', undefined, '最近记录'));
  body.append(heading);
  const list = node('div', 'cet4-recent-list');
  const records = [
    ...practice.map(([id, r]) => ({ at: r.at, text: `听力/阅读练习 · ${r.score}/${r.total} 题`, id })),
    ...Object.entries(s.writing || {}).map(([id, r]) => ({ at: r.at, text: `写作练习${r.band ? ` · Band ${Number(r.band).toFixed(1)}` : ''} · ${r.words || 0} 词`, id })),
    ...Object.entries(s.translation || {}).map(([id, r]) => ({ at: r.at, text: '翻译练习 · 已保存', id })),
    ...(exams || []).map(item => ({ at: item.completedAt, text: `全真模考 · ${item.totalScore || 0}/710`, id: item.id }))
  ].sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, 8);
  if (!records.length) list.append(node('p', 'empty-state', '还没有四级练习记录，去「四级练习」做一组吧。'));
  records.forEach(r => {
    const row = node('div', 'cet4-recent-row');
    row.append(node('span', undefined, r.text));
    row.append(node('small', undefined, r.at ? new Date(r.at).toLocaleString('zh-CN') : ''));
    list.append(row);
  });
  body.append(list);
  const cta = node('button', 'primary-button', '去四级练习');
  cta.type = 'button';
  cta.addEventListener('click', () => document.querySelector('[data-view=cet4-practice]')?.click());
  body.append(cta);
}

function statBig(label, value, note) {
  const card = node('article', 'metric-card cet4-stat-big');
  card.append(node('div', 'metric-top'));
  card.firstChild.append(node('span', undefined, label));
  const v = node('div', 'metric-value'); v.append(node('strong', undefined, String(value)));
  card.append(v);
  card.append(node('div', 'metric-foot standalone', note));
  return card;
}

export function addWordToStudy(word) {
  const s = state();
  s.words ??= {};
  const prev = s.words[word] || { seen: 0, known: 0, wrong: 0 };
  s.words[word] = { ...prev, nextAt: Date.now() - 1, manual: true, status: prev.status || 'learning', lastAt: new Date().toISOString() };
  save();
  updateCet4Home();
}
