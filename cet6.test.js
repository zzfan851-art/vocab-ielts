import test from 'node:test'
import assert from 'node:assert/strict'
import {sets,assess,split} from './cet6-diagnostic.js'
for(const [m,items] of Object.entries(sets)) test(m+' 摸底分项',()=>{
 assert.equal(items.length,9)
 assert.deepEqual(assess(m,items.map(q=>q[1])).scores,[3,3,3])
 assert.deepEqual(assess(m,[]).scores,[0,0,0])
 for(const n of [15,30,60,90])assert.equal(split(n).reduce((a,b)=>a+b),n)
})

import {bridgeItems} from "./cet6-diagnostic.js";
test("bridge samples mastered words, prioritizes misses and leaves CET4 records intact",()=>{
 const words=["a","b","c"].map(word=>({word,translation:"test "+word}));
 const records={a:{status:"learning"},b:{status:"mastered"},c:{status:"mastered"}};
 const before=JSON.stringify(records);
 assert.deepEqual(bridgeItems(words,records,["c"],1),[words[2]]);
 assert.equal(bridgeItems(words,records).length,2);
 assert.deepEqual(bridgeItems(words,{}),[]);
 assert.equal(JSON.stringify(records),before);
});
