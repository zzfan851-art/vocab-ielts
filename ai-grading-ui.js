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
export function renderAiResult(container, data) {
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
  if (Array.isArray(data.rewrites) && data.rewrites.length) {
    card.append(el('strong', '改写示例'));
    data.rewrites.forEach(item => {
      card.append(el('p', '原文：' + (item.original || '')));
      card.append(el('p', '改写：' + (item.revised || '')));
      if (item.reason) card.append(el('p', '原因：' + item.reason));
    });
  }
  if (data.summary) card.append(el('p', String(data.summary)));
  const meta = [];
  if (data.remaining !== undefined) meta.push(`今日剩余 AI 批改次数：${data.remaining}`);
  meta.push('AI 评分仅供参考，以官方评分标准为准。');
  card.append(el('small', meta.join(' · ')));
  container.append(card);
}
