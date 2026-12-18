// 四级模考答题卡：题目状态、标记、快速跳题与未答提醒
function node(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined) el.textContent = text;
  return el;
}
const isAnswered = (answers, key) => answers && answers[key] !== undefined && answers[key] !== '';

export function openCet4MockSheet({ draft, pack, onJump, onClose }) {
  document.querySelectorAll('.cet4-mock-sheet').forEach(el => el.remove());
  const answers = draft.answers || {}, flags = draft.flags || {};
  const objective = [];
  for (const [kind, items] of [['listening', pack.listening || []], ['reading', pack.reading || []]]) {
    for (const item of items) {
      (item.questions || []).forEach((q, index) => objective.push({ kind, item, q, index, key: `${item.id}:${index}` }));
    }
  }
  const answered = objective.filter(entry => isAnswered(answers, entry.key)).length;
  const flagged = Object.values(flags).filter(Boolean).length;
  const writingDone = !!String(draft.writingText || '').trim();
  const translationDone = !!String(draft.translationText || '').trim();
  const overlay = node('div', 'modal-backdrop cet4-mock-sheet open');
  overlay.setAttribute('aria-hidden', 'false');
  const card = node('section', 'cet4-mock-sheet-card');
  card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'true'); card.setAttribute('aria-labelledby', 'cet4-sheet-title');
  const head = node('div', 'cet4-mock-sheet-head');
  const title = node('div');
  title.append(node('div', 'eyebrow', 'ANSWER SHEET'), node('h2', undefined, '答题卡'));
  title.querySelector('h2').id = 'cet4-sheet-title';
  const close = node('button', 'close-button', '×');
  close.type = 'button'; close.setAttribute('aria-label', '关闭答题卡');
  head.append(title, close);
  card.append(head);
  const summary = node('div', 'cet4-mock-sheet-summary');
  summary.append(
    node('span', 'cet4-mock-chip', `客观题已答 ${answered}/${objective.length}`),
    node('span', 'cet4-mock-chip', `未答 ${objective.length - answered}`),
    node('span', 'cet4-mock-chip' + (flagged ? ' flag' : ''), `标记 ${flagged}`),
    node('span', 'cet4-mock-chip' + (writingDone ? ' pass' : ' fail'), writingDone ? '写作已完成' : '写作未完成'),
    node('span', 'cet4-mock-chip' + (translationDone ? ' pass' : ' fail'), translationDone ? '翻译已完成' : '翻译未完成')
  );
  card.append(summary);

  const jump = (section, key) => { closeSheet(); onJump?.(section, key); };
  const writingRow = node('div', 'cet4-mock-sheet-links');
  const writingBtn = node('button', 'cet4-mock-sheet-link' + (writingDone ? ' done' : ''), `写作 · ${writingDone ? '已作答' : '待完成'}`);
  writingBtn.type = 'button'; writingBtn.addEventListener('click', () => jump(0));
  const translationBtn = node('button', 'cet4-mock-sheet-link' + (translationDone ? ' done' : ''), `翻译 · ${translationDone ? '已作答' : '待完成'}`);
  translationBtn.type = 'button'; translationBtn.addEventListener('click', () => jump(3));
  writingRow.append(writingBtn, translationBtn);
  card.append(writingRow);

  let number = 0;
  for (const [kind, items] of [['listening', pack.listening || []], ['reading', pack.reading || []]]) {
    const section = node('div', 'cet4-mock-sheet-section');
    section.append(node('h3', undefined, kind === 'listening' ? '听力' : '阅读'));
    items.forEach((item, itemIndex) => {
      const group = node('div', 'cet4-mock-sheet-group');
      group.append(node('small', undefined, `${itemIndex + 1}. ${item.title || ''}`));
      const grid = node('div', 'cet4-mock-sheet-grid');
      (item.questions || []).forEach((q, index) => {
        number++;
        const key = `${item.id}:${index}`;
        const done = isAnswered(answers, key);
        const flag = !!flags[key];
        const btn = node('button', 'cet4-sheet-q' + (done ? ' answered' : '') + (flag ? ' flagged' : ''), `${number}${flag ? ' ⚑' : ''}`);
        btn.type = 'button';
        btn.setAttribute('aria-label', `第 ${number} 题，${done ? '已答' : '未答'}${flag ? '，已标记' : ''}`);
        btn.addEventListener('click', () => jump(kind === 'listening' ? 1 : 2, key));
        grid.append(btn);
      });
      group.append(grid);
      section.append(group);
    });
    card.append(section);
  }
  const legend = node('div', 'cet4-mock-sheet-legend');
  legend.append(node('span', 'cet4-sheet-dot answered'), node('span', undefined, '已答'), node('span', 'cet4-sheet-dot'), node('span', undefined, '未答'), node('span', 'cet4-sheet-dot flagged'), node('span', undefined, '已标记'));
  card.append(legend);
  const foot = node('div', 'cet4-mock-sheet-foot');
  const first = node('button', 'secondary-button', '跳到第一道未答题');
  first.type = 'button';
  first.addEventListener('click', () => {
    const missed = objective.find(entry => !isAnswered(answers, entry.key));
    if (missed) return jump(missed.kind === 'listening' ? 1 : 2, missed.key);
    if (!writingDone) return jump(0);
    if (!translationDone) return jump(3);
    closeSheet();
  });
  const back = node('button', 'primary-button', '继续作答');
  back.type = 'button'; back.addEventListener('click', closeSheet);
  foot.append(first, back);
  card.append(foot);
  overlay.append(card);

  function closeSheet() {
    overlay.remove();
    document.removeEventListener('keydown', onKey);
    onClose?.();
  }
  function onKey(event) { if (event.key === 'Escape') closeSheet(); }
  close.addEventListener('click', closeSheet);
  overlay.addEventListener('click', event => { if (event.target === overlay) closeSheet(); });
  document.addEventListener('keydown', onKey);
  document.body.append(overlay);
  overlay.querySelector('.close-button')?.focus();
  // 点击状态格后跳题由调用方关闭后处理
  return { close: closeSheet };
}
