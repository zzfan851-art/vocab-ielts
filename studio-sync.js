// Notes retain empty edits as tombstones. Course/day reports use independent
// monotonic clocks per page and stable attempt IDs, never summed snapshots.
const noteKey=/^(ielts|cet4)note\d{2}$/;
const reportKey=/^(ielts|cet4|cet6)\d{4}-\d\d-\d\d$/;
const safeId=/^[a-zA-Z0-9_-]{1,100}$/;
const strings=v=>Array.isArray(v)?v.filter(w=>typeof w==='string'&&w.length>0):[];
const validScore=s=>Array.isArray(s)&&s.length===2&&s.every(Number.isSafeInteger)&&s[0]>=0&&s[1]>0&&s[0]<=s[1];
const emptyDay=()=>({new:[],review:[],clocks:{},attempts:{}});
function addDay(d,src){
 d.new=[...new Set([...d.new,...strings(src?.new)])].sort();
 const learned=new Set(d.new);
 d.review=[...new Set([...d.review,...strings(src?.review)])].filter(w=>!learned.has(w)).sort();
 for(const [id,v] of Object.entries(src?.clocks||{})){
  if(safeId.test(id)&&!Object.hasOwn(Object.prototype,id)&&Number.isFinite(v)&&v>=0)
   d.clocks[id]=Math.max(d.clocks[id]||0,v);
 }
 for(const [id,v] of Object.entries(src?.attempts||{})){
  if(safeId.test(id)&&!Object.hasOwn(Object.prototype,id)&&validScore(v))d.attempts[id]=v;
 }
}
export function mergeStudio(a,b){
 const out={notes:{},days:{}};
 for(const src of [a,b]){
  for(const [key,n] of Object.entries(src?.notes||{})){
   if(!noteKey.test(key)||typeof n?.text!=='string'||!Number.isSafeInteger(n.at)||n.at<0)continue;
   const old=out.notes[key];
   if(!old||n.at>old.at||(n.at===old.at&&n.text<old.text))out.notes[key]={text:n.text,at:n.at};
  }
  for(const [key,d] of Object.entries(src?.days||{})){
   if(reportKey.test(key))addDay(out.days[key]??=emptyDay(),d);
  }
 }
 return out;
}
export function setNote(state,key,text){
 if(noteKey.test(key))state.notes[key]={text,at:Math.max(Date.now(),(state.notes[key]?.at||0)+1)};
}
export function reportFor(state,key){
 const d=state.days[key]||emptyDay();
 return {...d,ms:Object.values(d.clocks).reduce((a,b)=>a+b,0),scores:Object.values(d.attempts)};
}
export function studyDay(state,key){
 if(!reportKey.test(key))throw Error('Invalid study day');
 return state.days[key]??=emptyDay();
}
export function recordWord(state,course,date,word){
 const d=studyDay(state,course+date);
 if(d.new.includes(word)||d.review.includes(word))return;
 const seen=Object.entries(state.days).some(([k,v])=>k.startsWith(course)&&k<course+date&&(v.new.includes(word)||v.review.includes(word)));
 d[seen?'review':'new'].push(word);
}
// 1.4.0 used separate, account-scoped localStorage entries. Never inspect a
// different account's values or copy drafts, reader settings or local bookmarks.
export function legacyStudio(storage,prefix,source){
 const out={notes:{},days:{}};
 for(let i=0;i<storage.length;i++){
  const key=storage.key(i);
  if(!key?.startsWith(prefix))continue;
  const id=key.slice(prefix.length);
  if(!noteKey.test(id)&&!reportKey.test(id))continue;
  let v;
  try{v=JSON.parse(storage.getItem(key))}catch{continue}
  if(noteKey.test(id)){
   if(typeof v==='string'&&v)out.notes[id]={text:v,at:0};
  }else if(v&&typeof v==='object'){
   const d=emptyDay();
   addDay(d,{new:v.new,review:v.review,clocks:{[source]:v.ms}});
   if(Array.isArray(v.scores))v.scores.forEach((s,j)=>{if(validScore(s))d.attempts[source+'_'+j]=s});
   out.days[id]=d;
  }
 }
 return out;
}
