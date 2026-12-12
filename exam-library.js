import { hasOwn } from './compat.js';
export const skills = {listening:'听力', speaking:'口语', reading:'阅读', writing:'写作'};
export const sources = {cambridge:'剑桥真题', real_exam:'实考真题'};
export const examples = {
  listening: {text:'Listen for the change of plan. On which day will the workshop take place?', script:'The poster says Tuesday, but the workshop has moved to Thursday. The room is still number twelve.',translation:'听出计划的变化。工作坊改到了星期几？',key:'Thursday'},
  speaking: {text:'Describe a place where you like to study. Say where it is, what you do there and why it helps you concentrate.',translation:'描述一个你喜欢的学习地点。说明它在哪里、你在那里做什么，以及它为什么能帮助你集中注意力。'},
  reading: {text:'After the library moved its evening class online, attendance rose. Interviews showed that most new learners worked late and had previously missed the last bus.\n\nWhat transport problem had stopped these learners from attending?',translation:'图书馆将晚课改为线上授课后，出勤人数增加了。访谈发现，大多数新学员下班晚，以前会错过末班车。\n\n什么交通问题曾使他们无法到课？',key:'They missed the last bus.'},
  writing: {text:'Some towns are replacing car parks with public gardens. Do the benefits outweigh the disadvantages? Give reasons and examples from your own experience.',translation:'一些城镇正把停车场改建为公共花园。这样做是否利大于弊？请结合理由和自身经历举例。'}
};
export function realExamLabel(row){
  const head=row.sourceLabel||'实考真题';
  const tail=String(row.title||'').replace(/（[^）]*实考[^）]*）$/,'').replace(/^(听力|口语|阅读|写作)\s*/,'').trim();
  const subject=skills[row.skill]||'阅读';
  return tail?`${subject} · ${head} · ${tail}`:`${subject} · ${head}`;
}
export function validatePack(input,files=new Map()) {
  if(!Array.isArray(input.items)||!input.items.length)throw Error('题包必须包含非空 items 数组');
  const seen=new Set();
  return input.items.map(x=>{
    if(!x||typeof x!=='object')throw Error('题包条目格式错误');
    if(x.source==='real_exam'){
      if(typeof x.examId!=='string'||!x.examId.trim())throw Error('实考真题需要 examId');
      const hasText=typeof x.text==='string'&&x.text.trim();
      const hasTranscript=typeof x.transcript==='string'&&x.transcript.trim();
      if(!hasText&&!hasTranscript)throw Error('实考真题需要英文正文 text 或听力原文 transcript');
      const skill=typeof x.skill==='string'&&hasOwn(skills,x.skill)?x.skill:'reading';
      const id=`real/${x.examId.trim()}`;
      if(seen.has(id))throw Error(`题包有重复位置：${id}`);seen.add(id);
      const row={id,source:'real_exam',examId:x.examId.trim(),skill,text:hasText?x.text:'',title:String(x.title||''),category:String(x.category||''),sourceLabel:String(x.sourceLabel||''),month:String(x.month||''),testNo:Number.isInteger(x.testNo)?x.testNo:null,passage:Number.isInteger(x.passage)?x.passage:null};
      for(const key of ['questions','key','transcript'])if(x[key]!==undefined){if(typeof x[key]!=='string')throw Error(`${key} 应为文本`);row[key]=x[key];}
      if(typeof x.image==='string'&&x.image.startsWith('data:image/')&&x.image.length<2500000)row.image=x.image;
      if(typeof x.audioUrl==='string'&&/^https?:\/\//.test(x.audioUrl)&&x.audioUrl.length<600)row.audioUrl=x.audioUrl;
      if(typeof x.imageNote==='string'&&x.imageNote.length<200)row.imageNote=x.imageNote;
      return row;
    }
    if(!Number.isInteger(x.book)||x.book<7||x.book>20||!Number.isInteger(x.test)||x.test<1||x.test>4||!hasOwn(skills,x.skill)||typeof x.text!=='string'||!x.text.trim())throw Error('检查册号（7–20）、套号（1–4）、科目和英文题干');
    const id=`${x.book}/${x.test}/${x.skill}`;
    if(seen.has(id))throw Error(`题包有重复位置：${id}`);seen.add(id);
    const row={id,book:x.book,test:x.test,skill:x.skill,text:x.text};
    for(const key of ['key','translation','script'])if(x[key]!==undefined){if(typeof x[key]!=='string')throw Error(`${key} 应为文本`);row[key]=x[key];}
    for(const key of ['audio','pdf'])if(x[key]){const file=files.get(x[key]);if(!file)throw Error(`请同时选择附件 ${x[key]}`);row[key]=file;}
    return row;
  });
}
export function countWords(text){return (text.match(/[A-Za-z]+(?:['’-][A-Za-z]+)*/g)||[]).length;}
let connection;
function database(){return connection??=new Promise((ok,no)=>{const r=indexedDB.open('vocab-ielts-exams',1);r.onupgradeneeded=()=>{for(const name of ['items','recordings'])r.result.createObjectStore(name,{keyPath:'id'});};r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});}
export async function storeRows(name,rows){const db=await database();return new Promise((ok,no)=>{const tx=db.transaction(name,'readwrite');rows.forEach(row=>tx.objectStore(name).put(row));tx.oncomplete=ok;tx.onabort=()=>no(tx.error);});}
export async function getRow(name,id){const db=await database();return new Promise((ok,no)=>{const r=db.transaction(name).objectStore(name).get(id);r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});}
export async function getAllRows(name){const db=await database();return new Promise((ok,no)=>{const r=db.transaction(name).objectStore(name).getAll();r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});}
export async function listRealExams(){
  const rows=(await getAllRows('items')).filter(r=>r.source==='real_exam');
  return rows.sort((a,b)=>{
    const am=a.month||'0000-00',bm=b.month||'0000-00';
    if(am!==bm)return bm.localeCompare(am);
    return (a.testNo??0)-(b.testNo??0)||(a.passage??0)-(b.passage??0)||String(a.examId).localeCompare(String(b.examId));
  });
}
export async function countRealExams(){return (await listRealExams()).length;}

export function clearStore(name){
 return new Promise((resolve,reject)=>{
  const request=indexedDB.open("vocab-ielts-exams",1);
  request.onerror=()=>reject(request.error);
  request.onsuccess=()=>{
   const db=request.result;
   if(!db.objectStoreNames.contains(name)){db.close();resolve(0);return;}
   const tx=db.transaction(name,"readwrite");
   const store=tx.objectStore(name);
   const count=store.count();
   count.onsuccess=()=>{const n=count.result;const clear=store.clear();clear.onsuccess=()=>{};clear.onerror=()=>reject(clear.error);};
   tx.oncomplete=()=>{db.close();resolve(count.result||0);};
   tx.onerror=()=>reject(tx.error);
  };
 });
}
