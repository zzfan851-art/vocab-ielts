import {lessons} from './lessons.js'
import {localDateKey as day} from './learning-engine.js'
import {setNote,studyDay,reportFor,recordWord} from './studio-sync.js'
let scope,cloud
const uid=()=>crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
const clockId=uid()
let noteDeviceId
const $=(s,root=document)=>root.querySelector(s)
const el=(tag,text='',cls='')=>{const x=document.createElement(tag);x.textContent=text;x.className=cls;return x}
const bt=(name,fn,cls='chip')=>{const x=el('button',name,cls);x.type='button';x.onclick=fn;return x}
const row=(...children)=>{const r=el('div','','srow');r.append(...children);return r}
const label={ielts:'IELTS',cet4:'CET-4',cet6:'CET-6'}

const active=()=>document.body.dataset.service
function read(k,f){try{return JSON.parse(localStorage.getItem(scope+k))??f}catch{return f}}
function write(k,v){try{localStorage.setItem(scope+k,JSON.stringify(v))}catch{alert('本机存储空间不足，本次更改未保存。')}}
function today(m=active()){return reportFor(cloud.state(),m+day())}
const calm=()=>document.body.classList.contains('calm')
let modal,m,panel,tick,dict,lex,article=0
window.audioCheck=()=>{const b=bt('耳机试听 · 左 / 右',async()=>{
 try{
 const c=new AudioContext();await c.resume()
 for(const i of [0,1]){
 const a=c.createOscillator(),v=c.createGain(),p=c.createStereoPanner(),t=c.currentTime+i*.8
 a.frequency.value=440+i*160;p.pan.value=i?1:-1
 v.gain.setValueAtTime(0,t);v.gain.linearRampToValueAtTime(.09,t+.04);v.gain.linearRampToValueAtTime(0,t+.5)
 a.connect(v).connect(p).connect(c.destination);a.start(t);a.stop(t+.52)
 }
 b.textContent='先左后右 · 未听见请检查音量';b.disabled=true;setTimeout(()=>{c.close();b.disabled=false},1500)
 }catch{b.textContent='无法播放，请检查声音权限'}
});return b}
function flushNotes(){modal?.querySelectorAll('.reader textarea').forEach(t=>t.flush?.())}
function section(name,back){
 flushNotes()
 clearInterval(tick)
 panel=el('div','','sbody')
 const top=row(back?bt('‹ 返回',back):el('small',label[m],'eyebrow'),el('strong',name),bt('关闭',()=>modal.close()))
 modal.replaceChildren(top,panel);modal.scrollTop=0
 return panel
}
function open(fn){m=active();fn();if(!modal.open)modal.showModal()}
function focusTools(){
 const palettes=['默认','纯白','深黑','暖纸']
 for(const box of document.querySelectorAll('.modal-backdrop .study-modal')){
 const tools=row(),toggle=bt('专注',()=>{box.classList.toggle('is-focus');apply()}),select=el('select')
 select.setAttribute('aria-label','专注背景')
 palettes.forEach((t,i)=>select.add(new Option(t,i)))
 select.value=localStorage.getItem('focusPalette')||'3'
 const apply=()=>{const on=box.classList.contains('is-focus');box.dataset.paper=on?select.value:'0';toggle.textContent=on?'退出专注':'专注';select.hidden=!on}
 select.onchange=()=>{localStorage.setItem('focusPalette',select.value);apply()}
 tools.append(toggle,select);tools.classList.add('focus-tools');$('.study-top',box).after(tools);apply()
 new MutationObserver(()=>{if(box.parentElement.classList.contains('open')){select.value=localStorage.getItem('focusPalette')||'3';apply()}}).observe(box.parentElement,{attributes:true,attributeFilter:['class']})
 }
 window.leaveWord=known=>{
 const old=$('.modal-backdrop.open .card-prompt')
 if(!old||calm()||!old.animate)return
 const rect=old.getBoundingClientRect(),st=getComputedStyle(old)
 const copy=el('div',old.textContent,'out-word')
 Object.assign(copy.style,{left:rect.x+'px',top:rect.y+'px',width:rect.width+'px',font:st.font,letterSpacing:st.letterSpacing,color:st.color})
 document.body.append(copy)
 copy.animate([{opacity:.75,transform:'translate(0,0)'},{opacity:0,transform:known?'translate(38px,-42px) scale(.87)':'translate(0,38px) scale(.96)'}],{duration:300,easing:'ease-out'}).onfinish=()=>copy.remove()
 }
 window.studyHit=w=>{
   recordWord(cloud.state(),active(),day(),w)
   cloud.persist()
 }
 let last=performance.now(),touch=last,ms=0,track=active()
 let date=day()
 function flush(){
   if(ms>0&&label[track]){
     const d=studyDay(cloud.state(),track+date)
     d.clocks[clockId]=(d.clocks[clockId]||0)+ms
     ms=0;cloud.persist()
   }
 }
 function sampleTime(){
 const now=performance.now()
 if(date!==day()){flush();date=day()}
 if(!document.hidden&&document.hasFocus()&&now-touch<90000&&$('.modal-backdrop.open .study-modal .card-prompt')?.offsetWidth&&track===active())ms+=Math.min(1500,now-last)
 else flush()
 last=now;track=active()
 if(ms>=30000)flush()
 }
 setInterval(sampleTime,1000)
 for(const e of ['keydown','pointerdown','input'])document.addEventListener(e,()=>{touch=performance.now()},{passive:true})
 for(const e of ['pagehide','blur','visibilitychange'])window.addEventListener(e,flush)
 for(const host of document.querySelectorAll('#study-complete,#cet4-study-body,#cet6-study-body')){
 const add=()=>{const end=host.id==='study-complete'?host:$('.cet4-study-done-actions',host)
 if(host.id!=='cet6-study-body'&&end&&!$('.show-day',end))end.append(bt('今日学习报告',()=>{flush();open(report)},'chip show-day'))}
 new MutationObserver(add).observe(host,{childList:true,attributes:true,attributeFilter:['class']});add()
 }
 return flush
}
function report(){
 const box=section('今日学习报告'),d=today(m),n=d.scores.reduce((x,y)=>x+y[1],0),right=d.scores.reduce((x,y)=>x+y[0],0)
 const stats=[['新学单词',d.new.length+' 词'],['复习单词',d.review.length+' 词'],['背词专注',Math.floor(d.ms/60000)+' 分 '+Math.floor(d.ms/1000%60)+' 秒'],['阅读测验正确率',n?Math.round(100*right/n)+'%':'暂无']]
 const c=el('canvas');c.width=960;c.height=1050
 const a=c.getContext('2d'),tone=getComputedStyle(document.body).getPropertyValue('--tone')
 a.fillStyle='#f8f9fc';a.fillRect(0,0,960,1050)
 function line(text,x,y,size,color='#152030'){a.font='600 '+size+'px system-ui';a.fillStyle=color;a.fillText(text,x,y)}
 line('Vocab IELTS.',68,97,39);line(label[m]+'   /   '+day(),68,154,26,tone)
 a.lineWidth=1.4;a.strokeStyle=tone
 for(let i=0;i<30;i++){a.beginPath();a.ellipse(790,155,114,70,.09*i,0,Math.PI*2);a.stroke()}
 line(d.new.length+d.review.length+n?'今天，又进步了一点。':'新的学习日',68,338,61)
 stats.forEach(([k,v],i)=>{line(k,72,470+i*109,32,'#626d81');line(v,575,470+i*109,39)})
 line('Consistency is everything.',72,963,34,tone)
 c.setAttribute('aria-label',stats.flat().join(' '));c.className='day-poster'
 const save=()=>{const a=el('a');a.download=label[m]+'-'+day()+'.png';a.href=c.toDataURL();a.click()}
 const share=()=>c.toBlob(async b=>{try{const files=[new File([b],'Vocab.png',{type:'image/png'})];if(navigator.canShare?.({files}))await navigator.share({files});else save()}catch(e){if(e.name!=='AbortError')save()}})
 box.append(c,row(bt('保存图片',save,'solid'),bt('分享或下载',share)),el('p',cloud.status() + ' · 统计完成三关的词和阅读测验。首次完成计新学，跨日再次完成计复习。离开窗口或闲置 90 秒暂停专注统计。','note'))
}
function gloss(w){
 const lower=w.toLowerCase()
 if(!dict){
 dict=new Map(lex().map(v=>[v.word.toLowerCase(),v.meaning]))
 for(const t of ['cet4','cet6']){
 const file=document.getElementById('asset:'+t+'/words.json')
 if(file)for(const [word,,cn] of JSON.parse(file.textContent))if(!dict.has(word))dict.set(word,cn)
 }
 for(const a of Object.values(lessons).flat())for(const s of a.slice(2)){const [key,v]=s[2].split(' ');dict.set(key.toLowerCase(),v)}
 }
 for(const key of [lower,lower.replace(/s$/,''),lower.replace(/ed$|es$|ing$/,''),lower.replace(/ies$/,'y')])if(dict.has(key))return dict.get(key)
 return '本地词库暂无释义，可查看本句译文'
}
function detail(word,slot){
 const words=read(m+'book',[]),key=word.toLowerCase()
 const fav=bt(words.includes(key)?'已收藏':'收藏',()=>{if(!words.includes(key)){words.push(key);write(m+'book',words);fav.textContent='已收藏'}})
 slot.replaceChildren(row(el('strong',word),bt('发音',()=>window.__vocabSpeak(word)),fav),el('p',gloss(word)))
}
function reader(){
 const box=section('精读练习'),a=lessons[m][article],content=el('article','','reader'),lookup=el('aside','','lookup')
 const tools=row(),tabs=row(),book=el('details'),list=el('div')
 book.append(el('summary','收藏词汇'),list)
 book.ontoggle=()=>{if(book.open){const words=read(m+'book',[]);list.replaceChildren(...words.map(w=>bt(w,()=>detail(w,lookup))));if(!words.length)list.textContent='点按正文中的英文单词即可收藏。'}}
 lessons[m].forEach((_,i)=>tabs.append(bt('篇目 '+(i+1),()=>{article=i;reader()},i===article?'solid':'chip')))
 ;['纯英文','中英对照','精读'].forEach((name,i)=>tools.append(bt(name,()=>{content.dataset.mode=i;for(const b of tools.children)b.className=b.textContent===name?'solid':'chip';write('readerMode',i)})))
 tools.children[read('readerMode',2)].click()
 box.append(tabs,el('h2',a[0]),tools,el('p','点按或长按单词查词，选中句子后点「译文」查看整句翻译。','note'),lookup,content,book)
 a.slice(2).forEach(([en,cn,key],i)=>{
 const block=el('section'),p=el('p'),t=el('p',cn,'cn'),id=m+'note'+article+i,mark=el('textarea')
 mark.placeholder='写下这句的批注 · '+cloud.status()
 mark.value=cloud.state().notes[id]?.text||'';mark.hidden=!mark.value
 mark.setAttribute('aria-label','第 '+(i+1)+' 句批注')
 let pending
 const commit=()=>{
   if(!pending)return
   clearTimeout(pending);pending=null
   setNote(cloud.state(),id,mark.value,noteDeviceId);cloud.persist()
 }
 mark.oninput=()=>{
   clearTimeout(pending);pending=setTimeout(commit,250)
   block.classList.toggle('noted',!!mark.value)
 }
 mark.onblur=commit
 mark.addEventListener('change',commit)
 mark.flush=commit
 mark.refresh=()=>{
   if(pending||document.activeElement===mark)return
   const text=cloud.state().notes[id]?.text||''
   if(mark.value===text)return
   mark.value=text;mark.hidden=!text;block.classList.toggle('noted',!!text)
 }
 block.classList.toggle('noted',!!mark.value)
 for(const str of en.split(/([a-zA-Z]+(?:-[a-zA-Z]+)*)/)){
 if(!/[a-z]/i.test(str)){p.append(str);continue}
 const w=el('span',str,str.toLowerCase()===key.split(' ')[0]?'key':'')
 w.onclick=()=>{if(!getSelection()?.toString()||!getSelection().containsNode(w,true))detail(str,lookup)}
 let hold
 w.onpointerdown=()=>{hold=setTimeout(()=>detail(str,lookup),470)}
 w.onpointerup=w.onpointercancel=w.onpointermove=()=>clearTimeout(hold)
 p.append(w)
 }
 const controls=row(bt('译文',()=>t.classList.toggle(content.dataset.mode==='1'?'hide-line':'show-line')),bt('批注',()=>{mark.hidden=!mark.hidden;if(!mark.hidden)mark.focus()}),bt('朗读',()=>window.__vocabSpeak(en)))
 block.append(p,t,controls,mark);content.append(block)
 })
 box.append(bt('开始阅读短测',()=>start('short'),'solid'))
}
function items(kind){
 return lessons[m].flatMap((a,j)=>a.slice(2).map((s,i)=>{
 const correct=[2,0,1,1,2,0,2,1,0][j*3+i],opts=s.slice(5);opts.splice(correct,0,s[4])
 return {title:a[0],stem:s[3],lines:a.slice(2).map(r=>r[0]),opts,correct,ref:i,number:j*3+i+1,cn:s[1]}
 }))
}
function start(kind,retry){
 const key=m+'draft'+kind,old=read(key,null),questions=items(kind)
 if(old)return exam(old,key)
 const ids=retry||questions.map((_,i)=>i)
 const draft={attemptId:uid(),kind,ids,pos:0,answers:{},flags:[],end:Date.now()+60000*(retry?Math.max(3,ids.length*2):15)}
 write(key,draft);exam(draft,key)
}
function exam(d,key){
 const pool=items(d.kind),qs=d.ids.map(i=>pool[i]),total=qs.length
 const b=section('限时阅读'),timer=el('strong','','studio-time'),bar=el('div','','numbers'),body=el('div','','pair'),info=el('span','','note')
 const warning=el('div','','notice'),save=()=>write(key,d)
 const left=el('article','','source'),right=el('article','','choices')
 body.append(left,right)
 const done=()=>qs.filter((_,i)=>d.answers[i]!=null).length
 let submitted=false
 const submit=()=>{
 if(submitted)return
 submitted=true
 clearInterval(tick)
 const correct=qs.filter((q,i)=>q.correct===d.answers[i]).length
 const r=studyDay(cloud.state(),m+day())
 r.attempts[d.attemptId||('legacy_'+d.end)]=[correct,total]
 cloud.persist()
 write(key,null);write(m+'last'+d.kind,d);results(d)
 }
 function confirm(){
 const missing=total-done()
 warning.replaceChildren(el('b',missing?'还有 '+missing+' 题未答':'已全部作答'),bt(missing?'检查漏题':'继续作答',()=>{if(missing)d.pos=qs.findIndex((_,i)=>d.answers[i]==null);draw()}),bt('确认交卷',submit,'solid'))
 warning.scrollIntoView({block:'nearest'})
 }
 const next=bt('下一题',()=>{if(d.pos===total-1)confirm();else{d.pos++;draw()}} ,'solid')
 const prev=bt('上一题',()=>{if(d.pos){d.pos--;draw()}})
 function update(){
 const sec=Math.max(0,Math.ceil((d.end-Date.now())/1000))
 timer.textContent=Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0')
 timer.style.color=sec<=300?'#e34b3e':sec<=600?'#db8218':'var(--blue)'
 if(!sec)submit()
 }
 function draw(){
 save();warning.replaceChildren()
 const i=d.pos,q=qs[i];prev.disabled=!i;next.textContent=i===total-1?'检查交卷':'下一题'
 info.textContent='已答 '+done()+' / '+total
 bar.replaceChildren(...qs.map((x,n)=>{const k=bt(x.number,()=>{d.pos=n;draw()},'num'+(d.answers[n]!=null?' answered':'')+(d.flags.includes(n)?' marked':''));k.setAttribute('aria-current',n===i);return k}))
 bar.scrollLeft=Math.max(0,bar.children[i].offsetLeft-bar.clientWidth/2)
 if(left.dataset.passage!==q.lines[0]){
 left.dataset.passage=q.lines[0];left.replaceChildren(el('h3',q.title),...q.lines.map(t=>el('p',t)));left.scrollTop=0
 }
 const flag=bt(d.flags.includes(i)?'★ 已标记':'☆ 标记',()=>{d.flags=d.flags.includes(i)?d.flags.filter(x=>x!==i):d.flags.concat(i);draw()})
 right.replaceChildren(row(el('b','第 '+q.number+' 题'),flag),el('h3',q.stem))
 q.opts.forEach((o,n)=>right.append(bt((String.fromCharCode(65+n)+'  ')+o,()=>{const scroll=right.scrollTop;d.answers[i]=n;draw();right.scrollTop=scroll},d.answers[i]===n?'choice selected':'choice')))
 }
 b.classList.add('exam-layout')
 b.append(row(timer,info,bt('交卷',confirm)),body,bar,row(prev,next),warning)
 draw();tick=setInterval(update,1000);update()
}
function results(d){
 const pool=items(d.kind),wrong=d.ids.filter((id,i)=>pool[id].correct!==d.answers[i])
 const b=section('阅读复盘',lobby),score=Math.round(100*(1-wrong.length/d.ids.length)),progress=el('div','','scoreline')
 progress.append(el('i'));b.append(el('small','READING   /   ACCURACY','eyebrow'),el('h2',score+'%　答对 '+(d.ids.length-wrong.length)+' / '+d.ids.length),progress)
 progress.firstChild.style.width=score+'%'
 if(!calm())progress.firstChild.animate?.([{transform:'scaleX(0)'},{transform:'scaleX(1)'}],{duration:430})
 if(wrong.length)b.append(bt('重做 '+wrong.length+' 道错题',()=>start(d.kind,wrong),'solid'))
 d.ids.forEach((id,i)=>{
 const q=pool[id],miss=q.correct!==d.answers[i],item=el('details'),evidence=el('div','','evidence')
 item.open=miss&&wrong[0]===id
 item.append(el('summary',(miss?'待复习':'正确')+' · '+q.number+'　'+q.stem),el('p','你的答案　'+(q.opts[d.answers[i]]||'未答')),el('strong','正确答案　'+q.opts[q.correct]))
 q.lines.forEach((l,n)=>evidence.append(el('p',l,n===q.ref||q.ref>=q.lines.length?'lit':'')))
 if(q.cn)evidence.append(el('p',q.cn,'cn'))
 item.append(bt('定位依据',()=>$('.lit',evidence)?.scrollIntoView({block:'center'})),evidence);b.append(item)
 })
}
function lobby(){
 const b=section(label[m]+' · 阅读与模考')
 function card(kind,heading,sub){
 const x=el('section','','test-card'),last=read(m+'last'+kind,null)
 x.append(el('h2',heading),el('p',sub,'note'),bt(read(m+'draft'+kind,null)?'继续答题':'开始作答',()=>start(kind),'solid'))
 if(last)x.append(bt('上次复盘',()=>results(last)))
 b.append(x)
 }
 b.append(bt(m==='ielts'?'进入雅思单科模考':'进入四级全真模考',()=>{modal.close();$('[data-view="'+(m==='ielts'?'mock':'cet4-mock')+'"]').click()},'solid'))
 card('short','阅读短测','原创双语精读配套 · 9 题 / 15 分钟')
 b.append(el('p','开始后持续计时，退出不暂停。离线关闭后下次打开结算。仅统计正确率。','note'),window.audioCheck())
}
export function studio(words,key,adapter){
 cloud=adapter
 scope=key+':studio:'
 try{
  noteDeviceId=localStorage.getItem(scope+'source')||uid()
  localStorage.setItem(scope+'source',noteDeviceId)
 }catch{noteDeviceId=uid()}
 lex=words;modal=el('dialog','','studio');document.body.append(modal)
 document.addEventListener('studio-synced',()=>{
   if(!modal.open)return
   modal.querySelectorAll('.reader textarea').forEach(t=>t.refresh?.())
   if(modal.querySelector('.day-poster'))report()
 })
 window.addEventListener('pagehide',flushNotes)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)flushNotes()})
 modal.onclose=()=>{flushNotes();clearInterval(tick);window.__vocabStopSpeech?.()}
 const flush=focusTools()
 for(const id of ['ielts','cet4']){
 const band=row()
 band.className='studio-band'
 for(const [name,en,fn] of [['精读练习','READ',reader],['模拟考试','EXAM',lobby],['今日报告','TODAY',report]]){
 const b=bt('',()=>{article=0;flush();open(fn)},'portal')
 b.append(el('small',en),el('strong',name),el('span','↗'));band.append(b)
 }
 $('#launch-'+id).before(band)
 }
}
