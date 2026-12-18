// CET-4 全真模考：纯数据/估分逻辑（供页面与测试复用）
import { analyzeWriting } from './grading.js';

export const CET4_MOCK_DURATION = 125 * 60;
export const CET4_MOCK_MAX = 710;
export const CET4_MOCK_PASS = 425;

const STOP = new Set(['the','a','an','and','or','but','of','to','in','on','at','for','with','is','are','was','were','be','been','it','its','this','that','these','those','as','by','from','not','no','if','than','then','there','their','they','them','we','our','you','your','he','she','his','her','i','my','me','so','do','does','did','have','has','had','will','would','can','could','should','may','might','must','about','into','over','after','before','between','under','during','more','most','very','also','such','some','any','all','one','two']);
const tokens = text => String(text || '').toLowerCase().match(/[a-z']+/g) || [];
const content = text => tokens(text).filter(w => w.length >= 3 && !STOP.has(w));

export function cet4MockTextStats(text) {
  const source = String(text || '').trim();
  return {
    text: source,
    words: source ? source.split(/\s+/).filter(Boolean).length : 0
  };
}

export function estimateCet4Translation(text, reference) {
  const stats = cet4MockTextStats(text);
  const referenceWords = [...new Set(content(reference))];
  const studentWords = new Set(content(text));
  const hit = referenceWords.filter(word => studentWords.has(word)).length;
  const coverage = referenceWords.length ? hit / referenceWords.length : 0;
  if (!stats.words) return { ...stats, coverage: 0, score: 0 };
  const lengthFactor = stats.words >= 100 ? 0.12 : stats.words >= 70 ? 0.07 : stats.words >= 40 ? 0.03 : 0;
  const ratio = Math.min(1, 0.25 + coverage * 0.65 + lengthFactor);
  return { ...stats, coverage: Math.round(coverage * 100), score: Math.round(ratio * 106.5 * 10) / 10 };
}

export function estimateCet4Writing(text, minWords = 120) {
  const stats = cet4MockTextStats(text);
  if (!stats.words) return { ...stats, band: 0, score: 0, analysis: null };
  const analysis = analyzeWriting(text, 1, { minWords });
  const score = Math.round(Math.min(106.5, (analysis.band / 7) * 106.5) * 10) / 10;
  return { ...stats, band: analysis.band, score, analysis };
}

function answerFor(answers, item, index) {
  if (!answers || typeof answers !== 'object') return null;
  const raw = answers[`${item.id}:${index}`];
  if (raw === undefined || raw === null || raw === '') return null;
  const value = Number(raw);
  return Number.isInteger(value) ? value : null;
}

function scoreObjective(items, answers, kind, completedAt) {
  let score = 0;
  let total = 0;
  const wrong = [];
  for (const item of items || []) {
    for (const [index, q] of (item.questions || []).entries()) {
      total++;
      const picked = answerFor(answers, item, index);
      if (picked === q.answer) { score++; continue; }
      wrong.push({
        id: `${item.id}:${index}`, packId: item.id, packTitle: item.title,
        kind, q: q.q, options: q.options, answer: q.answer, picked, explain: q.explain || '', at: completedAt
      });
    }
  }
  return { score, total, scaled: total ? Math.round((score / total) * 248.5 * 10) / 10 : 0, wrong };
}

// Old drafts have no deadline. Adopt their saved balance on first resume.
export function remainingSeconds(draft, now=Date.now()) {
  const balance=Math.max(0,Math.min(CET4_MOCK_DURATION,Number(draft.remainingSec)||0));
  if(!Number.isFinite(draft.deadline))return balance;
  return Math.max(0,Math.min(balance,Math.ceil((draft.deadline-now)/1000)));
}

export function createCet4MockDraft(pack, serial = 0, id = '') {
  const writing = Array.isArray(pack?.writing) ? pack.writing : [];
  const translation = Array.isArray(pack?.translation) ? pack.translation : [];
  return {
    id: id || `cet4-mock-${Date.now()}`,
    startedAt: Date.now(),
    updatedAt: Date.now(),
    remainingSec: CET4_MOCK_DURATION,
    deadline: Date.now()+CET4_MOCK_DURATION*1000,
    writingId: writing.length ? writing[serial % writing.length].id : '',
    translationId: translation.length ? translation[serial % translation.length].id : '',
    writingText: '',
    translationText: '',
    answers: {},
    flags: {},
    section: 0
  };
}

export function buildCet4MockRecord({ draft, pack, completedAt = Date.now(), id = '' }) {
  if (!draft || !pack) throw new Error('缺少模考数据');
  const writingItem = (pack.writing || []).find(item => item.id === draft.writingId) || (pack.writing || [])[0] || {};
  const translationItem = (pack.translation || []).find(item => item.id === draft.translationId) || (pack.translation || [])[0] || {};
  const listening = scoreObjective(pack.listening || [], draft.answers, 'listening', completedAt);
  const reading = scoreObjective(pack.reading || [], draft.answers, 'reading', completedAt);
  const writingText = String(draft.writingText || '');
  const translationText = String(draft.translationText || '');
  const writing = { ...writingItem, ...estimateCet4Writing(writingText, Number(writingItem.words) || 120), text: writingText.slice(0, 6000) };
  const translation = { ...translationItem, ...estimateCet4Translation(translationText, translationItem.reference), text: translationText.slice(0, 6000) };
  const totalScore = Math.round((writing.score + translation.score + listening.scaled + reading.scaled) * 10) / 10;
  const elapsedSec = Math.max(0, CET4_MOCK_DURATION - Math.max(0, Number(draft.remainingSec) || 0));
  const recordId = id || draft.id || `cet4-mock-${completedAt}`;
  return {
    id: recordId,
    startedAt: draft.startedAt || completedAt,
    completedAt,
    elapsedSec,
    writing,
    translation,
    listening: { score: listening.score, total: listening.total, scaled: listening.scaled },
    reading: { score: reading.score, total: reading.total, scaled: reading.scaled },
    answers: { ...(draft.answers || {}) },
    flags: { ...(draft.flags || {}) },
    wrong: [...listening.wrong, ...reading.wrong].map(item => ({ ...item, source: 'mock', mockId: recordId })),
    totalScore,
    maxScore: CET4_MOCK_MAX,
    passed: totalScore >= CET4_MOCK_PASS
  };
}
