import listening from './mock-listening.json';
import {objectiveScore,writingScore} from './mock-score.js';
import {countWords} from './exam-library.js';
const subjects = {listening:'听力',reading:'阅读',writing:'写作'};
const readingIds = ['p1-low-138','p2-low-65','p3-low-158'];
const writing = [
  'Task 1 · Write at least 150 words. The table shows how commuters in Brookton travelled to work in 2000 and 2020 (percentage of all journeys). Summarise the information by selecting and reporting the main features, and make comparisons where relevant.\n\nMode                 2000       2020\nCar                     58%        41%\nPublic transport    25%        32%\nBicycle                  7%        18%\nWalking               10%          9%',
  'Task 2 · Write at least 250 words. Some people believe cities should make public transport free. Others believe the money would be better spent improving the quality of the service. Discuss both views and give your own opinion. Give reasons and include relevant examples.'
];
const criteria=['任务完成度／回应','连贯与衔接','词汇资源','语法多样性与准确性'];
let owner,entries,commit,timer,revision=0,subject='listening',cachedReading;
const root=()=>document.getElementById('ex-mock');
const key=()=>`${owner()}:mock-v1/${subject}`;
const attempt=()=>entries()[key()];
function save(values){commit(key(),{...attempt(),...values,updatedAt:new Date().toISOString()});}
function node(tag,text){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;}
function action(text,fn){const e=node('button',text);e.type='button';e.className='secondary-button';e.onclick=fn;return e;}
function line(container,text){container.append(node('p',text));}
export function setupMock(getOwner,getEntries,write){owner=getOwner;entries=getEntries;commit=write;}
export function stopMock(){revision++;clearInterval(timer);root()?.querySelectorAll('audio').forEach(a=>a.pause());}
async function paper(){
 if(subject==='listening')return listening.map((p,i)=>({title:p.title,audio:`./mock/listening-${i+1}.m4a`,prompts:p.questions.map(q=>q.prompt),keys:p.questions.map(q=>q.key)}));
 if(subject==='writing')return writing.map((text,i)=>({title:`Task ${i+1}`,text,prompts:['英文作答']}));
 if(!cachedReading){const res=await fetch('./exam-bundles/real-exam-reading.json');if(!res.ok)throw Error('题库暂不可用');const data=await res.json();cachedReading=readingIds.map(id=>{const row=data.items.find(r=>r.examId===id);const keys=row.key.split('\n').map(v=>v.replace(/^\d+\.\s*/,''));return {title:row.title.split('（')[0],text:row.text+'\n\n'+row.questions,keys,prompts:keys.map(()=> '')};});}
 return cachedReading;
}
function reviewWriting(box,a){
 const form=node('form');line(form,'按 IELTS 写作描述分别评阅两篇作文。每项选 0–9 分，可由老师评阅或自行对照。');const link=node('a','查看 IELTS 官方评分标准');link.href='https://ielts.org/take-a-test/your-results/ielts-scoring-in-detail';link.target='_blank';link.rel='noopener';form.append(link);
 const marks=[];
 writing.forEach((prompt,i)=>{form.append(node('h3',`Task ${i+1}`),node('pre',prompt),node('pre',a.answers[i]||'（未作答）'));for(const criterion of criteria){const label=node('label',criterion);const select=node('select');select.required=true;select.add(new Option('请选择',''));for(let n=0;n<=9;n++)select.add(new Option(n,n));select.value=a.marks?.[marks.length]??'';marks.push(select);label.append(select);form.append(label);}});
 const submit=node('button','计算写作估分');submit.className='secondary-button';form.append(submit);form.onsubmit=e=>{e.preventDefault();const grades=marks.map(s=>s.value===''?null:Number(s.value));const band=writingScore(grades);if(band===null)return;save({marks:grades,band});renderMock();};box.append(form);
}
export async function renderMock(){
 stopMock();const ticket=revision,person=owner(),box=root();box.replaceChildren(node('h2','学术类单科模考'));
 const label=node('label','考试科目');const select=node('select');for(const [id,name] of Object.entries(subjects))select.add(new Option(name,id));select.value=subject;select.onchange=()=>{subject=select.value;renderMock();};label.append(select);box.append(label);
 const minutes=subject==='listening'?30:60;
 line(box,`${subjects[subject]} · ${minutes} 分钟 · ${subject==='writing'?'两项写作任务，建议分配 20 / 40 分钟':'40 题，每题 1 分'}。`);
 const a=attempt();
 if(!a){line(box,subject==='listening'?'原创模拟卷。四段英语合成录音，每段播放一次。每题填写一个英文单词或一个数字。':subject==='reading'?'从现有题库选取三篇组成一套练习卷。请按原文题号填写答案。':'原创模拟卷。交卷后对照官方描述分项评阅，计算单科估分。');box.append(action('开始考试',async e=>{e.currentTarget.disabled=true;try{await paper();if(revision!==ticket||owner()!==person)return;save({end:Date.now()+minutes*60000,answers:[],done:false,played:[]});renderMock();}catch{if(revision===ticket){renderMock();line(box,'试卷加载失败，请检查网络后重试。');}}}));return;}
 let parts;try{parts=await paper();}catch{if(ticket===revision)box.append(action('加载失败，重新读取',renderMock));return;}if(ticket!==revision||owner()!==person)return;
 const keys=parts.flatMap(p=>p.keys||[]);
 if(a.done){box.append(node('h3',subject==='writing'?(a.band==null?'写作已交卷 · 待评阅':`写作估分 Band ${a.band.toFixed(1)}`):`${subjects[subject]}估分 Band ${objectiveScore(a.answers,keys,subject).band.toFixed(1)}`));
 if(subject==='writing')reviewWriting(box,a);else{const score=objectiveScore(a.answers,keys,subject);line(box,`答对 ${score.raw} / 40。Band 按练习换算表估算，正式考试分界会随试卷变化。`);const details=node('details');details.append(node('summary','逐题核对答案'));keys.forEach((k,i)=>line(details,`${i+1}. ${score.correct[i]?'✓':'×'}　作答：${a.answers[i]||'未作答'}　参考：${k}`));box.append(details);}
 box.append(action('重新作答',()=>{if(!window.confirm('重新作答将替换本次模考记录，继续吗？'))return;save({end:Date.now()+minutes*60000,done:false,answers:[],marks:null,band:null,played:[]});renderMock();}));return;}
 const clock=node('strong');box.append(clock);
 const finish=()=>{if(person!==owner()||revision!==ticket)return;save({done:true});renderMock();};
 const tick=()=>{const seconds=Math.ceil((a.end-Date.now())/1000);if(seconds<=0){finish();return;}clock.textContent=`剩余 ${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`;};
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

 let index=0;parts.forEach((p,part)=>{const group=node('section');group.className='metric-card';group.append(node('h3',`${part+1}. ${p.title}`));if(p.text)group.append(node('pre',p.text));
 if(p.audio){const audio=node('audio');audio.src=p.audio;audio.preload='none';audio.setAttribute('playsinline','');audio.setAttribute('webkit-playsinline','');audio.playsInline=true;audio.playbackRate=listenSpeed;const play=action('播放本段录音',async()=>{if(box.querySelector('audio[data-active]'))return;play.disabled=true;audio.dataset.active='1';try{await audio.play();if(revision===ticket)save({played:[...new Set([...attempt().played,part])]});}catch{play.disabled=false;delete audio.dataset.active;play.textContent='播放失败，点击重试';}});audio.onended=()=>{delete audio.dataset.active;play.textContent='本段已播放';};if(a.played.includes(part)){play.disabled=true;play.textContent='本段已播放';}group.append(audio,play);}
 p.prompts.forEach(prompt=>{const i=index++;const label=node('label',subject==='writing'?prompt:`${i+1}. ${prompt}`);const input=node(subject==='writing'?'textarea':'input');input.value=a.answers[i]||'';label.append(input);group.append(label);const counter=node('small');if(subject==='writing'){input.rows=10;group.append(counter);counter.textContent=`${countWords(input.value)} 词`;}
 input.oninput=()=>{if(person!==owner()||ticket!==revision)return;if(Date.now()>=a.end){finish();return;}const answers=[...attempt().answers];answers[i]=input.value;save({answers});counter.textContent=`${countWords(input.value)} 词`;};});box.append(group);});
 const submit=action('交卷',()=>{submit.hidden=true;const confirm=action('确认交卷',finish);const cancel=action('继续作答',()=>{confirm.remove();cancel.remove();submit.hidden=false;});box.append(confirm,cancel);});box.append(submit);
}
