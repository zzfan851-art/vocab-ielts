// 四级全真模考成绩单（独立模块，保持主流程文件精简）
import { CET4_MOCK_MAX, CET4_MOCK_PASS } from './cet4-mock-score.js';

function node(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined) el.textContent = text;
  return el;
}
function dateText(ts) {
  return ts ? new Date(ts).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
}
function scoreCard(label, value, max) {
  const card = node('article', 'cet4-mock-score-card');
  card.append(node('span', undefined, label), node('strong', undefined, `${value} / ${max}`));
  const track = node('div', 'progress-track');
  const fill = node('div', 'progress-fill');
  fill.style.width = `${Math.min(100, max ? value / max * 100 : 0)}%`;
  track.append(fill); card.append(track);
  return card;
}

export function renderCet4MockResult(body, record, actions = {}) {
  if (!body) return;
  body.replaceChildren();
  const top = node('div', 'cet4-mock-result-top');
  const back = node('button', 'text-button', '← 返回模考首页');
  back.type = 'button';
  back.addEventListener('click', () => actions.onBack?.());
  const redo = node('button', 'secondary-button', '再考一次');
  redo.type = 'button';
  redo.addEventListener('click', () => actions.onRedo?.());
  top.append(back, redo);
  body.append(top);

  const hero = node('article', 'cet4-mock-result-hero');
  hero.append(node('div', 'eyebrow', 'CET-4 MOCK RESULT'));
  hero.append(node('div', 'cet4-mock-result-score', `${record.totalScore || 0} / ${CET4_MOCK_MAX}`));
  hero.append(node('p', undefined, `参考估分 · ${record.passed ? '已达到 425 分参考线' : '距离 425 分还差 ' + Math.max(0, CET4_MOCK_PASS - (record.totalScore || 0)) + ' 分'}`));
  hero.append(node('small', undefined, `用时 ${Math.round((Number(record.elapsedSec) || 0) / 60)} 分钟 · ${dateText(record.completedAt)}`));
  body.append(hero);

  const grid = node('div', 'cet4-mock-result-grid');
  grid.append(
    scoreCard('写作', Number(record.writing?.score) || 0, 106.5),
    scoreCard('听力', Number(record.listening?.scaled) || 0, 248.5),
    scoreCard('阅读', Number(record.reading?.scaled) || 0, 248.5),
    scoreCard('翻译', Number(record.translation?.score) || 0, 106.5)
  );
  body.append(grid);

  const writing = node('article', 'cet4-mock-card');
  writing.append(node('h2', undefined, '写作'), node('p', 'cet4-mock-prompt', record.writing?.prompt || ''));
  writing.append(node('div', 'cet4-mock-answer-text', record.writing?.text || '（未作答）'));
  const wTips = node('div', 'cet4-mock-tips');
  if (record.writing?.analysis?.tips) record.writing.analysis.tips.forEach(tip => wTips.append(node('p', undefined, '• ' + tip)));
  writing.append(node('small', 'cet4-mock-note', `本地文本分析：${record.writing?.words || 0} 词，估分 ${record.writing?.score || 0}/106.5（非官方评分）`), wTips);
  body.append(writing);

  const translation = node('article', 'cet4-mock-card');
  translation.append(node('h2', undefined, '翻译'), node('p', 'cet4-mock-prompt', record.translation?.zh || ''));
  translation.append(node('div', 'cet4-mock-answer-text', record.translation?.text || '（未作答）'));
  const reference = node('details', 'cet4-script');
  reference.append(node('summary', undefined, '查看参考译文'), node('p', undefined, record.translation?.reference || ''));
  translation.append(reference);
  translation.append(node('small', 'cet4-mock-note', `本地词覆盖度 ${record.translation?.coverage || 0}%，估分 ${record.translation?.score || 0}/106.5（非官方评分）`));
  body.append(translation);

  const reviewHead = node('div', 'section-heading');
  reviewHead.append(node('div', undefined, ''));
  reviewHead.firstChild.append(node('div', 'eyebrow', 'OBJECTIVE REVIEW'), node('h2', undefined, '客观题错题'));
  if (record.wrong?.length) body.append(node('p', 'cet4-mock-note', `本次 ${record.wrong.length} 道错题已自动同步到冲刺复盘错题本，答对后会移出。`));
  body.append(reviewHead);
  if (!record.wrong?.length) {
    body.append(node('p', 'empty-state', '听力与阅读客观题全部正确。'));
  } else {
    const list = node('div', 'cet4-mock-wrong-list');
    record.wrong.forEach(item => {
      const details = node('details', 'cet4-mistake');
      const summary = node('summary');
      summary.append(node('strong', undefined, item.q), node('small', undefined, `${item.packTitle || ''} · 第 ${Number(String(item.id).split(':')[1]) + 1} 题`));
      details.append(summary);
      const options = node('div', 'cet4-mistake-options');
      item.options.forEach((option, index) => {
        const row = node('div', 'cet4-mistake-option' + (index === item.answer ? ' correct' : index === item.picked ? ' wrong' : ''));
        row.textContent = `${String.fromCharCode(65 + index)}. ${option}`;
        options.append(row);
      });
      details.append(options);
      if (item.explain) details.append(node('p', 'cet4-mistake-explain', item.explain));
      list.append(details);
    });
    body.append(list);
  }
  const finish = node('div', 'cet4-mock-result-actions');
  const review = node('button', 'secondary-button', `去冲刺复盘复习${record.wrong?.length ? ` ${record.wrong.length} 题` : ''}`);
  review.type = 'button';
  review.addEventListener('click', () => actions.onReview?.());
  const overview = node('button', 'primary-button', '返回模考首页');
  overview.type = 'button';
  overview.addEventListener('click', () => actions.onBack?.());
  finish.append(review, overview);
  body.append(finish);
}
