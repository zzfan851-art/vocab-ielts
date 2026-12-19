// 校验模型评分结果，避免 JSON 缺项/越界时仍扣用户次数。
const WRITING_CRITERIA = ["taskResponse", "coherence", "lexical", "grammar"];
const SPEAKING_CRITERIA = ["fluency", "lexical", "grammar"];

const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);
const isScore = value => typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 9;
const isBand = value => isScore(value) && Number.isInteger(value * 2);
const isText = value => typeof value === "string" && value.trim().length > 0;
const isTextList = value => Array.isArray(value) && value.every(item => typeof item === "string");

function criteriaValid(criteria, keys) {
  if (!isObject(criteria)) return false;
  return keys.every(key => {
    const item = criteria[key];
    return isObject(item) && isScore(item.score) && typeof item.comment === "string" && item.comment.trim().length > 0;
  });
}

export function validateGrade(kind, result) {
  if (!isObject(result)) return { ok: false, reason: "结果不是对象" };
  if (!isBand(result.band)) return { ok: false, reason: "band 不是 0–9 的有效半分" };
  if (!isText(result.summary)) return { ok: false, reason: "缺少 summary" };
  if (!isTextList(result.strengths) || result.strengths.length < 1) return { ok: false, reason: "缺少 strengths" };
  if (!isTextList(result.improvements) || result.improvements.length < 1) return { ok: false, reason: "缺少 improvements" };
  if (kind === "speaking") {
    if (!criteriaValid(result.criteria, SPEAKING_CRITERIA)) return { ok: false, reason: "口语分项不完整或越界" };
    if (!isTextList(result.sampleAnswers) || result.sampleAnswers.length < 1) return { ok: false, reason: "缺少 sampleAnswers" };
    return { ok: true };
  }
  if (!criteriaValid(result.criteria, WRITING_CRITERIA)) return { ok: false, reason: "写作分项不完整或越界" };
  if (!Array.isArray(result.corrections) || result.corrections.length < 1) return { ok: false, reason: "缺少 corrections" };
  if (!result.corrections.every(item => isObject(item) && typeof item.original === "string" && typeof item.revised === "string" && typeof item.reason === "string" && item.original.trim() && item.revised.trim())) {
    return { ok: false, reason: "corrections 字段不完整" };
  }
  return { ok: true };
}
