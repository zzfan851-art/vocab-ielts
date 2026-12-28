// 四级全真模考：125 分钟、710 分制估分、写作/听力/阅读/翻译完整流程与成绩归档
import { randomId } from './compat.js';
import { createListenAudio, listenRateSelect } from './listening-audio.js';
import { loadCet4PracticePacks, setCet4ReviewFilter } from './cet4-features.js';
import { remainingSeconds, CET4_MOCK_MAX, CET4_MOCK_PASS, createCet4MockDraft, buildCet4MockRecord } from './cet4-mock-score.js';
import { renderCet4MockResult } from './cet4-mock-result.js';
import { openCet4MockSheet } from './cet4-mock-sheet.js';
import { renderCet4MockOverview } from './cet4-mock-overview.js';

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
  if (d && screen === 'test') { d.remainingSec=remainingSeconds(d); d.updatedAt = Date.now(); save(); }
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
  document.addEventListener('visibilitychange',()=>{
    if(screen!=='test'||!draft())return;
    if(document.hidden)flushDraft();
    else if(mockActive()&&remainingSeconds(draft())===0)submitMock(true);
  });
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
  screen = 'overview';
  renderCet4MockOverview(body, {
    exams: exams(),
    draft: draft()?{...draft(),remainingSec:remainingSeconds(draft())}:null,
    best: exams().reduce((max, item) => Math.max(max, Number(item.totalScore) || 0), 0),
    onStart: () => startNewMock(),
    onResume: () => resumeMock(),
    onRestart: () => { if (window.confirm('重新开始会清空未交卷的作答，确定吗？')) startNewMock(true); },
    onOpenResult: item => { viewing = item; screen = 'result'; renderResult(item); },
    onDelete: item => {
      const current = state();
      current.exams = (current.exams || []).filter(record => record.id !== item.id);
      save();
      renderOverview();
    }
  });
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
  if(!data||!mockActive()||draft()?.id!==d.id)return;
  const current=draft();
  screen='test';
  current.remainingSec=remainingSeconds(current);
  if(!Number.isFinite(current.deadline)){
    current.deadline=Date.now()+current.remainingSec*1000;
    flushDraft();
  }
  if(!current.remainingSec)return submitMock(true);
  renderTest();
}

