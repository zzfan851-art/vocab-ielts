// AI 批改结果渲染（写作/口语通用）
const CRITERIA_LABELS = {
  taskResponse: '任务回应', taskCompletion: '任务完成',
  coherence: '连贯与衔接', lexical: '词汇资源', grammar: '语法多样性',
  fluency: '流利度', pronunciation: '发音', lexicalResource: '词汇资源'
};
function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text !== undefined && text !== null) node.textContent = String(text);
  if (cls) node.className = cls;
  return node;
}
export function renderAiResult(container, data, options = {}) {
  if (!container) return;
  container.replaceChildren();
  if (!data) return;
  const card = el('div', undefined, 'grading-card ai-result');
  card.append(el('h4', `AI 批改：Band ${Number(data.band || 0).toFixed(1)}`));
  if (data.criteria && typeof data.criteria === 'object') {
    const table = el('table', undefined, 'analysis-table');
    const head = el('tr');
    ['评分项', '分数', '点评'].forEach(t => head.append(el('th', t)));
    table.append(head);
    for (const [key, value] of Object.entries(data.criteria)) {
      if (!value || typeof value !== 'object') continue;
      const row = el('tr');
      row.append(
        el('td', CRITERIA_LABELS[key] || key),
        el('td', Number(value.score ?? value.band ?? 0).toFixed(1)),
        el('td', String(value.comment || ''))
      );
      table.append(row);
    }
    card.append(table);
  }
  const sections = [
    ['优点', data.strengths],
    ['改进建议', data.improvements],
    ['参考表达', data.sampleAnswers]
  ];
  for (const [title, list] of sections) {
    if (!Array.isArray(list) || !list.length) continue;
    card.append(el('strong', title));
    list.forEach(item => card.append(el('p', '• ' + item)));
  }
  const corrections = Array.isArray(data.corrections) ? data.corrections : Array.isArray(data.rewrites) ? data.rewrites : [];
  if (corrections.length) {
    card.append(el('strong', '逐句纠错'));
    corrections.forEach((item, index) => {
      const row = el('div', undefined, 'ai-correction');
      row.append(el('span', `${index + 1}. 原句：${item.original || ''}`));
      row.append(el('span', '修改：' + (item.revised || '')));
      if (item.reason) row.append(el('small', '原因：' + item.reason));
      card.append(row);
    });
    const essay = String(options.essay || '');
    if (essay) {
      card.append(el('strong', '原文对照（高亮待修改句子）'));
      const preview = el('p', undefined, 'ai-essay-preview');
      let rest = essay;
      for (const item of corrections) {
        const original = String(item.original || '').trim();
        if (!original) continue;
        const index = rest.indexOf(original);
        if (index < 0) continue;
        preview.append(document.createTextNode(rest.slice(0, index)));
        const mark = el('mark', original);
        mark.title = item.revised ? '建议：' + item.revised : '';
        preview.append(mark);
        rest = rest.slice(index + original.length);
      }
      preview.append(document.createTextNode(rest));
      card.append(preview);
    }
  }
  if (data.summary) card.append(el('p', String(data.summary)));
  const meta = [];
  if (data.remaining !== undefined) meta.push(`今日剩余 AI 批改次数：${data.remaining}`);
  meta.push('AI 评分仅供参考，以官方评分标准为准。');
  card.append(el('small', meta.join(' · ')));
  container.append(card);
}
