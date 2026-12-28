import {lobby,brief,workspace} from './desk.js';
import {speakingCoach} from './speaking-coach.js';
import listening from './mock-listening.json';
import {objectiveScore,writingScore,bandGap} from './mock-score.js';
import {analyzeAttempt,buildStudyPlan,writingFeedback,TYPE_INFO} from './mock-analysis.js';
import {countWords,getRow,storeRows} from './exam-library.js';
import {analyzeWriting,analyzeSpeaking} from './grading.js';
import {renderAiResult} from './ai-grading-ui.js';
const subjects = {listening:'听力',reading:'阅读',writing:'写作',speaking:'口语'};
const BUNDLES = {reading:'./exam-bundles/real-exam-reading.json', listening:'./exam-bundles/real-exam-listening.json', writing:'./exam-bundles/real-exam-writing.json', speaking:'./exam-bundles/real-exam-speaking.json'};
const legacyReadingIds = ['p1-low-138','p2-low-65','p3-low-158'];
let bundleCache = {};
const writing = [
  'Task 1 · Write at least 150 words. The table shows how commuters in Brookton travelled to work in 2000 and 2020 (percentage of all journeys). Summarise the information by selecting and reporting the main features, and make comparisons where relevant.\n\nMode                 2000       2020\nCar                     58%        41%\nPublic transport    25%        32%\nBicycle                  7%        18%\nWalking               10%          9%',
  'Task 2 · Write at least 250 words. Some people believe cities should make public transport free. Others believe the money would be better spent improving the quality of the service. Discuss both views and give your own opinion. Give reasons and include relevant examples.'
];
const criteria=['任务完成度／回应','连贯与衔接','词汇资源','语法多样性与准确性'];
let owner,entries,commit,timer,revision=0,subject='listening',cachedReading,mockRecorder=null;
const root=()=>document.getElementById('ex-mock');
const key=()=>`${owner()}:mock-v1/${subject}`;
const attempt=()=>entries()[key()];
function save(values){commit(key(),{...attempt(),...values,updatedAt:new Date().toISOString()});}
function node(tag,text){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;}
function action(text,fn){const e=node('button',text);e.type='button';e.className='secondary-button';e.onclick=fn;return e;}
function line(container,text){container.append(node('p',text));}
function notify(message){
 const el=document.getElementById('toast');
 if(!el)return;
 el.textContent=message;el.classList.add('show');
 clearTimeout(el.__mockTimer);
 el.__mockTimer=setTimeout(()=>el.classList.remove('show'),2200);
}
export function setupMock(getOwner,getEntries,write){owner=getOwner;entries=getEntries;commit=write;}
export function openMockSubject(id){ if(subjects[id]) subject=id; renderMock(); }

