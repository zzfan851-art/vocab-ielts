import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';

const manifest=JSON.parse(readFileSync('public/cet6/manifest.json','utf8'));
const rows=JSON.parse(readFileSync('public/cet6/words.json','utf8'));
test('CET6 library has the licensed source set and usable fields',()=>{
  assert.equal(manifest.name,'六级词汇资料库');
  assert.equal(manifest.counts.total,rows.length);
  assert.ok(rows.length>=5500,'expected CET6 word list');
  assert.ok(manifest.counts.withPhonetic>5000);
  assert.ok(manifest.counts.withTranslation===rows.length);
  for(const row of rows.slice(0,50)){
    assert.equal(row.length,8);
    assert.ok(row[0]&&row[2]);
    assert.ok(Number.isInteger(row[4])&&Number.isInteger(row[5])&&Number.isInteger(row[6]));
  }
  for(const file of ['kylebing-english-vocabulary-LICENSE.txt','collins-vocabulary-LICENSE.txt'])
    assert.ok(existsSync('public/cet6/licenses/'+file),file);
  assert.ok(manifest.sources.some(x=>x.name.includes('KyleBing')));
  assert.ok(manifest.sources.some(x=>x.name.includes('collins')));
});