function renderTest() {
  const body = $('#cet4-mock-body');
  const d = draft();
  if (!body || !d || !pack) return renderOverview();
  body.replaceChildren();
  const shell = node('div', 'cet4-mock-shell');
  shell.id = 'cet4-mock-shell';

  const guardDeadline=event=>{
    if(screen!=='test'||draft()?.id!==d.id||remainingSeconds(d)>0)return;
    event.preventDefault();event.stopImmediatePropagation();
    submitMock(true);
  };
  for(const event of ['beforeinput','input','click','change'])shell.addEventListener(event,guardDeadline,true);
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

  const sheetBtn = node('button', 'text-button cet4-mock-sheet-open', '答题卡');
  sheetBtn.type = 'button'; sheetBtn.id = 'cet4-mock-sheet-open';
  const toolbar = node('div', 'cet4-mock-toolbar');
  toolbar.append(progress, sheetBtn);
  const workspace = node('div', 'cet4-mock-workspace');
  workspace.append(toolbar, panel);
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
    const entries = objectiveEntries();
    const missed = entries.filter(entry => !hasAnswer(d.answers, entry.key)).length;
    const missing = missed + (String(d.writingText || '').trim() ? 0 : 1) + (String(d.translationText || '').trim() ? 0 : 1);
    const message = missing
      ? `还有 ${missing} 项未完成（客观题未答 ${missed} 题），仍要交卷吗？交卷后本次作答会生成成绩并归档。`
      : '确认交卷？交卷后本次作答会生成成绩并归档。';
    if (!window.confirm(message)) return;
    submitMock(false);
  });
  footer.append(prev, next, submit);
  shell.append(footer);

  let currentSection = Math.max(0, Math.min(SECTIONS.length - 1, Number(d.section) || 0));
  const renderSection = () => {
    workspace.scrollTop=0;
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
    const entries = objectiveEntries();
    const answered = entries.filter(entry => hasAnswer(d.answers, entry.key)).length;
    const flags = Object.values(d.flags || {}).filter(Boolean).length;
    progress.textContent = `客观题已作答 ${answered} / ${entries.length} · 写作 ${String(d.writingText || '').trim().split(/\s+/).filter(Boolean).length} 词 · 翻译 ${String(d.translationText || '').trim().split(/\s+/).filter(Boolean).length} 词${flags ? ` · 标记 ${flags}` : ''}`;
    const byKind = kind => entries.filter(entry => entry.kind === kind);
    const answeredKind = kind => byKind(kind).filter(entry => hasAnswer(d.answers, entry.key)).length;
    buttons.forEach((button, index) => {
      const section = SECTIONS[index];
      let suffix = '';
      if (section.key === 'writing') suffix = String(d.writingText || '').trim() ? ' ✓' : '';
      else if (section.key === 'translation') suffix = String(d.translationText || '').trim() ? ' ✓' : '';
      else suffix = ` ${answeredKind(section.key)}/${byKind(section.key).length}`;
      button.textContent = `${section.icon} ${section.label}${suffix}`;
    });
  };
  const hasAnswer = (answers, key) => !!answers && answers[key] !== undefined && answers[key] !== '';
  const objectiveEntries = () => {
    const out = [];
    for (const [kind, items] of [['listening', pack.listening || []], ['reading', pack.reading || []]]) {
      for (const item of items) (item.questions || []).forEach((q, index) => out.push({ kind, key: `${item.id}:${index}` }));
    }
    return out;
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
        const key = `${item.id}:${index}`;
        const field = node('div', 'cet4-question');
        field.dataset.qkey = key;
        const head = node('div', 'cet4-question-head');
        const title = node('p', 'cet4-question-title', `${index + 1}. ${q.q}`);
        const flag = node('button', 'cet4-flag', '⚑');
        flag.type = 'button';
        const flagged = !!d.flags?.[key];
        flag.classList.toggle('active', flagged);
        flag.setAttribute('aria-label', flagged ? '取消标记待定' : '标记待定');
        flag.setAttribute('aria-pressed', String(flagged));
        flag.addEventListener('click', () => {
          d.flags = d.flags || {};
          if (d.flags[key]) delete d.flags[key]; else d.flags[key] = true;
          const active = !!d.flags[key];
          flag.classList.toggle('active', active);
          flag.setAttribute('aria-label', active ? '取消标记待定' : '标记待定');
          flag.setAttribute('aria-pressed', String(active));
          updateProgress();
          scheduleDraftSave();
        });
        head.append(title, flag);
        field.append(head);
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
    let warnedTen = false, warnedFive = false;
    const tick = () => {
      if (document.visibilityState !== 'visible' || !mockActive() || screen !== 'test') return;
      const current = draft();
      if (!current) return;
      current.remainingSec = remainingSeconds(current);
      const el = $('#cet4-mock-timer');
      if (el) {
        el.textContent = fmtTime(current.remainingSec);el.dataset.low=String(current.remainingSec<=300);
        el.parentElement?.classList.toggle('warning', current.remainingSec <= 600);
        el.parentElement?.classList.toggle('danger', current.remainingSec <= 300);
      }
      if (current.remainingSec <= 600 && current.remainingSec > 300 && !warnedTen) { warnedTen = true; toast('还剩 10 分钟，可以打开答题卡检查未答题'); }
      if (current.remainingSec <= 300 && !warnedFive) { warnedFive = true; toast('还剩 5 分钟'); }
      if (current.remainingSec <= 0) { clearTimer(); submitMock(true); return; }
      if (current.remainingSec % 10 === 0) { current.updatedAt = Date.now(); save(); }
    };
    timer = setInterval(tick, 1000);
  };

  const showQuestion = (section, key) => {
    currentSection = Math.max(0, Math.min(SECTIONS.length - 1, Number(section) || 0));
    renderSection();
    setTimeout(() => {
      if (key) {
        const field = panel.querySelector(`[data-qkey="${key}"]`);
        field?.scrollIntoView({ block: 'center', behavior: 'smooth' });
        field?.querySelector('input')?.focus({ preventScroll: true });
      } else {
        panel.querySelector('textarea')?.focus();
      }
    }, 40);
  };
  sheetBtn.addEventListener('click', () => openCet4MockSheet({
    draft: d, pack,
    onJump: (section, key) => showQuestion(section, key),
    onClose: () => sheetBtn.focus({ preventScroll: true })
  }));
  const initialTimer = $('#cet4-mock-timer');
  if (initialTimer) initialTimer.parentElement?.classList.toggle('warning', Number(d.remainingSec) <= 600);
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
    onReview: () => { setCet4ReviewFilter('mock'); document.querySelector('[data-view=cet4-review]')?.click(); }
  });
}
