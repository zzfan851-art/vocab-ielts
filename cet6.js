import {sets,skills,assess,split,bridgeItems} from './cet6-diagnostic.js'
import './journey.css'
const names={ielts:'雅思',cet4:'四级',cet6:'六级'}
let api,modal,mode,actions=[],cleanup
const modules={}
export function register(key,label,fn){modules[key]={label,fn}}
export const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
export function get(k,m=mode){return api.data().journey?.[m+'-'+k]?.value}
export function put(k,value,m=mode){(api.data().journey??={})[m+'-'+k]={value,at:Date.now()};api.save();api.onChange?.()}
export function btn(label,action,primary=false){
 return `<button type="button" data-j="${actions.push(action)-1}" class="${primary?'accent':''}">${esc(label)}</button>`
}
function finishClose(){
 cleanup?.();cleanup=null;actions=[];draw()
}
function openDialog(){
 if(!modal||modal.hasAttribute('open'))return
 if(typeof modal.showModal==='function'){
  try{modal.showModal();return}catch{}
 }
 modal.setAttribute('open','');modal.classList.add('dialog-fallback');document.body.classList.add('dialog-fallback-open')
}
function closeDialog(){
 if(!modal)return
 if(modal.classList.contains('dialog-fallback')){
  modal.removeAttribute('open');modal.classList.remove('dialog-fallback');document.body.classList.remove('dialog-fallback-open');finishClose();return
 }
 if(typeof modal.close==='function'){
  try{modal.close();return}catch{}
 }
 modal.removeAttribute('open');finishClose()
}
export function page(title,content,onExit){
 openDialog()
 cleanup?.();cleanup=onExit
 modal.innerHTML=`<header><b>${names[mode]} · ${esc(title)}</b><button aria-label="关闭" data-close>×</button></header>${content}`
 modal.scrollTop=0
}
export function go(k){modules[k]?.fn()}
export const field=id=>modal.querySelector('#'+id)
export function mountJourney(opts){
 api=opts;modal=document.createElement('dialog');modal.id='journey';modal.className='journey modal-backdrop-fix';document.body.append(modal)
 modal.onclick=e=>{const b=e.target.closest('button');if(b?.hasAttribute('data-close'))closeDialog();else if(b)actions[b.dataset.j]?.()}
 modal.onclose=finishClose
 for(const [m,id] of Object.entries({ielts:'home',cet4:'cet4',cet6:'cet6'})){
  const box=document.createElement('div');box.className='journey launch';box.id='launch-'+m
  document.getElementById('view-'+id).prepend(box)
  box.onclick=e=>{const k=e.target.closest('button')?.dataset.start;if(!k)return;mode=m;if(k==='switch')api.switch();else if(k==='plan')plan();else if(k==='test')quiz();else if(k==='bridge')bridge();else go(k)}
 }
 draw()
}
export function renderCet6(){if(api)draw()}
function draw(){
 for(const m of Object.keys(names)){
 const p=get('plan',m),r=get('result',m),box=document.getElementById('launch-'+m)
 const days=p?.date?Math.ceil((new Date(p.date+'T00:00:00')-new Date().setHours(0,0,0,0))/86400000):null
 const focus=p?.weak||r?.focus
 const minutes=[15,30,60,90].includes(p?.minutes)?p.minutes:30
 const info=p?`目标 ${esc(p.goal)} · 每日 ${minutes} 分钟${days>=0&&days!==null?' · 倒计时 '+days+' 天':''}`:'先了解自己的词义、语境和阅读能力'
 const start=(k,label,hi=false)=>`<button class="${hi?'accent':''}" data-start="${k}">${esc(label)}</button>`
 box.innerHTML=`<div><small>${names[m]} · STUDY PLAN</small><h2>${p?'今天先练'+esc(focus):'从哪里开始？'}</h2><p>${info}</p>
 ${p?'<p>'+split(minutes).map((n,i)=>[esc(focus),'专项练习','复盘'][i]+' '+n+' 分钟').join(' · ')+'</p>':''}</div>
 <div>${start('test',r?'重新测评':'能力测试 · 9 题',!r)}${start('plan',p?'调整计划':'直接定计划',!!r&&!p)}</div>
 ${m==='cet6'?'<section>'+(p?.bridge===true?start('bridge','抽查四级熟词'):'')+Object.entries(modules).map(([k,v])=>start(k,v.label,k==='words')).join('')+start('switch','切换考试')+'</section>':''}`
 }
}
function plan(){
 const p=get('plan')||{},ios=mode==='ielts'
 const select=(id,items,value)=>`<select id="${id}">${items.map(x=>`<option ${x==value?'selected':''}>${x}</option>`).join('')}</select>`
 page('我的计划',`<label>目标分<input id="goal" type="number" min="1" max="${ios?9:710}" step="${ios?0.5:1}" value="${esc(p.goal||(ios?6.5:500))}"></label>
 <label>考试日（可选）<input id="date" type="date" value="${esc(p.date)}"></label>
 <label>每日分钟${select('minutes',[15,30,60,90],p.minutes||30)}</label>
 <label>想加强${select('weak',[...skills,'听力','写作',ios?'口语':'翻译'],p.weak||get('result')?.focus)}</label>
 ${mode==='cet6'?'<label>四级成绩'+select('base',['未填','425 以下','425–499','500–549','550 以上'],p.base)+'</label><label><input type="checkbox" id="bridge" '+(p.bridge?'checked':'')+'> 抽查四级熟词，保留原进度</label>':''}
 ${btn('保存计划',()=>{
 if(!field('goal').value||!field('goal').reportValidity())return
 put('plan',{goal:+field('goal').value,date:field('date').value,minutes:+field('minutes').value,weak:field('weak').value,base:field('base')?.value||'',bridge:!!field('bridge')?.checked})
 closeDialog()
 },true)}`)
}
function quiz(){
 const questions=sets[mode],answers=[]
 function next(){
 const i=answers.length,q=questions[i]
 if(!q){
 const result=assess(mode,answers);put('result',{...result,at:Date.now()})
 page('测评报告',`<h2>${Math.min(...result.scores)===3?'全部答对':'建议先练'+result.focus}</h2><p>${skills.map((s,j)=>s+' '+result.scores[j]+'/3').join(' · ')}</p><p>仅反映本组表现，不预测考试分数。重测使用相同题目。</p>${btn('制定计划',plan,true)}${questions.map((v,j)=>answers[j]===v[1]?'':`<p>${esc(v[0])}<br>你的答案：${esc(answers[j])} · 正解：${esc(v[1])}</p>`).join('')}`);return
 }
 page('能力测试 · '+(i+1)+'/9',`<small>${skills[Math.floor(i/3)]} · 约 5–10 分钟</small><h2>${esc(q[0])}</h2><section>${[...q.slice(1).sort(()=>Math.random()-.5),'不确定'].map(a=>btn(a,()=>{answers.push(a);next()})).join('')}</section>`)
 }
 next()
}
export const context=()=>api

