const normalize = value => String(value ?? '').normalize('NFKC').toLowerCase().trim().replace(/\s+/g,' ');
function thresholds(subject) {
  return [0,1,2,3,4,5,6,8,10,13,subject==='reading'?15:16,18,23,26,30,32,35,37,39];
}
export function objectiveScore(answers, keys, subject) {
  if (keys.length !== 40) throw Error('单科试卷需要 40 道题');
  const correct = keys.map((key,i) => key.split('|').some(option => normalize(option) === normalize(answers[i])));
  const raw = correct.filter(Boolean).length;
  return {raw, correct, band:thresholds(subject).reduce((band,min,i)=>raw>=min?i/2:band,0)};
}
export function rawForBand(subject, band) {
  const t = thresholds(subject);
  const idx = Math.round(band * 2);
  return idx >= 0 && idx < t.length ? t[idx] : null;
}
export function bandGap(score, subject, target = 6) {
  const need = rawForBand(subject, target);
  if (need === null) return null;
  return { target, need, current: score.raw, gap: Math.max(0, need - score.raw), reached: score.raw >= need };
}
export function writingScore(marks){
  if(marks.length!==8 || marks.some(n=>!Number.isInteger(n)||n<0||n>9))return null;
  const weighted=marks.reduce((sum,n,i)=>sum+n*(i<4?1:2),0)/12;
  return Math.round(weighted*2)/2;
}
