import assert from 'node:assert/strict';
import test from 'node:test';
import { analyzeWriting, analyzeSpeaking } from './grading.js';

test('analyzeWriting 识别字数不足与指标', () => {
  const short = analyzeWriting('I think this is good.', 2);
  assert.equal(short.words, 5);
  assert.equal(short.lengthOk, false);
  assert.ok(short.tips.some(t => t.includes('字数不足')));
  assert.ok(typeof short.band === 'number');
});

test('analyzeWriting 长文结构指标更高', () => {
  const words = ['transport','education','government','investment','environment','technology','community','health','economy','infrastructure','policy','research','employment','pollution','housing','culture','tourism','agriculture','energy','innovation','improve','support','reduce','fund','protect','expand','monitor','evaluate','design','deliver','promote','balance','coordinate','assess','modernise','accessible','affordable','reliable','efficient','sustainable','significant','essential','beneficial','considerable','effective','practical','reasonable','flexible','creative','confident','resilient','vulnerable','urban','rural','global','local','public','private','scientific','technical','financial','commercial','industrial','medical','cultural','social','environmental','educational','competitive','productive','positive','negative','critical','complex','diverse','dynamic','stable','secure','rapid','gradual','steady','consistent','transparent','accountable','responsible','independent','international','regional','national','historical','traditional','modern','future','digital','physical','mental','natural'];
  const sentences = [];
  for (let i = 0; i < words.length; i += 6) {
    const group = words.slice(i, i + 6);
    sentences.push(`Firstly, ${group[0]} and ${group[1]} matter. However, ${group[2]} requires attention. For example, ${group[3]} improves outcomes. As a result, ${group[4]} becomes stronger. Furthermore, ${group[5]} supports society.`);
  }
  const good = analyzeWriting(sentences.join(' '), 2);
  assert.ok(good.words >= 250, '字数 ' + good.words);
  assert.ok(good.linkers >= 5, '连接词 ' + good.linkers);
  assert.ok(good.band >= 6, 'band ' + good.band + ' unique ' + good.uniqueWords);
});

test('analyzeSpeaking 计算语速并支持自评', () => {
  const result = analyzeSpeaking('hello world this is a test', 30, [6, 6, 5, 7]);
  assert.equal(result.durationSec, 30);
  assert.ok(result.wpm > 0);
  assert.equal(result.band, 6);
});

test('analyzeWriting 支持自定义最低字数（四级 120 词）', () => {
  const text = Array(130).fill('Students should manage their time and plan their study carefully.').join(' ');
  const cet4 = analyzeWriting(text, 2, { minWords: 120 });
  assert.equal(cet4.min, 120);
  assert.equal(cet4.lengthOk, true);
  const ielts = analyzeWriting(text, 2);
  assert.equal(ielts.min, 250);
});
