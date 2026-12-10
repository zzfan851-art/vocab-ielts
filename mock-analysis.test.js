import assert from "node:assert/strict";
import test from "node:test";
import { analyzeAttempt, classifyQuestion, buildStudyPlan, writingFeedback } from "./mock-analysis.js";

test("classifyQuestion 识别题型", () => {
  assert.equal(classifyQuestion({ subject: "listening", prompt: "Course booked", key: "pottery" }), "blank");
  assert.equal(classifyQuestion({ subject: "reading", prompt: "Artists in the tradition...", key: "TRUE" }), "tfng");
  assert.equal(classifyQuestion({ subject: "reading", prompt: "What does the writer suggest?", key: "B" }), "mcq");
  assert.equal(classifyQuestion({ subject: "reading", prompt: "a description of a building", key: "F" }), "matching");
  assert.equal(classifyQuestion({ subject: "reading", prompt: "Margaret's artworks", key: "symbols" }), "blank");
});

test("analyzeAttempt 给出错因与定位", () => {
  const parts = [{
    title: "Part 1",
    script: "The class is on Friday in the studio. Bring an apron to protect your clothes.",
    prompts: ["New class day", "Item to bring", "Deposit"],
    keys: ["Friday", "apron", "20"]
  }];
  const analysis = analyzeAttempt({ subject: "listening", parts, answers: ["Fryday", "", "200"], keys: ["Friday", "apron", "20"], played: [0] });
  assert.equal(analysis.wrong.length, 3);
  const [first, second, third] = analysis.wrong;
  assert.match(first.reason, /拼写|单复数|词形/);
  assert.match(second.reason, /未作答/);
  assert.match(third.reason, /拼写|单复数|词形/);
  assert.ok(first.evidence.includes("Friday"));
  assert.equal(analysis.byType[0].type, "blank");
});

test("buildStudyPlan 针对拼写与未作答题给出建议", () => {
  const analysis = { total: 5, wrong: [
    { reason: "拼写 / 单复数 / 词形错误" },
    { reason: "拼写 / 单复数 / 词形错误" },
    { reason: "未作答（时间不够或没听到）" },
    { reason: "未作答（时间不够或没听到）" },
    { reason: "未作答（时间不够或没听到）" }
  ], weak: [{ type: "blank", label: "填空题 / 记笔记", advice: "x", wrong: 5, total: 5, rate: 100 }] };
  const plan = buildStudyPlan({ subject: "listening", analysis });
  assert.ok(plan.some(p => /拼写/.test(p.title)));
  assert.ok(plan.some(p => /时间/.test(p.title)));
});

test("writingFeedback 检查最低字数", () => {
  const fb = writingFeedback(["word ".repeat(120), "word ".repeat(260)]);
  assert.equal(fb[0].enough, false);
  assert.equal(fb[1].enough, true);
  assert.ok(fb[0].tips[0].includes("字数不足"));
});
