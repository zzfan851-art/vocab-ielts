// 本地智能评分（写作/口语）：不依赖外部服务，给出量化指标、估分区间和改进建议。
const LINKERS = ['however','moreover','furthermore','therefore','although','whereas','in addition','for example','for instance','on the other hand','as a result','consequently','in conclusion','firstly','secondly','finally','nevertheless','while','because','since'];
const STOP = new Set(['the','a','an','and','or','but','of','to','in','on','at','for','with','is','are','was','were','be','been','it','its','this','that','these','those','as','by','from','not','no','if','than','then','there','their','they','them','we','our','you','your','he','she','his','her','i','my','me','so','do','does','did','have','has','had','will','would','can','could','should','may','might','must','about','into','over','after','before','between','under','during','more','most','very','also','such','some','any','all','one','two','first','second','third','new','many','much','other','only','just','up','down','out','off','again','once']);
function tokenize(text) {
  return String(text || '').toLowerCase().match(/[a-z']+/g) || [];
}
export function analyzeWriting(text, task = 2, options = {}) {
  const source = String(text || '').trim();
  const words = source ? source.split(/\s+/).filter(Boolean).length : 0;
  const sentences = source.split(/[.!?]+/).map(s => s.trim()).filter(s => s.length > 3);
  const tokens = tokenize(source);
  const content = tokens.filter(w => w.length >= 3 && !STOP.has(w));
  const unique = new Set(content);
  const linkers = LINKERS.filter(l => source.toLowerCase().includes(l));
  const avgSentence = sentences.length ? Math.round(words / sentences.length * 10) / 10 : 0;
  const lexicalDiversity = content.length ? Math.round(unique.size / content.length * 100) : 0;
  const min = Number(options?.minWords) > 0 ? Number(options.minWords) : (task === 1 ? 150 : 250);
  const lengthOk = words >= min;
  let band = 4;
  if (words >= min * 0.8) band = 5;
  if (words >= min && sentences.length >= 6) band = 5.5;
  if (words >= min * 1.1 && unique.size >= 70 && linkers.length >= 3) band = 6;
  if (words >= min * 1.2 && unique.size >= 90 && linkers.length >= 5 && avgSentence >= 10) band = 6.5;
  if (words >= min * 1.3 && unique.size >= 110 && linkers.length >= 7 && lexicalDiversity >= 45) band = 7;
  const tips = [];
  if (!lengthOk) tips.push(`字数不足（${words}/${min}）：少于最低字数会直接扣分，先保证写满再优化表达。`);
  if (sentences.length < 6) tips.push('句子数量偏少：尝试把观点拆成「主题句 + 解释 + 例子」三层。');
  if (linkers.length < 3) tips.push('连接词偏少（however / for example / as a result 等）：逻辑衔接是 6 分以上的关键。');
  if (unique.size < 70) tips.push('词汇重复度高：适当使用同义替换，避免反复用同一个动词/名词。');
  if (avgSentence > 0 && avgSentence < 9) tips.push('句子偏短：可以加入定语从句、让步状语等结构提升语法分。');
  if (avgSentence > 30) tips.push('句子偏长：注意断句，避免长句中出现语法错误。');
  if (!tips.length) tips.push('整体达标：下一步对照四项评分标准，检查是否有跑题或观点展开不足。');
  return {
    words, min, lengthOk, sentences: sentences.length, avgSentence,
    lexicalDiversity, uniqueWords: unique.size, linkers: linkers.length,
    band: Math.round(band * 2) / 2, tips,
    note: '本结果为本地文本分析估算，非官方评分；接入 AI 批改需配置外部服务。'
  };
}
export function analyzeSpeaking(transcript, durationSec, selfMarks) {
  const words = String(transcript || '').trim().split(/\s+/).filter(Boolean).length;
  const seconds = Math.max(1, Number(durationSec) || 0);
  const wpm = words ? Math.round(words / (seconds / 60)) : 0;
  const tips = [];
  if (!words) tips.push('没有识别到文字：可回放录音按标准自评，或使用支持语音识别的浏览器。');
  else {
    if (wpm && wpm < 90) tips.push('语速偏慢（约 ' + wpm + ' 词/分）：可适当提高到 110–150 词/分。');
    if (wpm > 190) tips.push('语速偏快（约 ' + wpm + ' 词/分）：注意停顿与清晰度。');
    if (words < 80) tips.push('内容量偏少：Part 2 建议说满 1.5–2 分钟。');
    tips.push('自评时重点关注：是否有长时间停顿、是否多次自我纠正、是否用满 2 分钟。');
  }
  let band = null;
  if (Array.isArray(selfMarks) && selfMarks.length === 4 && selfMarks.every(n => Number.isFinite(Number(n)))) {
    band = Math.round(selfMarks.reduce((a, b) => a + Number(b), 0) / 4 * 2) / 2;
  }
  return { words, durationSec: seconds, wpm, band, tips, note: '口语评分为自评 + 录音指标，AI 评分需配置外部服务。' };
}
