import test from "node:test";
import assert from "node:assert/strict";
import { localDateKey, normalizeAnswer, isAnswerCorrect, calculateNextReview, isDateDue, mergeTimestampedItems } from "./learning-engine.js";

test("localDateKey uses local calendar date with stable zero padding", () => {
  assert.equal(localDateKey(new Date(2026, 0, 5, 23, 59)), "2026-01-05");
});

test("answer normalization handles case, whitespace and Unicode punctuation", () => {
  assert.equal(normalizeAnswer("  WELL‑BEING  "), "well-being");
  assert.equal(normalizeAnswer("Children’s   education"), "children's education");
});

test("first successful review schedules one day", () => {
  const now = new Date("2026-12-06T10:00:00.000Z");
  const next = calculateNextReview({ seen: 0, repetitions: 0, ease: 2.5 }, "good", now);
  assert.equal(next.intervalDays, 1);
  assert.equal(next.repetitions, 1);
  assert.equal(next.dueAt, "2026-12-07T10:00:00.000Z");
});

test("second successful review schedules three days", () => {
  const now = new Date("2026-12-06T10:00:00.000Z");
  const next = calculateNextReview({ seen: 1, repetitions: 1, intervalDays: 1, ease: 2.55 }, "good", now);
  assert.equal(next.intervalDays, 3);
  assert.equal(next.repetitions, 2);
});

test("again schedules a short relearning interval and resets repetitions", () => {
  const now = new Date("2026-12-06T10:00:00.000Z");
  const next = calculateNextReview({ seen: 4, repetitions: 3, intervalDays: 8, ease: 2.5 }, "again", now);
  assert.equal(next.intervalDays, 0);
  assert.equal(next.repetitions, 0);
  assert.equal(next.dueAt, "2026-12-06T10:10:00.000Z");
});

test("invalid due dates are not treated as due", () => {
  assert.equal(isDateDue("not-a-date", new Date()), false);
  assert.equal(isDateDue(null, new Date()), false);
});

test("timestamped custom words resolve to latest edit and respect tombstones", () => {
  const merged = mergeTimestampedItems(
    [{ id: "a", word: "old", updatedAt: "2026-01-01T00:00:00Z" }],
    [{ id: "a", word: "new", updatedAt: "2026-02-01T00:00:00Z" }, { id: "b", word: "keep", updatedAt: "2026-01-01T00:00:00Z" }],
    { b: "2026-03-01T00:00:00Z" }
  );
  assert.deepEqual(merged, [{ id: "a", word: "new", updatedAt: "2026-02-01T00:00:00Z" }]);
});

test("answer checking accepts case and Unicode punctuation variants", () => {
  assert.equal(isAnswerCorrect("well-being", " WELL‑BEING "), true);
  assert.equal(isAnswerCorrect("sustainable", "sustainability"), false);
});

test("long-term successful recall eventually reaches mastered status", () => {
  const now = new Date("2026-12-06T10:00:00.000Z");
  const next = calculateNextReview({ seen: 5, repetitions: 5, intervalDays: 21, ease: 2.7 }, "good", now);
  assert.equal(next.intervalDays, 57);
  assert.equal(next.status, "mastered");
});

import {quizWord,scheduleMiss} from "./learning-engine.js";
test("misses shorten the review interval without clearing favorites or mode history",()=>{
  const previous={status:"mastered",saved:true,repetitions:6,intervalDays:20,modes:{typing:true}};
  const now=new Date("2026-12-18T01:00:00Z");
  const next=scheduleMiss(previous,now);
  assert.equal(next.status,"learning");
  assert.equal(next.repetitions,0);
  assert.equal(Date.parse(next.dueAt)-now.getTime(),600000);
  assert.equal(next.progressAt,now.toISOString());
  assert.equal(next.saved,true);
  assert.deepEqual(next.modes,previous.modes);
  assert.equal(previous.repetitions,6);
});
test("legacy quiz mapping skips unloaded, ambiguous and deleted words",()=>{
  const q={word:"light",meaning:"光"};
  const word={id:"a",...q};
  const other={id:"b",...q};
  assert.equal(quizWord(q,[word],false),undefined);
  assert.equal(quizWord(q,[word,other],true),undefined);
  assert.equal(quizWord(q,[word],true),word);
  assert.equal(quizWord(word,[other],true),undefined);
  assert.equal(quizWord(word,[other,word],true),word);
});
