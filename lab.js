import * as anime from 'animejs'
const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)]
const tracks={ielts:['雅思','home','home', ['#06bdff','#165aff','#8952fb']],cet4:['四级','cet4','cet4',['#ffb039','#ff5036','#eb2668']],cet6:['六级','cet6','cet6',['#ed7efc','#7853ff','#3750ef']]}
const reduce=matchMedia('(prefers-reduced-motion: reduce)')
let quiet=reduce.matches||localStorage.getItem('calm')==='1',active=new Map()
function stop(el){active.get(el)?.revert();active.delete(el)}
function enter(el,props={},duration=210){
 if(!el||quiet||document.hidden||!el.isConnected)return
 stop(el)
 const a=anime.animate(el,{opacity:[.35,1],y:[7,0],duration,ease:'out(3)',...props,onComplete:()=>stop(el)})
 active.set(el,a)
}
function wordFlow(prompt){
 const word=prompt.textContent
 if(quiet||document.hidden||!/^[a-z][a-z ’'-]*$/i.test(word)||word.length>32){
   enter(prompt,{y:[5,0]},155);return
 }
 const card=prompt.closest('.flashcard')
 if(card){card.classList.add('glow');card.onanimationend=e=>{if(e.animationName==='softLight')card.classList.remove('glow')}}
 const letters=Array.from(word,char=>{
   const span=document.createElement('span')
   span.className='flow-letter'
   span.textContent=char
   return span
 })
 prompt.replaceChildren(...letters)
 const a=anime.animate(letters,{opacity:[0,1],y:[10,0],duration:280,delay:anime.stagger(14),ease:'out(3)',onComplete:()=>stop(prompt)})
 active.set(prompt,a)
}
function paint(canvas,colors,mode){
 const c=canvas.getContext('2d'),pi=Math.PI
 c.scale(1.5,1.5);c.translate(240,240)
 const g=c.createLinearGradient(-145,-154,170,140)
 colors.forEach((v,i)=>g.addColorStop(i*.5,v))
 c.strokeStyle=g;c.lineWidth=1.1
 const f=mode==='cet4'?4:mode==='cet6'?5:3
 for(let i=0;i<64;i++){
 const k=i/63,p=k*2*pi;c.beginPath();c.globalAlpha=.38+.3*k
 for(let j=0;j<200;j++){
 const t=j*pi/100,r=164+19*Math.sin(t*f-.6+p*.53)+9*Math.cos(2*t+p)+27*Math.cos(p*.76-.9)+10*Math.sin(t*4+p*.46)
 c.lineTo(r*Math.cos(t),r*Math.sin(t))
 }
 c.closePath();c.stroke()
 }
}
function ring(m,cls,colors){
 const h=$('.'+cls+'-hero'),wrap=document.createElement('div')
 h.classList.add('focus-hero');h.after($('#launch-'+m))
 wrap.className='lab-ring'
 wrap.innerHTML='<canvas width="720" height="720"></canvas><svg viewBox="0 0 240 240"><circle cx="120" cy="120" r="54" pathLength="100" stroke-dasharray=".55 1.45" /><circle class="arc" cx="120" cy="120" r="54" pathLength="100" stroke-dasharray="100"/></svg><div><b>0</b><span></span></div>'
 h.append(wrap)
 const n=$(m==='ielts'?'#today-learned':'#'+m+'-today-learned'),goal=$(m==='ielts'?'#goal-number':'#'+m+'-goal')
 let wasFull=false
 const sync=()=>{
 const number=Number(n.textContent)||0,target=Number(goal.textContent)||20
 const level=Math.min(1,number/target)
 const art=wrap.firstChild
 art.style.setProperty('--gather',String(1.04-.13*level))
 art.style.setProperty('--colour',String(.84+.65*level))
 if(level===1&&!wasFull&&!quiet&&wrap.closest('.view.active'))wrap.animate([{transform:'scale(1)'},{transform:'scale(1.055)'},{transform:'scale(1)'}],{duration:620})
 wasFull=level===1
 wrap.querySelector('b').textContent=number
 wrap.querySelector('span').textContent='已学 / '+target+' 词'
 wrap.querySelector('.arc').style.strokeDashoffset=100-100*Math.min(1,number/target)
 }
 const obs=new MutationObserver(sync)
 for(const node of [n,goal])obs.observe(node,{subtree:true,childList:true,characterData:true})
 sync()
 const draw=()=>{if(!wrap.dataset.ready){paint(wrap.firstChild,colors,m);wrap.dataset.ready='1'}}
 if(document.body.dataset.service===m)draw()
 else if(window.requestIdleCallback)requestIdleCallback(draw,{timeout:1200})
 else setTimeout(draw,350)
 wrap.redraw=draw
}
function animatePage(){
 const view=$('.view.active');if(!view)return
 const ring=view.querySelector('.lab-ring')
 if(ring){
 ring.redraw()
 enter(ring.firstChild,{rotate:[-26,0],scale:[.88,1],y:0},620)
 enter(view.querySelector('h1'),{},320)
 enter(view.querySelector('.hero-accent'),{delay:55},330)
 enter(view.querySelector('.launch'),{delay:60},260)
 }else enter(view.querySelector('h1,h2,.section-heading,.eyebrow')||view.firstElementChild)
}
function complete(host){
 if(!host||host.querySelector('.lab-check'))return
 const el=document.createElement('div');el.className='lab-check';el.innerHTML='<svg viewBox="0 0 80 80"><circle cx="40" cy="40" r="36" fill="var(--blue-soft)"/><path d="M23 41l12 12 23-26" pathLength="1" stroke="var(--blue)" stroke-width="5" stroke-linecap="round" fill="none" stroke-dasharray="1"/></svg>'
 host.prepend(el);enter(el.lastChild.lastChild,{strokeDashoffset:[1,0],y:0},410)
}
export function setupMotion(choose,get,ieltsDue,review){
 const bar=document.createElement('div');bar.className='lab-bar'
 bar.innerHTML='<div class="lab-tabs">'+Object.entries(tracks).map(([m,[name]])=>'<button data-track="'+m+'">'+name+'</button>').join('')+'</div><div class="lab-controls"><button id="week">近七天</button><button id="lab-calm"></button></div>'
 $('.topbar').after(bar)
 for(const [m,[,id,cls,colors]] of Object.entries(tracks)){
 ring(m,cls,colors)
 const tab=$('[data-track="'+m+'"]')
 tab.onclick=()=>{choose(m);window.scrollTo(0,0)}
 }
 function state(){for(const t of all('[data-track]'))t.setAttribute('aria-pressed',String(t.dataset.track===document.body.dataset.service))}
 function apply(){document.body.classList.toggle('calm',quiet);$('#lab-calm').textContent=quiet?'动效关':'动效开';$('#lab-calm').setAttribute('aria-pressed',String(!quiet));if(quiet)for(const el of active.keys())stop(el)}
 $('#lab-calm').onclick=()=>{quiet=!quiet;localStorage.setItem('calm',quiet?'1':'0');apply();if(!quiet)animatePage()}
 reduce.onchange=e=>{quiet=e.matches||localStorage.getItem('calm')==='1';apply()}
 document.addEventListener('visibilitychange',()=>{if(document.hidden)for(const el of active.keys())stop(el)})
 weekly(get,ieltsDue,review)
 apply();state();animatePage()
 let queued
 const obs=new MutationObserver(()=>{state();cancelAnimationFrame(queued);queued=requestAnimationFrame(animatePage)})
 for(const v of all('.view'))obs.observe(v,{attributes:true,attributeFilter:['class']})
 for(const list of all('#cet4-lib-list,#cet6-lib-list,#word-grid,#review-grid')){
 new MutationObserver(()=>{if(list.closest('.view.active'))enter(list,{y:[4,0],opacity:[.7,1]},140)}).observe(list,{childList:true})
 }
 for(const modal of all('.modal-backdrop,dialog')){
 new MutationObserver(()=>{if(modal.matches('.open,[open]'))enter(modal.matches('dialog')?modal:modal.firstElementChild,{scale:[.985,1]},180)}).observe(modal,{attributes:true,attributeFilter:['class','open']})
 }
 for(const node of all('#cet4-study-body,#cet6-study-body,#card-prompt,#card-answer,#study-complete,#journey')){
 new MutationObserver(()=>{
 if(node.firstElementChild?.classList.contains('flow-letter'))return
 stop(node)
 const answer=node.id==='card-answer'?node:node.querySelector('.card-answer')
 if(answer&&!answer.classList.contains('hidden')){
   const actions=node.id==='card-answer'?$('#study-actions'):node.querySelector('.study-actions')
   ;[answer,...(actions?.children||[])].forEach((el,i)=>enter(el,{opacity:[0,1],y:[9,0],delay:i*30},270))
   return
 }
 const prompt=node.id==='card-prompt'?node:node.querySelector('.card-prompt')
 if(prompt){wordFlow(prompt);return}
 if(node.matches('#study-complete:not(.hidden)'))complete(node)
 else if(node.querySelector('.cet4-study-done-actions'))complete(node)
 else if(!node.classList.contains('hidden'))enter(node.querySelector('.card-answer:not(.hidden)')||node.querySelector('.card-prompt,h2')||node,{y:[5,0]},155)
 }).observe(node,{childList:true,attributes:true,attributeFilter:['class']})
 }
}
import {localDateKey} from './learning-engine.js'
function weekly(get,due,review){
 const dlg=document.createElement('dialog')
 dlg.id='weekly';document.body.append(dlg)
 $('#week').onclick=()=>{
 const m=document.body.dataset.service,s=m==='ielts'?get():get()[m]||{}
 const records=Object.values(s.words||{}),now=Date.now()
 const count=m==='ielts'?due():records.filter(w=>w.nextAt&&w.nextAt<=now).length
 const days=Array.from({length:7},(_,i)=>{let d=new Date();d.setDate(d.getDate()+i-6);return [i===6?'今天':(d.getMonth()+1)+'/'+d.getDate(),s.daily?.[localDateKey(d)]?.length||0]})
 const peak=Math.max(1,...days.map(d=>d[1]))
 dlg.innerHTML='<div class="week-top"><span class="eyebrow">'+tracks[m][0]+' · 学习记录</span><button class="close-button" aria-label="关闭小结">×</button></div><h2>近七天学了 '+days.reduce((n,d)=>n+d[1],0)+' 词</h2><div class="bars">'+days.map(([label,v])=>'<div><b>'+v+'</b><i style="height:'+Math.max(3,v/peak*100)+'px"></i>'+label+'</div>').join('')+'</div><p>累计掌握 '+records.filter(w=>w.status==='mastered').length+' 词　·　待复习 '+count+' 词</p><button class="primary-button">'+(count?'开始复习':'继续学习')+'　→</button>'
 dlg.querySelector('.close-button').onclick=()=>dlg.close()
 dlg.querySelector('.primary-button').onclick=()=>{dlg.close();if(m==='ielts'){if(count)review();else $('#start-learning').click()}else $('#'+m+(count?'-extra-review':'-start')).click()}
 dlg.showModal()
 all('.bars i').forEach((el,i)=>enter(el,{scaleY:[.05,1],delay:i*28,y:0},285))
 }
}
document.getElementById('read-large').onclick=function(){
 this.setAttribute('aria-pressed',document.querySelector('#ex-content').classList.toggle('larger'))
}
document.getElementById('read-jump').onclick=()=>{
 const panel=document.querySelector('.read-response')
 panel.scrollIntoView({block:'start'})
 Array.from(panel.querySelectorAll('input,textarea,select,button')).find(e=>e.offsetWidth)?.focus({preventScroll:true})
}
document.getElementById('read-back').onclick=()=>{
 const material=document.querySelector('.read-source')
 material.scrollIntoView({block:'start'})
 material.focus({preventScroll:true})
}
