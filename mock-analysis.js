// 模考错题分析：题型分类、错因判断、原文定位、改进建议
export function normalize(value) {
  return String(value ?? '').normalize('NFKC').toLowerCase().trim().replace(/\s+/g, ' ');
}
function editDistance(a, b) {
  a = String(a); b = String(b);
  if (Math.abs(a.length - b.length) > 3) return 99;
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return dp[a.length][b.length];
}

export const TYPE_INFO = {
  blank: { label: '填空题 / 记笔记', advice: '先读题预判词性，听/读时抓关键词和同义替换；填空注意单复数、拼写和字数限制。' },
  tfng: { label: '判断题（T/F/NG）', advice: '先定位题干关键词，再对照原文：同义=TRUE，矛盾=FALSE，找不到依据=NOT GIVEN，不要靠常识判断。' },
  mcq: { label: '单选题', advice: '先读题干再定位原文句，重点识别干扰项：原文没说的、偷换主体、绝对化表述。' },
  matching: { label: '匹配题', advice: '先看题目关键词，回原文扫读段落主题句；匹配题不要求读懂全文，要求快速定位同义表达。' },
  completion: { label: '摘要/表格填空', advice: '先判断空格词性，再回原文找对应句；注意字数限制和同义替换。' }
};

export function classifyQuestion({ subject, prompt = '', key = '' }) {
  const k = String(key).trim();
  if (subject === 'listening') return 'blank';
  if (/^(TRUE|FALSE|NOT GIVEN|YES|NO)$/i.test(k)) return 'tfng';
  if (/^[A-H]$/.test(k)) {
    return /^(what|which|why|who|how|when|where)\b/i.test(prompt) ? 'mcq' : 'matching';
  }
  if (/^\d+$/.test(k) || /^[A-Za-z][A-Za-z' -]*$/.test(k)) {
    return /summary|table|notes|complete/i.test(prompt) ? 'completion' : 'blank';
  }
  return 'blank';
}

function findEvidence(text, key) {
  const source = String(text || '');
  const k = String(key || '').trim();
  if (!source || !k) return '';
  const candidates = [k];
  if (/s$/i.test(k)) candidates.push(k.slice(0, -1));
  for (const word of candidates) {
    const idx = source.toLowerCase().indexOf(word.toLowerCase());
    if (idx >= 0) {
      const start = Math.max(0, source.lastIndexOf('. ', idx) + 2);
      let end = source.indexOf('. ', idx + word.length);
      if (end < 0) end = Math.min(source.length, idx + word.length + 120);
      return source.slice(start, end + 1).replace(/\s+/g, ' ').trim().slice(0, 220);
    }
  }
  return '';
}

export function analyzeAttempt({ subject, parts, answers, keys, played = [] }) {
  const results = [];
  const stats = {};
  let offset = 0;
  parts.forEach((part, partIndex) => {
    const partKeys = part.keys || [];
    const partPlayed = subject !== 'listening' || played.includes(partIndex);
    partKeys.forEach((key, i) => {
      const index = offset + i;
      const answer = answers[index] ?? '';
      const prompt = (part.prompts || [])[i] || '';
      const type = classifyQuestion({ subject, prompt, key });
      const correct = key.split('|').some(opt => normalize(opt) === normalize(answer));
      const info = { index: index + 1, part: partIndex, prompt, answer: String(answer), key, correct, type };
      if (!correct) {
        const normAnswer = normalize(answer);
        const normKey = normalize(key.split('|')[0]);
        if (!normAnswer) info.reason = subject === 'listening' ? '未作答（时间不够或没听到）' : '未作答（时间不够或没定位到答案）';
        else if (normAnswer === normKey) info.reason = '大小写 / 格式差异';
        else if (type === 'tfng') info.reason = '判断题依据定位错误（T/F/NG 混淆）';
        else if (type === 'mcq' || type === 'matching') info.reason = '定位或同义替换错误，被干扰项误导';
        else if (subject === 'listening' && !partPlayed) info.reason = '该段音频未播放';
        else if (editDistance(normAnswer, normKey) <= 2 || (normAnswer.length >= 3 && normKey.includes(normAnswer)) || (normKey.length >= 3 && normAnswer.includes(normKey))) info.reason = '拼写 / 单复数 / 词形错误';
        else info.reason = subject === 'listening' ? '没听到关键词，或同义替换没反应过来' : '定位错误，或同义替换未识别';
        info.evidence = findEvidence(part.script || part.evidenceText || part.text || '', key.split('|')[0]);
      }
      stats[type] = stats[type] || { total: 0, wrong: 0 };
      stats[type].total++;
      if (!correct) stats[type].wrong++;
      results.push(info);
    });
    offset += partKeys.length;
  });
  const wrong = results.filter(r => !r.correct);
  const byType = Object.entries(stats).map(([type, v]) => ({
    type,
    label: TYPE_INFO[type]?.label || type,
    advice: TYPE_INFO[type]?.advice || '',
    ...v,
    rate: v.total ? Math.round((v.wrong / v.total) * 100) : 0
  })).sort((a, b) => b.wrong - a.wrong || b.rate - a.rate);
  const weak = byType.filter(t => t.wrong > 0).slice(0, 3);
  return { total: results.length, wrong, results, byType, weak };
}

export function buildStudyPlan({ subject, analysis }) {
  const plans = [];
  analysis.weak.forEach(t => {
    plans.push({
      title: `补「${t.label}」：本次 ${t.wrong}/${t.total} 错`,
      detail: t.advice,
      action: t.type
    });
  });
  if (analysis.wrong.length === 0) return [{ title: '本次全对，保持节奏', detail: '可以尝试提高语速或缩短做题时间，模拟考场压力。', action: 'retry' }];
  const spell = analysis.wrong.filter(w => /拼写/.test(w.reason || '')).length;
  const notPlayed = analysis.wrong.filter(w => /未播放/.test(w.reason || '')).length;
  const blank = analysis.wrong.filter(w => /未作答/.test(w.reason || '')).length;
  if (spell >= 2) plans.push({ title: '拼写 / 单复数专项', detail: '把本次拼错的答案词加入词本，重点过一遍单复数和拼写规则。', action: 'words' });
  if (notPlayed > 0) plans.push({ title: '有音频段没有播放', detail: '下次先完整播完四段，再作答；考试中没听到不要纠结，先保住后面的题。', action: 'retry' });
  if (blank >= 3) plans.push({ title: '时间分配偏紧', detail: '先把有把握的题做完，难题标记后跳过；阅读题先读题再定位，不要逐句翻译。', action: 'retry' });
  return plans;
}

export function writingFeedback(tasks) {
  const out = [];
  tasks.forEach((text, i) => {
    const words = String(text || '').trim().split(/\s+/).filter(Boolean).length;
    const min = i === 0 ? 150 : 250;
    out.push({
      task: i + 1,
      words,
      min,
      enough: words >= min,
      tips: words < min
        ? [`字数不足（${words}/${min}）：Task ${i + 1} 少于最低字数会直接扣分，先保证结构完整再扩写。`]
        : ['字数达标。下一步对照四项评分标准自查：任务回应、连贯衔接、词汇、语法。']
    });
  });
  return out;
}
