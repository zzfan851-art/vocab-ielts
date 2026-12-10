export const MISSING_ANSWER='__MISSING__';
const normalize = value => String(value ?? '').normalize('NFKC').toLowerCase().trim().replace(/\s+/g,' ');
// 官方 Academic 换算表（40 题制）
function thresholds(subject) {
  return subject === 'reading'
    ? [0,1,2,3,4,5,6,8,10,13,15,19,23,27,30,33,35,37,39]
    : [0,1,2,3,4,5,6,8,10,13,16,20,23,27,30,33,35,37,39];
}
export function objectiveScore(answers, keys, subject) {
  const total = keys.length;
  if (!total) throw Error('试卷没有答案');
  const valid = keys.map((key,i)=>({key,i})).filter(item=>item.key!==MISSING_ANSWER);
  const validTotal = valid.length;
  if (!validTotal) throw Error('试卷没有可用答案');
  const correct = keys.map((key,i) => key === MISSING_ANSWER ? false : String(key ?? '').split('|').some(option => normalize(option) === normalize(answers[i])));
  const raw = correct.filter(Boolean).length;
  const scaledRaw = validTotal === 40 ? raw : Math.round(raw * 40 / validTotal);
  const band = thresholds(subject).reduce((band,min,i)=>scaledRaw>=min?i/2:band,0);
  return {raw, correct, band, total, validTotal, missing: total - validTotal, scaledRaw, scaled: validTotal !== 40};
}
export function rawForBand(subject, band) {
  const t = thresholds(subject);
  const idx = Math.round(band * 2);
  return idx >= 0 && idx < t.length ? t[idx] : null;
}
export function bandGap(score, subject, target = 6) {
  const need40 = rawForBand(subject, target);
  if (need40 === null) return null;
  const total = score.validTotal ?? score.total ?? 40;
  const need = Math.round(need40 * total / 40);
  const currentScaled = score.scaledRaw ?? score.raw;
  return { target, need, current: score.raw, gap: Math.max(0, need - score.raw), reached: currentScaled >= need40 };
}
export function writingScore(marks){
  if(marks.length!==8 || marks.some(n=>!Number.isInteger(n)||n<0||n>9))return null;
  const weighted=marks.reduce((sum,n,i)=>sum+n*(i<4?1:2),0)/12;
  return Math.round(weighted*2)/2;
}
