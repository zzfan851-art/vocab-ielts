// 四级全真模考首页：开始/续做与成绩归档
import { CET4_MOCK_MAX } from './cet4-mock-score.js';

function node(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined) el.textContent = text;
  return el;
}
function dateText(ts) {
  return ts ? new Date(ts).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
}
function fmtTime(sec) {
  const total = Math.max(0, Math.floor(Number(sec) || 0));
  const h = Math.floor(total / 3600), m = Math.floor(total % 3600 / 60), s = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
export function renderCet4MockOverview(body, options) {
  body.replaceChildren();
  const { exams = [], draft = null, best = 0 } = options;

  const allExams = exams;

  const intro = node('article', 'cet4-mock-intro');
  const copy = node('div', 'cet4-mock-intro-copy');
  copy.append(node('div', 'eyebrow', 'CET-4 FULL MOCK'), node('h2', undefined, '一次完整走完四级考试流程'));
  copy.append(node('p', undefined, '按 CET-4 题型顺序完成写作、听力、阅读、翻译，125 分钟后自动交卷，按 710 分制给出参考估分。'));
  const actions = node('div', 'cet4-mock-intro-actions');
  const start = node('button', 'primary-button', '开始全真模考');
  start.type = 'button';
  start.id = 'cet4-mock-start';
  start.addEventListener('click', () => options.onStart?.());
  actions.append(start,window.audioCheck());
  copy.append(actions);
  intro.append(copy);
  const facts = node('div', 'cet4-mock-facts');
  [['125', '分钟'], ['4', '个部分'], ['710', '分制估分'], ['425', '目标参考']].forEach(([value, label]) => {
    facts.append(node('span', 'cet4-mock-fact', `${value} ${label}`));
  });
  intro.append(facts, node('p', 'cet4-mock-note', '开始后连续计时，锁屏或退出也不暂停。到时自动交卷，离线关闭后将在下次继续时结算。'));
  body.append(intro);

  const d = draft;
  if (d) {
    const resume = node('article', 'cet4-mock-resume');
    resume.append(node('div', 'eyebrow', 'UNFINISHED MOCK'));
    resume.append(node('h3', undefined, '上一次模考还没有交卷'));
    resume.append(node('p', undefined, `剩余 ${fmtTime(d.remainingSec)} · 已作答 ${Object.keys(d.answers || {}).length} 题 · 作文 ${String(d.writingText || '').trim().split(/\\s+/).filter(Boolean).length} 词`));
    const ops = node('div', 'cet4-mock-overview-actions');
    const go = node('button', 'primary-button', '继续模考');
    go.type = 'button'; go.id = 'cet4-mock-resume';
    go.addEventListener('click', () => options.onResume?.());
    const restart = node('button', 'secondary-button', '放弃并重新开始');
    restart.type = 'button'; restart.id = 'cet4-mock-restart';
    restart.addEventListener('click', () => {
      options.onRestart?.();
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
    open.addEventListener('click', () => options.onOpenResult?.(item));
    const remove = node('button', 'text-button', '删除');
    remove.type = 'button';
    remove.addEventListener('click', () => {
      if (!window.confirm('删除这次模考成绩？')) return;
      options.onDelete?.(item);
    });
    chips.append(open, remove);
    row.append(chips);
    list.append(row);
  });
  body.append(list);
  body.append(node('p', 'cet4-mock-note', '说明：模考使用应用内原创 CET-4 风格题库，不是历年真题；写作与翻译为本地参考估分，不代表官方成绩。'));
}
