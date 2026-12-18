import test from 'node:test'
import assert from 'node:assert/strict'
import {sets,assess,split} from './cet6-diagnostic.js'
for(const [m,items] of Object.entries(sets)) test(m+' 摸底分项',()=>{
 assert.equal(items.length,9)
 assert.deepEqual(assess(m,items.map(q=>q[1])).scores,[3,3,3])
 assert.deepEqual(assess(m,[]).scores,[0,0,0])
 for(const n of [15,30,60,90])assert.equal(split(n).reduce((a,b)=>a+b),n)
})
