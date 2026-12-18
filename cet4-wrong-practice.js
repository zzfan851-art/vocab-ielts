// 四级错题速练：逐题重做，答对立即移出错题本，与错题本同步
function node(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined) el.textContent = text;
  return el;
}

export function openCet4WrongPractice({ mistakes = [], onCorrect, onWrong, onClose }) {
  const queue = mistakes.filter(item => item && Array.isArray(item.options) && Number.isInteger(item.answer) && ['listening', 'reading'].includes(item.kind));
  if (!queue.length) return null;
  let index = 0, correctCount = 0, wrongCount = 0, answered = false;
  document.querySelectorAll('.cet4-wrong-practice').forEach(el => el.remove());
  const overlay = node('div', 'modal-backdrop cet4-wrong-practice open');
  overlay.setAttribute('aria-hidden', 'false');
  const card = node('section', 'cet4-wrong-practice-card');
  card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'true'); card.setAttribute('aria-labelledby', 'cet4-wrong-title');

  function close() {
    overlay.remove();
    document.removeEventListener('keydown', onKey);
    onClose?.();
  }
  function onKey(event) { if (event.key === 'Escape') close(); }

  function header() {
    const head = node('div', 'cet4-wrong-head');
    const title = node('div');
    title.append(node('div', 'eyebrow', 'WRONG REVIEW'), node('h2', undefined, '错题速练'));
    title.querySelector('h2').id = 'cet4-wrong-title';
    head.append(title);
    const right = node('div', 'cet4-wrong-head-right');
    right.append(node('span', 'cet4-mock-chip', `${Math.min(index + 1, queue.length)} / ${queue.length}`));
    const closeBtn = node('button', 'close-button', '×');
    closeBtn.type = 'button'; closeBtn.setAttribute('aria-label', '关闭错题速练');
    closeBtn.addEventListener('click', close);
    right.append(closeBtn); head.append(right);
    return head;
  }

  function summary() {
    card.replaceChildren();
    card.append(header());
    const body = node('div', 'cet4-wrong-summary');
    body.append(node('div', 'cet4-wrong-summary-score', `${correctCount} / ${queue.length}`));
    body.append(node('p', undefined, `本轮答对 ${correctCount} 题，答错 ${wrongCount} 题。答对的题已从错题本移除，答错的题保留并建议再做一次。`));
    const done = node('button', 'primary-button', '返回错题本');
    done.type = 'button'; done.addEventListener('click', close);
    body.append(done);
    card.append(body);
  }

  function render() {
    answered = false;
    card.replaceChildren();
    card.append(header());
    const item = queue[index];
    const body = node('div', 'cet4-wrong-body');
    const meta = node('div', 'cet4-wrong-meta');
    meta.append(node('span', 'eyebrow', `${item.kind === 'listening' ? '听力' : '阅读'} · ${item.source === 'mock' ? '模考同步' : '练习错题'}`));
    meta.append(node('small', undefined, `第 ${Number(String(item.id).split(':')[1]) + 1} 题 · ${item.packTitle || ''}`));
    body.append(meta);
    body.append(node('h3', 'cet4-question-title', item.q));
    const form = node('form', 'cet4-wrong-form');
    item.options.forEach((option, optionIndex) => {
      const label = node('label', 'cet4-option');
      const input = document.createElement('input');
      input.type = 'radio'; input.name = `wrong-${item.id}`; input.value = String(optionIndex);
      label.append(input, node('span', undefined, `${String.fromCharCode(65 + optionIndex)}. ${option}`));
      form.append(label);
    });
    const submit = node('button', 'primary-button', '提交答案');
    submit.type = 'submit'; submit.id = 'cet4-wrong-submit';
    form.append(submit);
    const feedback = node('div', 'cet4-wrong-feedback');
    const next = node('button', 'secondary-button', '下一题');
    next.type = 'button'; next.hidden = true; next.id = 'cet4-wrong-next';
    const ops = node('div', 'cet4-wrong-actions');
    ops.append(next); form.append(ops, feedback);
    form.addEventListener('submit', event => {
      event.preventDefault();
      if (answered) return;
      const picked = form.querySelector('input[type=radio]:checked');
      if (!picked) { feedback.textContent = '先选择一个答案'; feedback.className = 'cet4-wrong-feedback bad'; return; }
      answered = true;
      const correct = Number(picked.value) === item.answer;
      form.querySelectorAll('input').forEach(input => { input.disabled = true; });
      submit.hidden = true;
      if (correct) {
        correctCount++;
        onCorrect?.(item);
        feedback.textContent = '答对了，已从错题本移除。';
        feedback.className = 'cet4-wrong-feedback good';
      } else {
        wrongCount++;
        onWrong?.(item);
        feedback.textContent = `正确答案：${String.fromCharCode(65 + item.answer)}. ${item.options[item.answer]}${item.explain ? ' · ' + item.explain : ''}`;
        feedback.className = 'cet4-wrong-feedback bad';
      }
      next.textContent = index + 1 >= queue.length ? '查看本轮结果' : '下一题';
      next.hidden = false;
      next.focus();
    });
    next.addEventListener('click', () => {
      index++;
      if (index >= queue.length) summary(); else render();
      overlay.querySelector('.cet4-wrong-practice-card')?.scrollIntoView({ block: 'start' });
    });
    body.append(form);
    card.append(body);
  }

  overlay.addEventListener('click', event => { if (event.target === overlay) close(); });
  document.addEventListener('keydown', onKey);
  overlay.append(card);
  document.body.append(overlay);
  render();
  overlay.querySelector('.close-button')?.focus();
  return { close };
}