export function stopMock(){revision++;clearInterval(timer);if(mockRecorder&&mockRecorder.state==='recording'){try{mockRecorder.stop();}catch{}}mockRecorder=null;root()?.querySelectorAll('audio').forEach(a=>a.pause());}
function parseQuestionDetail(text,count,startN){
 const lines=String(text||'').split('\n').map(x=>x.trim()).filter(Boolean);
 const prompts={},options={},inline={};let current=null;
 const skip=/^(TRUE|FALSE|NOT GIVEN|YES|NO|Questions?\s|Choose |Complete |Write |In boxes|Do the following|Reading Passage|Which section|In boxes)/i;
 const skipPills=/^(TRUE|FALSE|NOT GIVEN|YES|NO)(\s+(TRUE|FALSE|NOT GIVEN|YES|NO))*$/i;
 const clean=(line)=>line.replace(/^[•\-*]\s*/,'').replace(/\b\d{1,2}\b/g,'___').replace(/\s+/g,' ').trim().slice(0,220);
 for(const line of lines){
  if(skipPills.test(line)||/^Questions?\s/i.test(line))continue;
  const lead=line.match(/^(\d{1,2})[\.\)]?\s+(.+)$/);
  if(lead&&+lead[1]>=startN&&+lead[1]<startN+count){
   current=+lead[1];prompts[current]=lead[2].slice(0,220);continue;
  }
  const inlineNums=[...line.matchAll(/(?<![0-9])(\d{1,2})(?![0-9])/g)].map(m=>+m[1]).filter(n=>n>=startN&&n<startN+count&&!prompts[n]);
  if(inlineNums.length&&!lead){
   for(const n of inlineNums){prompts[n]=clean(line);inline[n]=true;}
   current=inlineNums[inlineNums.length-1];continue;
  }
  const opt=line.match(/^([A-H])[\.\)]?\s+(.+)$/);
  if(opt&&current){options[current]=options[current]||{};options[current][opt[1]]=opt[2].slice(0,180);continue;}
  if(current&&!inline[current]&&!skip.test(line)&&prompts[current]&&prompts[current].length<200)prompts[current]=(prompts[current]+' '+line).slice(0,220);
 }
 const promptList=[],optionList=[];
 for(let i=0;i<count;i++){promptList.push(prompts[startN+i]||'');optionList.push(options[startN+i]||null);}
 return {prompts:promptList,options:optionList};
}
async function loadBundle(kind){
 if(!bundleCache[kind]){
  const res=await fetch(BUNDLES[kind]+'?v=mock',{cache:'no-cache'});
  if(!res.ok)throw Error('题库加载失败');
  bundleCache[kind]=(await res.json()).items;
 }
 return bundleCache[kind];
}
function randomN(list,n){
 const copy=[...list];
 for(let i=copy.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[copy[i],copy[j]]=[copy[j],copy[i]];}
 return copy.slice(0,Math.min(n,copy.length));
}
function splitWritingTasks(row){
 const text=String(row.text||'');
 const i2=text.indexOf('Task 2');
 if(i2<0)return {task1:text,task2:''};
 const task1=text.slice(0,i2).replace(/^Task 1\s*/i,'').trim();
 const task2=text.slice(i2).replace(/^Task 2\s*/i,'').trim();
 return {task1,task2};
}
const MISSING='__MISSING__';
function parseListeningAnswers(row){
 const raw=String(row.key||'').replace(/^Answer key\s*/i,'');
 const answers=new Array(40).fill(MISSING);
 let filled=0;
 for(const line of raw.split(/\n+/)){
  const m=line.match(/^(\d{1,2})\.\s*(.+)$/);
  if(!m)continue;
  const n=Number(m[1]);
  if(n<1||n>40)continue;
  let v=m[2];
  v=v.split(/The answer is|This is because|The (?:speaker|caller|question|context|word|phrase|number|name|reason|sentence)|because /i)[0];
  v=v.replace(/[.,;:]\s*$/,'').trim();
  if(v){answers[n-1]=v.replace(/\s+\/\s+/g,'|');filled++;}
 }
 return filled>=38?answers:null;
}
function parseListeningPaper(row){
 const answers=parseListeningAnswers(row);
 if(!answers)return null;
 return {title:`${row.sourceLabel||row.title} · ${String(row.title||'').slice(0,26)}`,text:String(row.questions||''),prompts:new Array(40).fill(''),keys:answers,audio:row.audioUrl||'',script:row.transcript||''};
}
function parseReadingPaper(items,ids){
 return ids.map((id,pi)=>{
  const row=items.find(r=>r.examId===id);
  if(!row)throw Error('阅读篇目缺失');
  const keys=row.key.split('\n').map(v=>v.replace(/^\d+\.\s*/,'')).filter(Boolean);
  const start=Number(row.questions.match(/Questions?\s+(\d+)/i)?.[1])||(pi===0?1:pi===1?14:27);
  const detail=parseQuestionDetail(row.questions,keys.length,start);
  return {title:row.title.split('（')[0],text:row.text+'\n\n'+row.questions,originalStart:start,questionText:row.questions,evidenceText:row.text,keys,prompts:detail.prompts,options:detail.options};
 });
}
async function pickSelection(subj){
 if(subj==='reading'){const items=await loadBundle('reading');const picked=[1,14,27].map(start=>{
   const pool=items.filter(row=>Number(row.questions?.match(/Questions?\s+(\d+)/i)?.[1])===start &&
    String(row.key||'').split('\n').filter(x=>x.trim()).length===(start===27?14:13));
   return randomN(pool,1)[0];
  });return {readingIds:picked.map(x=>x.examId)};}
 if(subj==='writing'){const items=(await loadBundle('writing')).filter(x=>x.image);const picked=randomN(items,1);return {writingId:picked[0]?.examId||''};}
 if(subj==='listening'){const items=await loadBundle('listening');const picked=randomN(items,1);return {listeningId:picked[0]?.examId||''};}
 if(subj==='speaking'){const items=await loadBundle('speaking');const picked=randomN(items,1);return {speakingId:picked[0]?.examId||''};}
 return null;
}
async function buildPaper(subj,sel){
 if(subj==='reading'){const items=await loadBundle('reading');return parseReadingPaper(items,sel.readingIds);}
 if(subj==='writing'){
  const items=await loadBundle('writing');const row=items.find(x=>x.examId===sel.writingId);
  if(!row)throw Error('写作题缺失');
  const split=splitWritingTasks(row);
  if(!split.task2)throw Error('写作题不完整');
  return [{title:'Task 1',text:split.task1||'Task 1 作文',prompts:['英文作答'],image:row.image||'',imageNote:row.imageNote||''},{title:'Task 2',text:split.task2,prompts:['英文作答']}];
 }
 if(subj==='listening'){const items=await loadBundle('listening');const row=items.find(x=>x.examId===sel.listeningId);if(!row)throw Error('听力题缺失');const paper=parseListeningPaper(row);if(!paper)throw Error('听力题解析失败');return [paper];}
 if(subj==='speaking'){const items=await loadBundle('speaking');const row=items.find(x=>x.examId===sel.speakingId);if(!row)throw Error('口语题缺失');return [{title:`${row.sourceLabel||row.title} · ${String(row.title||'').slice(0,40)}`,text:String(row.text||''),prompts:[],speaking:true}];}
 return null;
}
async function legacyPaper(){
 if(subject==='listening')return listening.map((p,i)=>({title:p.title,audio:`./mock/listening-${i+1}.m4a`,prompts:p.questions.map(q=>q.prompt),keys:p.questions.map(q=>q.key),script:p.script||''}));
 if(subject==='writing')return writing.map((text,i)=>({title:`Task ${i+1}`,text,prompts:['英文作答']}));
 const res=await fetch('./exam-bundles/real-exam-reading.json');if(!res.ok)throw Error('题库暂不可用');const data=await res.json();
 return parseReadingPaper(data.items,legacyReadingIds);
}
async function paper(){
 const sel=attempt()?.paper;
 if(sel){try{return await buildPaper(subject,sel);}catch{/* 回退到旧题 */}}
 return legacyPaper();
}
function reviewWriting(box,a,parts){
 const form=node('form');line(form,'按 IELTS 写作描述分别评阅两篇作文。每项选 0–9 分，可由老师评阅或自行对照。');const link=node('a','查看 IELTS 官方评分标准');link.href='https://ielts.org/take-a-test/your-results/ielts-scoring-in-detail';link.target='_blank';link.rel='noopener';form.append(link);
 const marks=[];
 (parts||[]).forEach((p,i)=>{form.append(node('h3',p?.title||`Task ${i+1}`),node('pre',p?.text||''),node('pre',a.answers[i]||'（未作答）'));for(const criterion of criteria){const label=node('label',criterion);const select=node('select');select.required=true;select.add(new Option('请选择',''));for(let n=0;n<=9;n++)select.add(new Option(n,n));select.value=a.marks?.[marks.length]??'';marks.push(select);label.append(select);form.append(label);}});
 const submit=node('button','计算写作估分');submit.className='secondary-button';form.append(submit);form.onsubmit=e=>{e.preventDefault();const grades=marks.map(s=>s.value===''?null:Number(s.value));const band=writingScore(grades);if(band===null)return;save({marks:grades,band});renderMock();};box.append(form);
}
function compactHistory(history){
 return history.slice(0,10).map((h,i)=>i<3?h:{at:h.at,subject:h.subject,band:h.band,raw:h.raw,total:h.total,wrong:h.wrong});
}
function allHistory(){
 const out=[];
 for(const subj of ['listening','reading','writing','speaking']){
  const entry=entries()[`${owner()}:mock-v1/${subj}`];
  for(const h of entry?.history||[])out.push({...h,subject:subj});
 }
 return out.sort((x,y)=>y.at-x.at);
}
function closeHistoryModal(){
 document.querySelectorAll('.mock-history-modal').forEach(el=>el.remove());
}
function openHistoryModal(record){
 closeHistoryModal();
 const wrap=node('div');wrap.className='mock-history-modal';
 const panel=node('div');panel.className='mock-history-panel';
 const head=node('div');head.className='mock-history-head';
 head.append(node('h3',`${subjects[record.subject]||record.subject} · ${new Date(record.at).toLocaleString('zh-CN')}`));
 const close=action('关闭',closeHistoryModal);head.append(close);panel.append(head);
 panel.append(node('p',`Band ${Number(record.band).toFixed(1)} · 答对 ${record.raw??'-'}/${record.total??'-'} · 错 ${record.wrong??'-'} 题`));
 if(record.byPart?.length){
  panel.append(node('h4','分篇/分段正确率'));
  const t=node('table');t.className='analysis-table';
  const tr=node('tr');['部分','答对/总','正确率'].forEach(x=>tr.append(node('th',x)));t.append(tr);
  record.byPart.forEach(p=>{const rate=p.total?Math.round(p.correct/p.total*100):0;const row=node('tr');row.append(node('td',`${record.subject==='reading'?'Passage':'Part'} · ${p.title}`),node('td',`${p.correct}/${p.total}`),node('td',`${rate}%`));t.append(row);});
  panel.append(t);
 }
 if(record.byType?.length){
  panel.append(node('h4','题型正确率'));
  const t=node('table');t.className='analysis-table';
  const tr=node('tr');['题型','错/总','正确率'].forEach(x=>tr.append(node('th',x)));t.append(tr);
  record.byType.forEach(p=>{const tr2=node('tr');tr2.append(node('td',p.label),node('td',`${p.wrong}/${p.total}`),node('td',`${100-Math.round(p.wrong/p.total*100)}%`));t.append(tr2);});
  panel.append(t);
 }
 if(record.wrongItems?.length){
  const d=node('details');d.append(node('summary',`错题解析（${record.wrongItems.length} 题）`));
  record.wrongItems.forEach(w=>{const sec=node('div');sec.className='wrong-item';sec.append(node('strong',`第 ${w.index} 题`));if(w.prompt)line(sec,`题目：${w.prompt}`);line(sec,`你的答案：${w.answer||'（空）'}　正确答案：${w.key}${w.keyText?`（${w.key.split('|')[0]}. ${w.keyText}）`:''}`);sec.append(node('small',`错因：${w.reason}`));if(w.evidence){const ev=node('div');ev.append(node('span',`${w.evidenceLabel||'原文定位'}：${w.evidence}`));const jump=action('查看原文片段',()=>openPassageModal({title:'原文片段（历史记录）',text:'',highlight:w.evidence}));jump.className='secondary-button passage-link';ev.append(jump);sec.append(ev);}d.append(sec);});
  panel.append(d);
 }else{
  line(panel,'这次模考没有保存详细错题（旧版本记录），只保留成绩汇总。');
 }
 wrap.append(panel);
 wrap.onclick=(e)=>{if(e.target===wrap)closeHistoryModal();};
 document.body.append(wrap);
}
function renderRecentHistory(box){
 const history=allHistory().slice(0,3);
 if(!history.length)return;
 const card=node('section');card.className='metric-card';
 card.append(node('h3','最近 3 次模考分析'));
 history.forEach(h=>{
  const item=node('div');item.className='history-item';
  item.append(node('strong',`${subjects[h.subject]||h.subject} · Band ${Number(h.band).toFixed(1)} · 答对 ${h.raw??'-'}/${h.total??'-'} · 错 ${h.wrong??'-'}`));
  if(h.byPart?.length){const best=h.byPart.map(p=>`${p.correct}/${p.total}`).join(' · ');line(item,`分篇：${best}`);}
  if(h.byType?.length){const weak=h.byType.filter(t=>t.wrong>0).slice(0,2).map(t=>`${t.label} ${t.wrong}/${t.total}`);if(weak.length)line(item,`弱项：${weak.join('、')}`);}
  const ops=node('div');ops.className='history-ops';
  ops.append(action('查看分析',()=>openHistoryModal(h)));
  ops.append(action('重做这套题',()=>{if(!window.confirm('重置该科目的本次作答并重新开始？历史成绩会保留。'))return;subject=h.subject;const k2=`${owner()}:mock-v1/${subject}`;commit(k2,{...(entries()[k2]||{}),end:Date.now()+(subject==='writing'?60:subject==='speaking'?14:subject==='reading'?60:30)*60000,answers:[],done:false,marks:null,band:null,speechTranscript:"",speakingDuration:0,speakingBand:null,speakingMarks:null,played:[]});renderMock();}));
  item.append(ops);
  card.append(item);
 });
 box.append(card);
}
function renderHistory(box,history){
 if(!history||!history.length)return;
 const details=node('details');details.append(node('summary',`最近模考记录（${history.length} 次）`));
 history.slice(0,8).forEach(h=>line(details,`${new Date(h.at).toLocaleDateString('zh-CN')} · ${subjects[h.subject]||h.subject} · Band ${Number(h.band).toFixed(1)} · 错 ${h.wrong}/${h.total}`));
 box.append(details);
}
function closePassageModal(){document.querySelectorAll('.passage-modal').forEach(el=>el.remove());}
function findQuoteIndex(source,quote){
 const words=String(quote||'').split(/\s+/).filter(Boolean).slice(0,8);
 if(!words.length)return -1;
 const pattern=words.map(w=>w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('\\s+');
 const m=new RegExp(pattern,'i').exec(String(source||''));
 return m?m.index:-1;
}
function openPassageModal({title,text,highlight}){
 closePassageModal();
 const wrap=node('div');wrap.className='passage-modal';
 const panel=node('div');panel.className='passage-panel';
 const head=node('div');head.className='passage-head';
 head.append(node('h3',title||'原文'));
 head.append(action('关闭',closePassageModal));
 panel.append(head);
 const body=node('div');body.className='passage-body';
 const source=String(text||''),quote=String(highlight||'').trim();
 let mark=null;
 if(source){
  const idx=quote?findQuoteIndex(source,quote):-1;
  if(idx>=0){
   body.append(node('span',source.slice(0,idx)));
   mark=node('mark');mark.textContent=source.slice(idx,idx+Math.max(quote.length,60));
   body.append(mark,node('span',source.slice(idx+Math.max(quote.length,60))));
  }else{
   body.append(node('span',source));
  }
 }else if(quote){
  mark=node('mark');mark.textContent=quote;body.append(mark);
 }
 panel.append(body);
 if(!source&&!quote)line(panel,'（这次考试没有保存原文）');
 wrap.append(panel);
 wrap.onclick=(e)=>{if(e.target===wrap)closePassageModal();};
 document.body.append(wrap);
 if(mark)setTimeout(()=>{try{mark.scrollIntoView({block:'center',behavior:'smooth'});}catch{}},80);
 return wrap;
}
function renderObjectiveReport(box,subject,parts,keys,a,score){
 const analysis=analyzeAttempt({subject,parts,answers:a.answers,keys,played:a.played});
 const validTotal=score.validTotal??keys.length;const pct=validTotal?Math.round(score.raw/validTotal*100):0;
 const card=node('section');card.className='metric-card';
 card.classList.add('result-report');card.append(node('h3',`${subjects[subject]}估分 Band ${score.band.toFixed(1)}`));
 line(card,`答对 ${score.raw} / ${validTotal}（${pct}%）${score.scaled?`，折算 ${score.scaledRaw}/40`:''}${score.missing?`（另有 ${score.missing} 题原题答案缺失，不计入）`:''}，错 ${analysis.wrong.length} 题。Band 按官方换算表估算，正式考试分界会随试卷变化。`);
 const target=score.band<6?6:score.band<7?6.5:7.5;
 const gap=bandGap(score,subject,target);
 if(gap)line(card,gap.reached?`已达到 ${target.toFixed(1)} 档，下一档可冲 ${Math.min(9,target+0.5).toFixed(1)}。`:`按练习换算表，${target.toFixed(1)} 分约需答对 ${gap.need} 题，你差 ${gap.gap} 题。`);
 if(analysis.byPart.length>1){
  card.append(node('h4',subject==='reading'?'分篇正确率':'分段正确率'));
  const pt=node('table');pt.className='analysis-table';
  const ph=node('tr');['部分','答对/总','正确率'].forEach(x=>ph.append(node('th',x)));pt.append(ph);
  analysis.byPart.forEach((p,pi)=>{const rate=p.total?Math.round(p.correct/p.total*100):0;const tr=node('tr');tr.append(node('td',`${subject==='reading'?'Passage':'Part'} ${pi+1} · ${String(p.title||'').slice(0,36)}`),node('td',`${p.correct}/${p.total}`),node('td',`${rate}%`));pt.append(tr);});
  card.append(pt);
 }
 if(analysis.byType.length){
  card.append(node('h4','题型正确率'));
  const table=node('table');table.className='analysis-table';
  const head=node('tr');['题型','错/总','正确率','建议'].forEach(h=>head.append(node('th',h)));table.append(head);
  analysis.byType.forEach(t=>{const tr=node('tr');tr.append(node('td',t.label),node('td',`${t.wrong}/${t.total}`),node('td',`${100-t.rate}%`),node('td',t.advice.length>60?t.advice.slice(0,60)+'…':t.advice));table.append(tr);});
  card.append(table);
 }
 const details=node('details');details.open=false;details.append(node('summary',`错题解析（${analysis.wrong.length} 题，点击展开）`));
 if(!analysis.wrong.length)line(details,'全部答对 ✓ 可以尝试提高语速或缩短时间。');
 analysis.byPart.forEach((p,pi)=>{
  const wrongHere=analysis.wrong.filter(w=>w.part===pi);
  if(!wrongHere.length)return;
  details.append(node('h4',`${subject==='reading'?'Passage':'Part'} ${pi+1}（错 ${wrongHere.length} 题）`));
  wrongHere.forEach(w=>{
   const sec=node('div');sec.className='wrong-item';
   sec.append(node('strong',`第 ${w.index} 题 · ${TYPE_INFO[w.type]?.label||w.type}`));
   if(w.prompt)line(sec,`题目：${w.prompt}`);
   line(sec,`你的答案：${w.answer||'（空）'}　正确答案：${String(w.key).includes('__MISSING__')?'（原题答案缺失，计入错题）':w.key.split('|').join(' / ')}${w.keyText?`（${w.key.split('|')[0]}. ${w.keyText}）`:''}`);
   sec.append(node('small',`错因：${w.reason}`));
   if(w.evidence){
    const ev=node('div');ev.append(node('span',`${w.evidenceLabel||'原文定位'}：${w.evidence}`));
    const part=parts[w.part];
    const jump=action('查看原文',()=>openPassageModal({title:`${subject==='reading'?'Passage':'Part'} ${w.part+1} · ${String(part?.title||'').slice(0,40)}`,text:part?.evidenceText||part?.script||part?.text||'',highlight:w.evidence}));
    jump.className='secondary-button passage-link';
    ev.append(jump);sec.append(ev);
   }
   details.append(sec);
  });
 });
 card.append(details);
 const src=node('details');
 src.append(node('summary','查看原文 / 听力原文（核对用）'));
 analysis.byPart.forEach((p,pi)=>{const part=parts[pi];const txt=part.script||part.evidenceText||part.text||'';if(!txt)return;const d=node('details');d.append(node('summary',`${subject==='reading'?'Passage':'Part'} ${pi+1} · ${String(part.title||'').slice(0,40)}`));d.append(node('pre',txt.length>8000?txt.slice(0,8000)+'…':txt));src.append(d);});
 if(src.querySelector('details'))card.append(src);
 const plan=buildStudyPlan({subject,analysis});
 card.append(node('h4','怎么改：下一步建议'));
 const ul=node('ul');plan.forEach(p=>{const li=node('li');li.append(node('strong',p.title));li.append(node('div',p.detail));ul.append(li);});card.append(ul);
 box.append(card);
 const record={at:a.end,subject,band:score.band,raw:score.raw,total:score.validTotal??keys.length,scaledRaw:score.scaledRaw??score.raw,wrong:analysis.wrong.length,
  byType:analysis.byType.map(t=>({label:t.label,wrong:t.wrong,total:t.total})),
  byPart:analysis.byPart.map(p=>({title:String(p.title||'').slice(0,40),correct:p.correct,total:p.total})),
  wrongItems:analysis.wrong.map(w=>({index:w.index,prompt:(w.prompt||'').slice(0,120),answer:(w.answer||'').slice(0,60),key:String(w.key||'').slice(0,80),reason:(w.reason||'').slice(0,90),evidence:(w.evidence||'').slice(0,180),evidenceLabel:w.evidenceLabel||'',keyText:(w.keyText||'').slice(0,140)}))};
 const history=[...(a.history||[])];
 if(!history.some(h=>h.at===record.at)){history.unshift(record);save({history:compactHistory(history)});}
 return analysis;
}
async function renderSpeakingReport(box,a,parts){
 const ticket=revision,person=owner();
 const active=()=>revision===ticket&&owner()===person&&attempt()?.end===a.end;
 const card=node('section');card.className='metric-card';
 card.append(node('h3',a.speakingBand!=null?`口语估分 Band ${Number(a.speakingBand).toFixed(1)}（自评）`:'口语已交卷 · AI 评分'));
 if(a.speakingDuration)line(card,`本次录音时长：约 ${Math.round(a.speakingDuration)} 秒`);
 try{
  const old=await getRow('recordings',`mock-speaking:${owner()}:${a.end}`);
  if(old){const audio=document.createElement('audio');audio.controls=true;audio.src=URL.createObjectURL(old.blob);card.append(audio);}
 }catch{}
 if(!active())return;
 const panel=node('div');panel.className='speaking-score';card.append(panel);
 const manual=speakingCoach(panel,{transcript:a.speechTranscript,duration:a.speakingDuration,
  part:parts.map(p=>[p.title,p.text,p.prompt,p.questions].filter(Boolean).join(' ')).join('\n'),
  source:'模考',active,onEdit:value=>save({speechTranscript:value})});
 const criteria=['流利度与连贯','词汇多样性','语法准确性','发音与清晰度'];
 const selects=criteria.map((c,i)=>{
  const label=node('label',c);
  const select=node('select');
  select.add(new Option('请选择',''));
  for(let n=0;n<=9;n++)select.add(new Option(n,n));
  if(Array.isArray(a.speakingMarks)&&a.speakingMarks[i]!==undefined&&a.speakingMarks[i]!=='')select.value=String(a.speakingMarks[i]);
  label.append(select);manual.append(label);return select;
 });
 manual.append(action(a.speakingBand!=null?'更新自评':'保存自评',()=>{
  if(selects.some(sel=>sel.value==='')){notify('请为四项评分都选择分数');return;}
  const marks=selects.map(sel=>Number(sel.value));
  const band=Math.round((marks.reduce((x,y)=>x+y,0)/4)*2)/2;
  save({speakingMarks:marks,speakingBand:band});
  notify(`口语自评已保存：Band ${band.toFixed(1)}`);renderMock();
 }));
 const analysis=analyzeSpeaking('',a.speakingDuration||0,a.speakingMarks);
 analysis.tips.forEach(tip=>line(manual,'• '+tip));
 box.append(card);
 if(a.speakingBand!=null){
  const record={at:a.end,subject:'speaking',band:a.speakingBand,raw:null,total:null,wrong:null};
  const history=[...(a.history||[])];
  if(!history.some(h=>h.at===record.at)){history.unshift(record);save({history:history.slice(0,10)});}
 }
}
function renderWritingReport(box,a){
 const fb=writingFeedback(a.answers||[]);
 const card=node('section');card.className='metric-card';
 card.append(node('h3',a.band==null?'写作已交卷 · 待评阅':`写作估分 Band ${a.band.toFixed(1)}`));
 fb.forEach(f=>{line(card,`Task ${f.task}：${f.words} 词（最低 ${f.min} 词）${f.enough?'✓':'⚠'}`);line(card,f.tips.join(' '));});
 const grade=node('div');grade.className='grading-card';
 (a.answers||[]).forEach((text,i)=>{if(!text||text.split(/\s+/).filter(Boolean).length<40)return;const g=analyzeWriting(text,i+1);const h=node('h4',`Task ${i+1} 智能分析：估分约 Band ${g.band.toFixed(1)}`);grade.append(h);line(grade,`${g.words} 词 · ${g.sentences} 句 · 平均 ${g.avgSentence} 词/句 · 不同实词 ${g.uniqueWords} · 连接词 ${g.linkers}`);g.tips.forEach(tip=>line(grade,'• '+tip));});
 if(grade.childNodes.length){line(grade,'（本地文本分析估算，非官方评分）');card.append(grade);}
 const aiButtons=node('div');aiButtons.className='ai-buttons';
 (a.answers||[]).forEach((text,i)=>{
  if(!text||text.split(/\s+/).filter(Boolean).length<40)return;
  const resultBox=node('div');resultBox.className='ai-task-result';
  const btn=action(`AI 批改 Task ${i+1}（登录可用）`,async()=>{
   if(!window.__aiGrade){notify('AI 批改暂不可用');return;}
   btn.disabled=true;btn.textContent='AI 批改中…';
   try{
    const data=await window.__aiGrade({kind:'writing',task:i+1,prompt:`Task ${i+1} 题目见本次模考试卷`,text});
    renderAiResult(resultBox,data,{essay:text});
    window.__recordAiGrade?.({at:Date.now(),kind:'writing',band:Number(data.band||0),source:'模考',summary:(data.summary||'').slice(0,80)});
    btn.textContent=`AI 批改 Task ${i+1}`;
   }catch(error){notify('AI 批改失败：'+(error.message||'请稍后再试'));btn.disabled=false;btn.textContent=`AI 批改 Task ${i+1}`;}
  });
  aiButtons.append(btn,resultBox);
 });
 if(aiButtons.childNodes.length){card.append(node('h4','AI 批改'),aiButtons);}
 box.append(card);
 if(a.band!=null){
  const record={at:a.end||Date.now(),subject:'writing',band:a.band,raw:null,total:null,wrong:null};
  const history=[...(a.history||[])];
  if(!history.some(h=>h.at===record.at)){history.unshift(record);save({history:history.slice(0,10)});}
 }
}
export async function renderMock(){
 stopMock();closeHistoryModal();closePassageModal();const ticket=revision,person=owner(),box=root();box.replaceChildren();
 lobby(box,subject,subjects,id=>{subject=id;renderMock()});
 const minutes=subject==='listening'?30:subject==='writing'?60:subject==='speaking'?14:60;
 const a=attempt();
 if(!a){brief(box,subject,minutes,action('开始考试',async e=>{e.currentTarget.disabled=true;try{let sel=null,built=null;try{sel=await pickSelection(subject);built=sel?await buildPaper(subject,sel):null;}catch{}if(revision!==ticket||owner()!==person)return;save({end:Date.now()+minutes*60000,answers:[],done:false,played:[],paper:built?sel:null});renderMock();}catch{if(revision===ticket){renderMock();line(box,'试卷加载失败，请检查网络后重试。');}}}));renderRecentHistory(box);return;}
 let parts;try{parts=await paper();}catch{if(ticket===revision)box.append(action('加载失败，重新读取',renderMock));return;}if(ticket!==revision||owner()!==person)return;
 const keys=parts.flatMap(p=>p.keys||[]);
 if(a.done){
 if(subject==='writing'){renderWritingReport(box,a);renderRecentHistory(box);reviewWriting(box,a,parts);}
 else if(subject==='speaking'){await renderSpeakingReport(box,a,parts);if(ticket!==revision||person!==owner())return;renderRecentHistory(box);}
 else{const score=objectiveScore(a.answers,keys,subject);renderObjectiveReport(box,subject,parts,keys,a,score);renderRecentHistory(box);}
 box.append(action('重新作答',()=>{if(!window.confirm('重新作答将替换本次模考记录，继续吗？'))return;save({end:Date.now()+minutes*60000,done:false,answers:[],flags:[],marks:null,band:null,speechTranscript:"",speakingDuration:0,speakingBand:null,speakingMarks:null,played:[]});renderMock();}));return;}
 const clock=node('strong');box.append(clock);
 let finishing=false,recordingDone=null;
 const finish=async()=>{
  if(finishing||person!==owner()||revision!==ticket)return;
  finishing=true;
  if(recordingDone){
   if(mockRecorder?.state==='recording')mockRecorder.stop();
   await recordingDone;
   if(person!==owner()||revision!==ticket)return;
  }
  save({done:true});renderMock();
 };
 const tick=()=>{const seconds=Math.ceil((a.end-Date.now())/1000);if(seconds<=0){finish();return;}clock.dataset.low=String(seconds<=300);clock.dataset.warn=String(seconds<=600);clock.textContent=`剩余 ${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`;};
 if(a.end<=Date.now()){finish();return;}tick();timer=setInterval(tick,1000);
 const RATE_KEY="vocab-ielts-listen-rate";
 const RATES=[0.5,0.6,0.75,0.9,1,1.25,1.5,1.75,2];
 const readRate=()=>{let v=0.9;try{v=Number(localStorage.getItem(RATE_KEY))||0.9;}catch{};return RATES.includes(v)?v:0.9;};
 let listenSpeed=readRate();
 const speedWrap=node('label');speedWrap.className='listen-speed';speedWrap.append(node('span','语速 '));
 const speedSelect=node('select');
 for(const r of RATES)speedSelect.add(new Option(r+'×',String(r)));
 speedSelect.value=String(listenSpeed);
 speedSelect.onchange=()=>{listenSpeed=Number(speedSelect.value);try{localStorage.setItem(RATE_KEY,speedSelect.value);}catch{};box.querySelectorAll('audio').forEach(a=>{a.playbackRate=listenSpeed;});};
 speedWrap.append(speedSelect);
 if(subject==='listening')box.append(speedWrap);

 let index=0;parts.forEach((p,part)=>{const group=node('section');group.className='metric-card';group.append(node('h3',`${part+1}. ${p.title}`));if(p.text)group.append(node('pre',p.text));if(p.image){const img=node('img');img.src=p.image;img.alt='Task 1 chart';img.className='mock-writing-image';group.append(img);if(p.imageNote){const cap=node('small',p.imageNote);cap.className='image-note';group.append(cap);}}
 if(p.audio){
   const audio=window.__vocabCreateAudio?window.__vocabCreateAudio(p.audio,'audio/mp4'):node('audio');
   if(!audio.querySelector('source')&&!audio.src)audio.src=p.audio;
   audio.preload='metadata';audio.playsInline=true;audio.setAttribute('playsinline','');audio.setAttribute('webkit-playsinline','');audio.playbackRate=listenSpeed;audio.hidden=true;
   const showFallback=()=>{audio.hidden=false;audio.controls=true;fallback.hidden=false;play.disabled=false;delete audio.dataset.active;play.textContent='播放失败，点击重试';};
   const play=action('播放本段录音',async()=>{
     if(box.querySelector('audio[data-active]'))return;
     window.__vocabStopSpeech?.();
     play.disabled=true;audio.dataset.active='1';
     try{
       const start=window.__vocabPlayAudio||((el)=>el.play());
       await start(audio);
       if(revision===ticket)save({played:[...new Set([...attempt().played,part])]});
     }catch(error){window.__diag?.('mock-audio',(error&&(error.message||error.name))||'play-failed');showFallback();}
   });
   const fallback=action('语音合成朗读',()=>{
     if(!window.__vocabSpeakLong){notify('此设备不支持语音合成，可点播放器直接播放录音');return;}
     audio.hidden=false;audio.controls=true;
     window.__vocabSpeakLong(p.script||'',listenSpeed,null,()=>{fallback.textContent='语音合成朗读';},error=>{notify('语音合成失败，可点播放器直接播放录音');window.__diag?.('speech',(error&&error.error)||'failed');});
     fallback.textContent='朗读中…';
   });
   fallback.hidden=true;
   audio.onended=()=>{delete audio.dataset.active;play.textContent='本段已播放';};
   audio.onerror=()=>{window.__diag?.('mock-audio','media-error');showFallback();};
   if(a.played.includes(part)){play.disabled=true;play.textContent='本段已播放';}
   group.append(audio,play,fallback);
 }
 p.prompts.forEach(prompt=>{const i=index++;const label=node('label',subject==='writing'?prompt:(prompt?`${i+1}. ${prompt}`:`第 ${i+1} 题（见上方题目）`));const input=node(subject==='writing'?'textarea':'input');input.value=a.answers[i]||'';label.append(input);group.append(label);const counter=node('small');if(subject==='writing'){input.rows=10;group.append(counter);counter.textContent=`${countWords(input.value)} 词`;}
 input.oninput=()=>{if(person!==owner()||ticket!==revision)return;if(Date.now()>=a.end){finish();return;}const answers=[...attempt().answers];answers[i]=input.value;save({answers});counter.textContent=`${countWords(input.value)} 词`;};});box.append(group);});
 if(subject==='speaking'){
  const rec=node('div');rec.className='mock-speaking-record';
  line(rec,'口语模考建议全程录音；交卷后核对英文转写，提交 AI 评分。');
  const audio=document.createElement('audio');audio.controls=true;
  const recId=`mock-speaking:${owner()}:${a.end}`;
  getRow('recordings',recId).then(old=>{if(old&&revision===ticket&&owner()===person){audio.src=URL.createObjectURL(old.blob);rec.append(audio);}}).catch(()=>{});
  const record=action('开始录音',async()=>{
   if(finishing)return;
   record.disabled=true;
   if(mockRecorder?.state==='recording'){mockRecorder.stop();return;}
   let stream,mockRecognition=null,mockTranscript='',complete;
   try{
    stream=await navigator.mediaDevices.getUserMedia({audio:true});
    if(finishing||revision!==ticket||owner()!==person){stream.getTracks().forEach(t=>t.stop());return;}
    const media=new MediaRecorder(stream),chunks=[];
    mockRecorder=media;const mockRecStart=Date.now();
    const SpeechRec=window.SpeechRecognition||window.webkitSpeechRecognition;
    if(SpeechRec){
     try{
      mockRecognition=new SpeechRec();mockRecognition.lang='en-GB';mockRecognition.continuous=true;mockRecognition.interimResults=false;
      mockRecognition.onresult=e=>{for(let i=e.resultIndex;i<e.results.length;i++){const r=e.results[i];if(r.isFinal)mockTranscript+=r[0].transcript+' ';}};
      mockRecognition.onerror=()=>{};
      mockRecognition.start();
     }catch{mockRecognition=null;}
    }
    media.ondataavailable=e=>chunks.push(e.data);
    media.onstop=async()=>{
     stream.getTracks().forEach(t=>t.stop());
     record.disabled=true;
     const stopped=Date.now();
     if(mockRecognition){
      const done=new Promise(resolve=>{mockRecognition.onend=resolve;setTimeout(resolve,1200);});
      try{mockRecognition.stop();await done;}catch{}
     }
     if(mockRecorder===media)mockRecorder=null;
     const blob=new Blob(chunks,{type:media.mimeType});
     const seconds=Math.max(1,Math.round((stopped-mockRecStart)/1000));
     try{
      await storeRows('recordings',[{id:recId,blob}]);
      if(revision===ticket&&owner()===person){save({speakingDuration:seconds,speechTranscript:mockTranscript.trim()});audio.src=URL.createObjectURL(blob);rec.append(audio);record.textContent='重新录音';notify(mockTranscript.trim()?'录音与转写已保存，交卷后可用 AI 评分':'录音已保存，交卷后可补充英文回答并评分');}
     }catch{if(revision===ticket)notify('录音保存失败');}
     finally{record.disabled=false;complete();recordingDone=null;}
    };
    media.start();record.disabled=false;record.textContent='停止录音';
    recordingDone=new Promise(resolve=>{complete=resolve;});
   }catch{notify('无法录音（请检查麦克风权限），也可以交卷后输入英文回答评分');}
  });
  rec.append(record);box.append(rec);
 }
 workspace({papers:parts,box,clock,subject,name:subjects[subject],finish,attempt:a,save,exit:()=>{
   stopMock();box.replaceChildren();lobby(box,subject,subjects,id=>{subject=id;renderMock()});
   const resume=action('继续模考',renderMock);resume.className='primary-button';
   line(box,subjects[subject]+' · 已暂时退出，倒计时仍在继续。');box.append(resume);
 }});
}
