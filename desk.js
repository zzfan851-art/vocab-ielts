const el=(tag,cls,text)=>{let e=document.createElement(tag);e.className=cls;if(text!=null)e.textContent=text;return e}
const btn=(text,fn,cls='softkey')=>{let e=el('button',cls,text);e.type='button';e.onclick=fn;return e}
const symbols={
listening:'M3 15v-3a9 9 0 0 1 18 0v3M3 13h4v7H5q-2 0-2-2ZM21 13h-4v7h2q2 0 2-2Z',
reading:'M2 5q5-2 10 1 5-3 10-1v14q-5-2-10 1-5-3-10-1ZM12 6v14',
writing:'M4 20l1-5L17 3l4 4-12 12ZM14 6l4 4M13 21h8',
speaking:'M9 5a3 3 0 016 0v6a3 3 0 01-6 0ZM5 11a7 7 0 0 0 14 0M12 18v4M9 22h6'}
export function lobby(box,subject,subjects,pick){
 const row=el('div','subjects')
 for(const [id,name] of Object.entries(subjects)){
 const button=btn('',()=>pick(id),'subject')
 button.setAttribute('aria-pressed',String(subject===id))
 button.innerHTML='<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round"><path d="'+symbols[id]+'"/></svg><b>'+name+'</b><small>'+id.toUpperCase()+'</small>'
 row.append(button)
 }
 box.append(row)
}
export function brief(box,subject,minutes,start){
 const detail={listening:['听力','听录音，按题号填写答案。开始前请检查设备音量。','按段播放'],reading:['阅读','阅读三篇文章，按题目要求填写答案。建议每篇用时 20 分钟。','3 篇文章'],writing:['写作','先浏览两道题。建议小作文用时 20 分钟，大作文用时 40 分钟。','2 项任务'],speaking:['口语','阅读提示并录音作答。请先确认麦克风可用。','本机录音']}[subject]
 const panel=el('section','prep')
 const left=el('div','')
 left.append(el('small','eyebrow','IELTS   /   '+subject.toUpperCase()),el('h2','',detail[0]+'模拟考试'),el('p','',detail[1]),el('small','limit','退出后继续计时，到时自动交卷。成绩仅供练习参考。'))
 const right=el('div','ready')
 start.className='primary-button';start.textContent='开始模考　→'
 right.append(el('strong','',minutes+' 分钟'),el('span','',detail[2]),start)
 if(subject==='listening')right.append(window.audioCheck());panel.append(left,right);box.append(panel)
}
export function workspace({papers,box,clock,subject,name,finish,exit,attempt,save}){
 const groups=[...box.querySelectorAll(':scope > section.metric-card')],rec=box.querySelector('.mock-speaking-record'),speed=box.querySelector('.listen-speed')
 const desk=el('section','desk'),top=el('div','desk-top'),foot=el('div','desk-foot'),nav=el('div','desk-nav'),rail=el('div','rail'),grid=el('div','sheets')
 let flags=new Set(attempt.flags||[]),selected=0,current=0
 const meter=el('b','meter'),qty=el('span','qty'),all=[],parts=[]
 const map=el('div','numbers')
 function side(v){
 desk.dataset.side=v
 for(const b of rail.children)b.setAttribute('aria-pressed',String(b.dataset.side===v))
 }
 for(const [id,text] of [['paper','材料'],['answers',rec?'录音':'作答']]){
 const b=btn(text,()=>side(id));b.dataset.side=id;rail.append(b)
 }
 function update(){
 let total=0
 for(const [i,q] of all.entries()){
 const done=!!q.input.value.trim();if(done)total++
 q.key.classList.toggle('answered',done);q.key.classList.toggle('marked',flags.has(i))
 q.key.setAttribute('aria-current',String(i===current));q.key.title='第 '+(i+1)+' 题'+(done?' 已答':' 未答')+(flags.has(i)?' 已标记':'')
 q.mark.setAttribute('aria-pressed',String(flags.has(i)));const caption=flags.has(i)?'★ 已标记':'☆ 标记';if(q.mark.textContent!==caption)q.mark.textContent=caption
 }
 qty.textContent=all.length?'已答 '+total+' / '+all.length+'　标记 '+flags.size:'口语录音'
 meter.style.width=(all.length?100*total/all.length:0)+'%'
 }
 function show(part){
 selected=part
 parts.forEach((x,i)=>{x.group.hidden=i!==part;x.tab.setAttribute('aria-pressed',String(i===part))})
 }
 function go(i,focus=true){
 const q=all[i];if(!q)return
 current=i;show(q.part);side('answers');update()
 q.pane.scrollTop=Math.max(0,q.block.offsetTop-10)
 if(focus)q.input.focus({preventScroll:true})
 q.key.scrollIntoView({block:'nearest',inline:'nearest'})
 }
 groups.forEach((group,part)=>{
 const title=group.querySelector('h3'),paper=el('div','paper'),pane=el('div','answers')
 const source=papers[part]
 const full=source.questionText||(subject==='listening'?source.text:'')
 if(source.questionText)group.querySelector('pre').textContent=source.evidenceText
 const original=source.originalStart||1
 let instructions
 if(full){
 instructions=el('details','instructions')
 instructions.open=true
 instructions.append(el('summary','',source.questionText?'题干与选项 · 原题 '+original+'–'+(original+source.keys.length-1):'听力题干与选项'),el('div','question-copy',full))
 pane.append(instructions)
 }
 const start=all.length,tab=btn((subject==='writing'?'Task ':'Part ')+(part+1),()=>{show(part);side('paper');current=start;update()})
 nav.append(tab);parts.push({tab,group})
 for(const child of [...group.children]){
 if(child.tagName==='LABEL'){
 const i=all.length,input=child.querySelector('input,textarea'),counter=child.nextElementSibling
 const block=el('div','question'),head=el('div','question-head'),mark=btn('',()=>{flags.has(i)?flags.delete(i):flags.add(i);save({flags:[...flags]});update()},'mark')
 const key=btn(i+1,()=>go(i),'num')
 map.append(key)
 head.append(el('b','',subject==='writing'?'TASK '+(i+1):'第 '+(i+1)+' 题'),mark)
 input.placeholder=subject==='writing'?'在这里输入英文作文…':'填写答案'
 input.setAttribute('aria-label','第 '+(i+1)+' 题')
 if(instructions){
 const num=original+i-start
 const hint=btn('原题 '+num+' ↗',()=>{instructions.open=true;pane.scrollTop=0
 const copy=instructions.lastChild
 const range=document.createRange(),text=copy.firstChild
 const at=text.data.search(new RegExp('(?:^|\\n)'+num+'(?:[.)]|\\s)'))
 copy.scrollTop=0
 if(at>=0){range.setStart(text,at+1);range.setEnd(text,at+2);copy.scrollTop=range.getBoundingClientRect().top-copy.getBoundingClientRect().top-12}
 },'hint')
 head.insertBefore(hint,mark)
 if(child.firstChild.nodeType===3)child.firstChild.textContent=child.firstChild.textContent.replace(/^\d+\. /,'')
 }
 if(/^第 \d+ 题（见上方题目）$/.test(child.firstChild.textContent))child.firstChild.textContent=''
 block.append(head,child)
 if(counter?.tagName==='SMALL')block.append(counter)
 pane.append(block);all.push({part,pane,block,input,key,mark})
 let filled=!!input.value.trim();input.addEventListener('input',()=>{if(filled!==!!input.value.trim()){filled=!filled;update()}})
 input.addEventListener('focus',()=>{if(current===i)return;current=i;update();key.scrollIntoView({block:'nearest',inline:'nearest'})})
 if(input.tagName==='INPUT')input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();if(i+1<all.length)go(i+1);else confirmSubmit()}})
 }else if(child.parentNode===group)paper.append(child)
 }
 if(rec)pane.append(rec)
 if(speed&&part===0)paper.insertBefore(speed,title.nextSibling)
 if(subject==='listening')for(const b of paper.querySelectorAll('button'))paper.insertBefore(b,paper.querySelector('pre'))
 group.className='spread';group.append(paper,pane);grid.append(group)
 })
 function confirmSubmit(){
 const missing=all.filter(q=>!q.input.value.trim())
 const d=el('dialog','handin');desk.append(d)
 d.append(el('small','eyebrow','SUBMIT EXAM'),el('h2','',missing.length?'还有 '+missing.length+' 题未答':'确认交卷？'),el('p','',rec?'交卷会结束录音。':'已标记 '+flags.size+' 题。交卷后本次作答将锁定。'))
 const actions=el('div','hand-actions')
 actions.append(btn(missing.length?'检查未答题':'继续作答',()=>{d.close();if(missing.length)go(all.indexOf(missing[0]))}),btn('确认交卷',()=>{d.close();finish()},'primary-button'))
 d.append(actions);d.onclose=()=>d.remove();d.showModal()
 }
 const leave=btn('退出',()=>{if(confirm('本机保留当前作答，退出后倒计时继续。确定退出？'))exit()})
 const submit=btn('交卷',confirmSubmit,'primary-button')
 clock.className='clock'
 top.append(leave,el('strong','subject-name',name+'模考'),clock,submit)
 const line=el('div','thin');line.append(meter)
 const font=btn('Aa',()=>{desk.classList.toggle('larger');font.setAttribute('aria-pressed',String(desk.classList.contains('larger')))})
 font.title='切换材料字号';nav.append(font,rail)
 foot.append(qty,map)
 if(all.length)foot.append(btn('下一题',()=>current+1<all.length?go(current+1):confirmSubmit()))
 desk.append(top,line,nav,grid,foot)
 box.replaceChildren(desk);show(0);side('paper');update()
}
