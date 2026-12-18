// 四级全真模考：125 分钟、710 分制估分、写作/听力/阅读/翻译完整流程与成绩归档
import { randomId } from './compat.js';
import { createListenAudio, listenRateSelect } from './listening-audio.js';
import { loadCet4PracticePacks } from './cet4-features.js';
import { CET4_MOCK_MAX, CET4_MOCK_PASS, createCet4MockDraft, buildCet4MockRecord } from './cet4-mock-score.js';
import { renderCet4MockResult } from './cet4-mock-result.js';

const SECTIONS = [
  { key: 'writing', label: '写作', icon: '✎' },
  { key: 'listening', label: '听力', icon: '◉' },
  { key: 'reading', label: '阅读', icon: '▤' },
  { key: 'translation', label: '翻译', icon: '⇄' }
];
let deps = {};
let pack = null;
let screen = 'overview';
let viewing = null;
let timer = null;
let saveTimer = null;
let submitting = false;

const $ = id => document.getElementById(String(id).replace(/^#/, ''));
function node(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined) el.textContent = text;
  return el;
}
function state() { return deps.getState?.() || {}; }
function save() { deps.save?.(); }
function toast(message) { deps.toast?.(message); }
function draft() { return state().mockDraft || null; }
function exams() { return Array.isArray(state().exams) ? state().exams : []; }
function mockActive() { return !!document.querySelector('#view-cet4-mock.active'); }
function fmtTime(sec) {
  const total = Math.max(0, Math.floor(Number(sec) || 0));
  const h = Math.floor(total / 3600), m = Math.floor(total % 3600 / 60), s = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
function dateText(ts) {
  return ts ? new Date(ts).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
}
function stopAudio() {
  document.querySelectorAll('#cet4-mock-body audio').forEach(audio => { try { audio.pause(); } catch {} });
  window.__vocabStopSpeech?.();
}
function flushDraft() {
  clearTimeout(saveTimer);
  saveTimer = null;
  const d = draft();
  if (d && screen === 'test') { d.updatedAt = Date.now(); save(); }
}
function scheduleDraftSave() {
  const d = draft();
  if (!d) return;
  d.updatedAt = Date.now();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { saveTimer = null; if (draft()?.id === d.id) save(); }, 600);
}
function clearTimer() { if (timer) { clearInterval(timer); timer = null; } }

export function setupCet4Mock(options) {
  deps = options || {};
  $('#cet4-start-mock')?.addEventListener('click', () => document.querySelector('[data-view=cet4-mock]')?.click());
  window.addEventListener('pagehide', () => { if (screen === 'test') flushDraft(); });
}

export function leaveCet4Mock() {
  if (screen === 'test') flushDraft();
  clearTimer();
  stopAudio();
  screen = 'overview';
  viewing = null;
}

export function renderCet4Mock() {
  const body = $('#cet4-mock-body');
  if (!body) return;
  // 云同步触发的 renderAll 不应打断正在作答的页面。
  if (screen === 'test' && mockActive() && $('#cet4-mock-shell')) return;
  if (screen === 'test') return renderTest();
  if (screen === 'result' && viewing) return renderResult(viewing);
  renderOverview();
}

function renderOverview() {
  const body = $('#cet4-mock-body');
  if (!body) return;
  body.replaceChildren();
  screen = 'overview';
  const s = state();
  const allExams = exams();
  const best = allExams.reduce((max, item) => Math.max(max, Number(item.totalScore) || 0), 0);

  const intro = node('article', 'cet4-mock-intro');
  const copy = node('div', 'cet4-mock-intro-copy');
  copy.append(node('div', 'eyebrow', 'CET-4 FULL MOCK'), node('h2', undefined, '一次完整走完四级考试流程'));
  copy.append(node('p', undefined, '按 CET-4 题型顺序完成写作、听力、阅读、翻译，125 分钟后自动交卷，按 710 分制给出参考估分。'));
  const actions = node('div', 'cet4-mock-intro-actions');
  const start = node('button', 'primary-button', '开始全真模考');
  start.type = 'button';
  start.id = 'cet4-mock-start';
  start.addEventListener('click', startNewMock);
  actions.append(start);
  copy.append(actions);
  intro.append(copy);
  const facts = node('div', 'cet4-mock-facts');
  [['125', '分钟'], ['4', '个部分'], ['710', '分制估分'], ['425', '及格参考']].forEach(([value, label]) => {
    facts.append(node('span', 'cet4-mock-fact', `${value} ${label}`));
  });
  intro.append(facts);
  body.append(intro);

  const d = draft();
  if (d) {
    const resume = node('article', 'cet4-mock-resume');
    resume.append(node('div', 'eyebrow', 'UNFINISHED MOCK'));
    resume.append(node('h3', undefined, '上一次模考还没有交卷'));
    resume.append(node('p', undefined, `剩余 ${fmtTime(d.remainingSec)} · 已作答 ${Object.keys(d.answers || {}).length} 题 · 作文 ${String(d.writingText || '').trim().split(/\\s+/).filter(Boolean).length} 词`));
    const ops = node('div', 'cet4-mock-overview-actions');
    const go = node('button', 'primary-button', '继续模考');
    go.type = 'button'; go.id = 'cet4-mock-resume';
    go.addEventListener('click', resumeMock);
    const restart = node('button', 'secondary-button', '放弃并重新开始');
    restart.type = 'button'; restart.id = 'cet4-mock-restart';
    restart.addEventListener('click', () => {
      if (!window.confirm('重新开始会清空未交卷的作答，确定吗？')) return;
      startNewMock(true);
    });
    ops.append(go, restart);
    resume.append(ops);
    body.append(resume);
  }

  const guide = node('div', 'cet4-mock-guide');
  [
    ['写作', '30 分钟 · 按提示完成一篇短文'],
    ['听力', '6 组录音 · 边听边作答'],
    ['阅读', '4 篇仔细阅读 · 每题 5 个选项'],
    ['翻译', '汉译英 · 交卷后对照参考译文']
  ].forEach(([title, text], index) => {
    const card = node('article', 'cet4-mock-guide-card');
    card.append(node('span', 'cet4-mock-guide-no', `0${index + 1}`), node('strong', undefined, title), node('small', undefined, text));
    guide.append(card);
  });
  body.append(guide);

  const historyHead = node('div', 'section-heading');
  historyHead.append(node('div', undefined, ''));
  historyHead.firstChild.append(node('div', 'eyebrow', 'MOCK HISTORY'), node('h2', undefined, '往次成绩'));
  if (allExams.length) {
    const bestLabel = node('span', 'cet4-mock-best', `最高 ${best} / ${CET4_MOCK_MAX}`);
    historyHead.append(bestLabel);
  }
  body.append(historyHead);
  const list = node('div', 'cet4-mock-history');
  if (!allExams.length) {
    list.append(node('p', 'empty-state', '还没有全真模考记录。完成一次模考后，成绩会自动归档到这里。'));
  }
  allExams.slice(0, 12).forEach(item => {
    const row = node('article', 'cet4-mock-history-row');
    const info = node('div');
    info.append(node('strong', undefined, `${item.totalScore || 0} / ${CET4_MOCK_MAX}`));
    info.append(node('small', undefined, `${dateText(item.completedAt)} · 用时 ${Math.round((Number(item.elapsedSec) || 0) / 60)} 分钟`));
    row.append(info);
    const chips = node('div', 'cet4-mock-history-chips');
    chips.append(node('span', 'cet4-mock-chip ' + (item.passed ? 'pass' : 'fail'), item.passed ? '达到 425' : '未到 425'));
    const open = node('button', 'secondary-button', '查看成绩');
    open.type = 'button';
    open.addEventListener('click', () => { viewing = item; screen = 'result'; renderResult(item); });
    const remove = node('button', 'text-button', '删除');
    remove.type = 'button';
    remove.addEventListener('click', () => {
      if (!window.confirm('删除这次模考成绩？')) return;
      const current = state();
      current.exams = (current.exams || []).filter(record => record.id !== item.id);
      save();
      renderOverview();
    });
    chips.append(open, remove);
    row.append(chips);
    list.append(row);
  });
  body.append(list);
  body.append(node('p', 'cet4-mock-note', '说明：模考使用应用内原创 CET-4 风格题库，不是历年真题；写作与翻译为本地参考估分，不代表官方成绩。'));
}

async function ensurePack() {
  if (pack) return pack;
  pack = await loadCet4PracticePacks();
  return pack;
}

async function startNewMock(overwrite = false) {
  if (!overwrite && draft()) return resumeMock();
  let data;
  try { data = await ensurePack(); }
  catch (err) { toast('模考内容加载失败：' + (err.message || '请稍后再试')); return; }
  if (!data || !(data.listening || []).length || !(data.reading || []).length) { toast('模考内容不完整，请稍后再试'); return; }
  const serial = exams().length;
  const next = createCet4MockDraft(data, serial, `cet4-mock-${randomId()}`);
  state().mockDraft = next;
  save();
  screen = 'test';
  renderTest();
}

async function resumeMock() {
  const d = draft();
  if (!d) return;
  let data;
  try { data = await ensurePack(); }
  catch (err) { toast('模考内容加载失败：' + (err.message || '请稍后再试')); return; }
  screen = 'test';
  if (!data || Number(d.remainingSec) > 0) { renderTest(); return; }
  renderTest();
  setTimeout(() => submitMock(true), 0);
}

function renderTest() {
  const body = $('#cet4-mock-body');
  const d = draft();
  if (!body || !d || !pack) return renderOverview();
  body.replaceChildren();
  const shell = node('div', 'cet4-mock-shell');
  shell.id = 'cet4-mock-shell';

  const bar = node('div', 'cet4-mock-bar');
  const barTitle = node('div', 'cet4-mock-bar-title');
  barTitle.append(node('span', 'eyebrow', 'CET-4 MOCK EXAM'), node('strong', undefined, '全真模考'));
  const barRight = node('div', 'cet4-mock-bar-right');
  const timerLabel = node('div', 'cet4-mock-timer-label');
  timerLabel.append(node('small', undefined, '剩余时间'), node('strong', undefined, fmtTime(d.remainingSec)));
  timerLabel.querySelector('strong').id = 'cet4-mock-timer';
  const exit = node('button', 'secondary-button', '暂时退出');
  exit.type = 'button'; exit.id = 'cet4-mock-exit';
  exit.addEventListener('click', () => {
    flushDraft(); clearTimer(); stopAudio(); screen = 'overview'; renderCet4Mock();
  });
  barRight.append(timerLabel, exit);
  bar.append(barTitle, barRight);
  shell.append(bar);

  const tabs = node('div', 'cet4-mock-tabs');
  tabs.setAttribute('role', 'tablist');
  const panel = node('div', 'cet4-mock-panel');
  panel.id = 'cet4-mock-panel';
  const progress = node('span', 'cet4-mock-progress');
  progress.id = 'cet4-mock-progress';
  const buttons = SECTIONS.map((section, index) => {
    const btn = node('button', 'cet4-mock-tab', `${section.icon} ${section.label}`);
    btn.type = 'button'; btn.dataset.section = section.key;
    btn.setAttribute('role', 'tab');
    btn.addEventListener('click', () => {
      currentSection = index;
      scheduleDraftSave();
      renderSection();
    });
    tabs.append(btn);
    return btn;
  });
  shell.append(tabs);

  const workspace = node('div', 'cet4-mock-workspace');
  workspace.append(progress, panel);
  shell.append(workspace);

  const footer = node('div', 'cet4-mock-footer');
  const prev = node('button', 'secondary-button', '← 上一部分');
  prev.type = 'button';
  const next = node('button', 'secondary-button', '下一部分 →');
  next.type = 'button';
  const submit = node('button', 'primary-button', '交卷并查看估分');
  submit.type = 'button'; submit.id = 'cet4-mock-submit';
  prev.addEventListener('click', () => { if (currentSection > 0) { currentSection -= 1; renderSection(); scheduleDraftSave(); } });
  next.addEventListener('click', () => { if (currentSection < SECTIONS.length - 1) { currentSection += 1; renderSection(); scheduleDraftSave(); } });
  submit.addEventListener('click', () => {
    if (!window.confirm('确认交卷？交卷后本次作答会生成成绩并归档。')) return;
    submitMock(false);
  });
  footer.append(prev, next, submit);
  shell.append(footer);

  let currentSection = Math.max(0, Math.min(SECTIONS.length - 1, Number(d.section) || 0));
  const renderSection = () => {
    d.section = currentSection;
    buttons.forEach((button, index) => {
      const active = index === currentSection;
      button.classList.toggle('active', active);
      button.setAttribute('aria-selected', String(active));
    });
    panel.replaceChildren();
    const key = SECTIONS[currentSection].key;
    panel.append(node('div', 'cet4-mock-section-title', `${String(currentSection + 1).padStart(2, '0')} · ${SECTIONS[currentSection].label}`));
    if (key === 'writing') renderWriting();
    else if (key === 'translation') renderTranslation();
    else renderObjective(key);
    updateProgress();
    prev.disabled = currentSection === 0;
    next.disabled = currentSection === SECTIONS.length - 1;
  };
  const updateProgress = () => {
    const objective = (pack.listening || []).reduce((sum, item) => sum + (item.questions || []).length, 0) + (pack.reading || []).reduce((sum, item) => sum + (item.questions || []).length, 0);
    progress.textContent = `客观题已作答 ${Object.keys(d.answers || {}).filter(key => (d.answers || {})[key] !== undefined && (d.answers || {})[key] !== '').length} / ${objective} · 写作 ${String(d.writingText || '').trim().split(/\s+/).filter(Boolean).length} 词 · 翻译 ${String(d.translationText || '').trim().split(/\s+/).filter(Boolean).length} 词`;
  };
  const renderWriting = () => {
    const item = (pack.writing || []).find(x => x.id === d.writingId) || (pack.writing || [])[0] || {};
    const card = node('article', 'cet4-mock-card');
    card.append(node('h2', undefined, item.title || '写作'), node('p', 'cet4-mock-prompt', item.prompt || ''));
    const note = node('p', 'cet4-mock-note', '建议 120–180 词，30 分钟内完成。交卷后按本地文本分析给出参考估分。');
    const area = node('textarea', 'cet4-mock-textarea');
    area.rows = 10; area.placeholder = '在这里写作…'; area.value = d.writingText || ''; area.maxLength = 6000;
    const count = node('small', 'cet4-mock-count');
    const update = () => { count.textContent = `${String(area.value).trim().split(/\s+/).filter(Boolean).length} 词`; updateProgress(); };
    area.addEventListener('input', () => { d.writingText = area.value; update(); scheduleDraftSave(); });
    update();
    card.append(note, area, count);
    panel.append(card);
  };
  const renderTranslation = () => {
    const item = (pack.translation || []).find(x => x.id === d.translationId) || (pack.translation || [])[0] || {};
    const card = node('article', 'cet4-mock-card');
    card.append(node('h2', undefined, item.title || '翻译'), node('div', 'cet4-mock-prompt', item.zh || ''));
    const note = node('p', 'cet4-mock-note', '将上面的中文翻译成英文。交卷后对照参考译文，并按本地词覆盖度给出参考估分。');
    const area = node('textarea', 'cet4-mock-textarea');
    area.rows = 8; area.placeholder = '在这里写英文翻译…'; area.value = d.translationText || ''; area.maxLength = 6000;
    const count = node('small', 'cet4-mock-count');
    const update = () => { count.textContent = `${String(area.value).trim().split(/\s+/).filter(Boolean).length} 词`; updateProgress(); };
    area.addEventListener('input', () => { d.translationText = area.value; update(); scheduleDraftSave(); });
    update();
    card.append(note, area, count);
    panel.append(card);
  };
  const renderObjective = kind => {
    const items = kind === 'listening' ? (pack.listening || []) : (pack.reading || []);
    const top = node('div', 'cet4-mock-objective-top');
    if (kind === 'listening') {
      const rate = listenRateSelect(rate => { panel.querySelectorAll('audio').forEach(audio => { audio.playbackRate = rate; }); });
      top.append(rate);
      top.append(node('small', 'cet4-mock-note', '录音可暂停/重播，交卷前不显示原文与答案。'));
    } else {
      top.append(node('small', 'cet4-mock-note', '阅读短文后完成选择题；交卷后对照答案与解析。'));
    }
    panel.append(top);
    items.forEach((item, itemIndex) => {
      const group = node('article', 'cet4-mock-group');
      group.append(node('h2', undefined, `${itemIndex + 1}. ${item.title}`));
      if (kind === 'listening' && item.audio) {
        const player = createListenAudio(item.audio, { type: 'audio/mp4', title: '听力录音' });
        group.append(player.wrap);
      } else if (kind === 'reading') {
        group.append(node('div', 'cet4-mock-passage', item.text || ''));
      }
      (item.questions || []).forEach((q, index) => {
        const field = node('div', 'cet4-question');
        const title = node('p', 'cet4-question-title', `${index + 1}. ${q.q}`);
        field.append(title);
        (q.options || []).forEach((option, optionIndex) => {
          const label = node('label', 'cet4-option');
          const input = document.createElement('input');
          input.type = 'radio';
          input.name = `${item.id}-${index}`;
          input.value = String(optionIndex);
          if (String(d.answers?.[`${item.id}:${index}`]) === String(optionIndex)) input.checked = true;
          input.addEventListener('change', () => {
            if (!input.checked) return;
            d.answers = d.answers || {};
            d.answers[`${item.id}:${index}`] = optionIndex;
            updateProgress();
            scheduleDraftSave();
          });
          label.append(input, node('span', undefined, `${String.fromCharCode(65 + optionIndex)}. ${option}`));
          field.append(label);
        });
        group.append(field);
      });
      panel.append(group);
    });
  };
  // 自动保存草稿，避免切后台丢失
  const startTimer = () => {
    clearTimer();
    const tick = () => {
      if (document.visibilityState !== 'visible' || !mockActive() || screen !== 'test') return;
      const current = draft();
      if (!current) return;
      current.remainingSec = Math.max(0, Number(current.remainingSec) - 1);
      const el = $('#cet4-mock-timer');
      if (el) el.textContent = fmtTime(current.remainingSec);
      if (current.remainingSec <= 0) { clearTimer(); submitMock(true); return; }
      if (current.remainingSec % 10 === 0) { current.updatedAt = Date.now(); save(); }
    };
    timer = setInterval(tick, 1000);
  };

  body.append(shell);
  renderSection();
  startTimer();
}

function correctIds(d, packs) {
  const ids = new Set();
  for (const [kind, items] of [['listening', packs.listening || []], ['reading', packs.reading || []]]) {
    for (const item of items) {
      (item.questions || []).forEach((q, index) => {
        const raw = d.answers?.[`${item.id}:${index}`];
        if (raw !== undefined && raw !== '' && Number(raw) === q.answer) ids.add(`${item.id}:${index}`);
      });
    }
  }
  return ids;
}

function submitMock(auto) {
  if (submitting) return;
  const d = draft();
  if (!d || !pack) return;
  submitting = true;
  clearTimer();
  flushDraft();
  stopAudio();
  try {
    const record = buildCet4MockRecord({ draft: d, pack, completedAt: Date.now(), id: d.id });
    const s = state();
    s.mistakes = Array.isArray(s.mistakes) ? s.mistakes : [];
    const wrongIds = new Set(record.wrong.map(item => item.id));
    const goodIds = correctIds(d, pack);
    s.mistakes = s.mistakes.filter(item => !wrongIds.has(item.id) && !goodIds.has(item.id));
    s.mistakes = [...record.wrong, ...s.mistakes].slice(0, 200);
    s.exams = [record, ...(s.exams || []).filter(item => item.id !== record.id)].slice(0, 30);
    s.mockDraft = null;
    save();
    screen = 'result';
    viewing = record;
    deps.onSubmit?.(record);
    if (auto) toast('考试时间到，已自动交卷');
    renderResult(record);
  } catch (err) {
    console.error(err);
    toast('交卷失败：' + (err.message || '请稍后再试'));
  } finally {
    submitting = false;
  }
}

function renderResult(record) {
  renderCet4MockResult($('#cet4-mock-body'), record, {
    onBack: () => { screen = 'overview'; viewing = null; renderOverview(); },
    onRedo: () => startNewMock(true),
    onReview: () => document.querySelector('[data-view=cet4-review]')?.click()
  });
}
