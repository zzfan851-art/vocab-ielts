import {normalizeSavedData} from "./data-compat.js";

export function quizKey(quiz){
  return JSON.stringify([quiz.attemptId||"",quiz.questions.map(q=>[q.id||"",q.word,q.meaning])]);
}

function valid(quiz){
  return Array.isArray(quiz?.questions)&&quiz.questions.length>0&&quiz.questions.length<=15&&
    quiz.questions.every(q=>typeof q?.word==="string"&&typeof q.meaning==="string")&&
    Array.isArray(quiz.answers)&&quiz.answers.length<=quiz.questions.length&&
    quiz.answers.every(value=>typeof value==="boolean");
}

export function attempts(quiz){
  return [quiz,...(Array.isArray(quiz?.alternatives)?quiz.alternatives:[])]
    .filter(valid).map(({alternatives,...item})=>item);
}

// Keep the old questions/answers fields readable by earlier clients.
// A strict prefix is a checkpoint. Different answer paths are distinct work.
export function mergeQuizzes(local={},remote={}){
  const result={};
  for(const day of new Set([...Object.keys(local),...Object.keys(remote)])){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(day))continue;
    const rows=[...attempts(local[day]),...attempts(remote[day])].map(quiz=>({
      quiz,key:quizKey(quiz),bits:quiz.answers.map(Number).join("")
    }));
    rows.sort((a,b)=>b.bits.length-a.bits.length||
      (a.key<b.key?-1:a.key>b.key?1:a.bits.localeCompare(b.bits)));
    const kept=[];
    for(const row of rows){
      if(!kept.some(other=>other.key===row.key&&other.bits.startsWith(row.bits)))kept.push(row);
    }
    const [first,...others]=kept.map(row=>row.quiz);
    if(first)result[day]=others.length?{...first,alternatives:others}:first;
  }
  return result;
}

export function guestProgress(raw){
  const source=JSON.parse(raw||"null");
  if(!source||typeof source!=="object"||Array.isArray(source))return null;
  const guest=normalizeSavedData(source);
  // Import only the vocabulary and daily-study records covered by consent.
  const {words,daily,sessions,customWords,history}=guest;
  const quizzes=mergeQuizzes(guest.quizzes);
  const sections={};
  for(const section of ['cet4','cet6']){
    const src=guest[section];
    if(!src||typeof src!=='object')continue;
    const words6=src.words||{}, daily6=src.daily||{};
    if(Object.keys(words6).length||Object.keys(daily6).length){
      sections[section]={words:words6,daily:daily6,streak:Number(src.streak)||0,lastStudy:typeof src.lastStudy==='string'?src.lastStudy:''};
    }
  }
  if(![words,daily,sessions,customWords,quizzes].some(field=>Object.keys(field).length)&&!Object.keys(sections).length)return null;
  return {words,daily,sessions,customWords,history,quizzes,...sections};
}

export function updateBusy(view,root,studying,changing){
  return studying||changing||["practice","mock","cet4-practice","cet4-mock","cet4-vocab","cet4-review"].includes(view)||
    !!root.querySelector("dialog[open],.modal-backdrop.open,#service-gate.open,#study-modal.open,.dialog-fallback-open")||
    !!root.activeElement?.matches("input,textarea,select,[contenteditable=true]");
}
