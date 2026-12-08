import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("./vocabulary-catalog.json", import.meta.url), "utf8");
const catalog = JSON.parse(source);

test("catalog contains the declared number of unique terms", () => {
  assert.equal(catalog.words.length, catalog.count);
  const keys = catalog.words.map(item => item.word.toLocaleLowerCase("en"));
  assert.equal(new Set(keys).size, keys.length);
});

test("every catalog item has a meaning, category, difficulty and example", () => {
  for (const item of catalog.words) {
    assert.ok(item.word && item.word.trim(), `missing word: ${item.id}`);
    assert.ok(item.meaning && item.meaning.trim(), `missing meaning: ${item.word}`);
    assert.ok(["environment","education","society","technology","health","economy"].includes(item.category), `bad category: ${item.word}`);
    assert.ok(["beginner","intermediate","advanced"].includes(item.difficulty), `bad difficulty: ${item.word}`);
    assert.ok(item.example && item.example.trim(), `missing example: ${item.word}`);
  }
});

test("enriched additions include collocations and synonym support", () => {
  const enriched = catalog.words.filter(item => item.synonyms || item.collocations);
  assert.ok(enriched.length >= 90);
});