async function bridge(){
 if(mode!=='cet6'||get('plan')?.bridge!==true)return;
 const title='四级熟词抽查';
 let cancelled=false;
 page(title,'<p>正在读取四级词库…</p>',()=>{cancelled=true;});
 let words;
 try{({words}=await api.loadCet4Library());}
 catch{
  if(!cancelled&&modal.hasAttribute('open'))page(title,'<p>词库暂时不可用。</p>'+btn('重新加载',bridge));
  return;
 }
 if(cancelled||!modal.hasAttribute('open')||mode!=='cet6'||get('plan')?.bridge!==true)return;
 const items=bridgeItems(words,api.data().cet4?.words,get('bridge')?.missed);
 if(!items.length){
  page(title,'<p>尚无已掌握的四级词。完成四级词汇的三种练习后，再来抽查。</p>'+btn('关闭',closeDialog));
  return;
 }
 const missed=[];
 let index=0;
 function next(){
  if(index===items.length){
   const score=items.length-missed.length;
   put('bridge',{score,total:items.length,missed:missed.map(item=>item.word)},'cet6');
   page(title,'<h2>答对 '+score+' / '+items.length+'</h2><p>四级原进度已保留。</p>'+
    missed.map(item=>'<p>'+esc(item.word)+' · '+esc(item.translation)+'</p>').join('')+btn('再练一组',bridge,true));
   return;
  }
  const item=items[index];
  const distractors=new Set();
  const start=Math.floor(Math.random()*words.length);
  for(let i=0;i<words.length&&distractors.size<3;i++){
   const other=words[(start+i)%words.length];
   if(other.translation&&other.translation!==item.translation&&other.word!==item.word)distractors.add(other.translation);
  }
  const choices=[...distractors];
  choices.splice(Math.floor(Math.random()*(choices.length+1)),0,item.translation);
  page(title,'<small>第 '+(index+1)+' / '+items.length+' 题</small><h2>'+esc(item.word)+'</h2><section>'+
   choices.map(choice=>btn(choice,()=>{
    if(choice!==item.translation)missed.push(item);
    index++;next();
   })).join('')+'</section>');
 }
 next();
}
