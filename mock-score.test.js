import test from 'node:test';import assert from 'node:assert/strict';import {objectiveScore,writingScore,MISSING_ANSWER} from './mock-score.js';
test('Academic raw marks and case-insensitive accepted spellings',()=>{const keys=Array(40).fill('colour|color');for(const [count,subject,band] of [[0,'reading',0],[15,'reading',5],[15,'listening',4.5],[23,'listening',6],[30,'reading',7],[35,'listening',8],[40,'reading',9]])assert.equal(objectiveScore(Array(count).fill(' COLOR '),keys,subject).band,band);});
test('both writing tasks require four marks and task two counts twice',()=>{assert.equal(writingScore([6,6,6,6,9,9,9,9]),8);assert.equal(writingScore([]),null);assert.equal(writingScore([null,6,6,6,6,6,6,6]),null);});

test('缺少答案的题目不计分也不扣分',()=>{
 const keys=Array(40).fill('x');keys[39]=MISSING_ANSWER;
 const allWrong=objectiveScore(Array(40).fill('zzz'),keys,'listening');
 if(allWrong.raw!==0||allWrong.validTotal!==39)throw Error('raw/validTotal 异常');
 const allRight=objectiveScore(Array(40).fill('x'),keys,'listening');
 if(allRight.raw!==39||allRight.scaledRaw!==40)throw Error('折算异常');
 if(allRight.band!==9)throw Error('band 异常');
});
