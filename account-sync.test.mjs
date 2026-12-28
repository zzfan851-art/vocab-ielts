import test from 'node:test'
import assert from 'node:assert/strict'
import {syncState} from './account-sync.js'

function concurrentClient(initial){
 let row=structuredClone(initial),firstReads=0,releaseReads
 const gate=new Promise(resolve=>{releaseReads=resolve})
 return {
  snapshot:()=>structuredClone(row),
  from(){
   const q={kind:'select',filters:[],payload:null,base:null}
   q.select=()=>q
   q.eq=(key,value)=>{q.filters.push([key,value]);return q}
   q.setHeader=(_key,value)=>{q.base=value;return q}
   q.update=value=>{q.kind='update';q.payload=value;return q}
   q.insert=value=>{q.kind='insert';q.payload=value;return q}
   q.maybeSingle=async()=>{
    if(q.kind==='select'){
     const seen=structuredClone(row)
     firstReads++
     if(firstReads===2)releaseReads()
     if(firstReads<=2)await gate
     return {data:seen,error:null}
    }
    if(q.kind==='insert'){
     if(row)return {data:null,error:{code:'23505'}}
     row=structuredClone(q.payload);return {data:{user_id:row.user_id},error:null}
    }
    const expected=q.filters.find(([k])=>k==='updated_at')?.[1]
    if(!row||row.updated_at!==expected)return {data:null,error:{code:'40001'}}
    row={...row,...structuredClone(q.payload)}
    return {data:{user_id:row.user_id},error:null}
   }
   return q
  }
 }
}

test('two devices editing different notes concurrently retry and preserve both writes',async()=>{
 const client=concurrentClient({user_id:'u1',payload:{studio:{notes:{},days:{}}},updated_at:'2026-12-28T00:00:00.000Z'})
 const active=()=>true
 const edit=(key,text)=>syncState(client,'u1',active,remote=>{
  const next=structuredClone(remote)
  next.studio.notes[key]={text,at:100,device:key}
  return next
 })
 await Promise.all([edit('ieltsnote00','phone'),edit('ieltsnote01','desktop')])
 const saved=client.snapshot().payload.studio.notes
 assert.equal(saved.ieltsnote00.text,'phone')
 assert.equal(saved.ieltsnote01.text,'desktop')
})

test('stale cloud row cannot silently overwrite a newer version',async()=>{
 const client=concurrentClient({user_id:'u1',payload:{studio:{notes:{},days:{}}},updated_at:'2026-12-28T00:00:00.000Z'})
 const active=()=>true
 const writes=await Promise.all([
  syncState(client,'u1',active,r=>({...r,studio:{notes:{...r.studio.notes,a:{text:'a',at:1,device:'a'}},days:{}}})),
  syncState(client,'u1',active,r=>({...r,studio:{notes:{...r.studio.notes,b:{text:'b',at:1,device:'b'}},days:{}}}))
 ])
 assert.equal(client.snapshot().payload.studio.notes.a.text,'a')
 assert.equal(client.snapshot().payload.studio.notes.b.text,'b')
 assert.equal(writes.length,2)
})
