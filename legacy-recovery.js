import {mergeStudio} from './studio-sync.js';
import {normalizeSavedData} from './data-compat.js';
export const legacyKey='vocab-ielts-data-v2';
export const claimKey=legacyKey+':migration-v1';
export function eligible(store){
 if(store.getItem(claimKey))return false;
 for(let i=0;i<store.length;i++)if(store.key(i)===legacyKey)return true;
 return false;
}
// Do not transfer identity, diagnostics, preferences or deletion markers.
export function progressOnly(raw,includeStudio=false){
 const src=JSON.parse(raw);
 if(!src||typeof src!=='object'||Array.isArray(src))throw Error('旧记录格式异常');
 const n=normalizeSavedData(src),out={};
 for(const k of ['words','daily','sessions','customWords','history','quizzes','examEntries','examArchive','aiGrades']){
   if(Object.keys(n[k]||{}).length)out[k]=n[k];
 }
 for(const section of ['cet4','cet6']){
   const c={};
   for(const k of ['words','daily','practice','writing','translation','mistakes','plan','exams']){
     if(Object.keys(n[section]?.[k]||{}).length)c[k]=n[section][k];
   }
   for(const k of ['streak','lastStudy']){
     if(n[section]?.[k]!==undefined&&n[section]?.[k]!=='')c[k]=n[section][k];
   }
   if(Object.keys(c).length)out[section]=c;
 }
 if(Object.keys(out).length&&/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(n.lastStudy)){
   out.lastStudy=n.lastStudy;out.streak=n.streak;
 }
 if(includeStudio){
   const studio=mergeStudio(n.studio);
   if(Object.keys(studio.days).length||Object.keys(studio.notes).length)out.studio=studio;
 }
 const plans=Object.entries(src.journey||{}).filter(([k,v])=>/^(ielts|cet4|cet6)-(plan|result)$/.test(k)&&Number.isFinite(v?.at)&&v.value);
 if(plans.length)out.journey=Object.fromEntries(plans);
 if(!Object.keys(out).length)throw Error('没有可恢复的学习进度');
 return out;
}
export function commitRecovery(store,key,source,before,next,claim="claimed"){
 if(!eligible(store)||store.getItem(legacyKey)!==source||store.getItem(key)!==before)throw Error('记录有变化，请刷新后重试');
 const encoded=JSON.stringify(next);
 store.setItem(claimKey,claim);
 try{store.setItem(key,encoded);}
 catch(e){store.removeItem(claimKey);throw e;}
}
