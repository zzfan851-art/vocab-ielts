import {setupMock,renderMock,stopMock} from './mock-view.js';
import {skills,examples,sources,validatePack,countWords,getRow,storeRows,listRealExams,realExamLabel} from './exam-library.js';
import {analyzeWriting} from './grading.js';
import {renderAiResult} from './ai-grading-ui.js';
const el=id=>document.getElementById('ex-'+id);
let owner,entries,commit,item,version=0,urls=[],recorder,quote='';
let realRows=[];
const scope=()=>`${owner()}:${item.id}`;
function progress(){return entries()[scope()]||{answer:'',notes:[]};}
function save(fields){commit(scope(),{...progress(),...fields,updatedAt:new Date().toISOString()});}
function status(message){el('status').textContent=message;}
function button(label,run){const node=document.createElement('button');node.type='button';node.className='secondary-button';node.textContent=label;node.onclick=run;return node;}
function objectUrl(blob){const url=URL.createObjectURL(blob);urls.push(url);return url;}
function selected(){return {book:Number(el('book').value),test:Number(el('test').value),skill:el('skill').value};}
export function leaveExam(){version++;stopMock();el('notepad').hidden=true;if(recorder?.state==='recording')recorder.stop();el('media').querySelector('audio')?.pause();el('speaking').querySelector('audio')?.pause();window.speechSynthesis?.cancel();urls.forEach(URL.revokeObjectURL);urls=[];quote='';}
function showNotes(){const list=el('notes');list.replaceChildren();for(const n of progress().notes){const p=document.createElement('p');p.textContent=(n.quote?'「'+n.quote+'」 ':'')+n.text+' ';p.append(button('删除',()=>{save({notes:progress().notes.filter(x=>x.id!==n.id)});showNotes();}));list.append(p);}}
async function translate(){
 const target=el('translation'), ticket=version, selection=quote;
 target.replaceChildren();
 if(!selection && item.translation){target.textContent=item.translation;return;}
 const paragraphs=(selection||item.text).split(/\n+/).map(s=>s.trim()).filter(Boolean);
 const picker=document.createElement('select');picker.setAttribute('aria-label','选择翻译段落');
 paragraphs.forEach((p,i)=>picker.add(new Option(`${i+1}. ${p.slice(0,55)}`,i)));
 const output=document.createElement('p');
 const fallback=document.createElement('a');fallback.target='_blank';fallback.rel='noopener noreferrer';fallback.textContent='用 Google 翻译所选段落';
 let request=0;
 async function display(){const seq=++request,text=paragraphs[picker.selectedIndex]||'';
  fallback.href='https://translate.google.com/?'+new URLSearchParams({sl:'en',tl:'zh-CN',text,op:'translate'});
  output.textContent='可点击下方链接翻译所选段落。';
  if(!globalThis.Translator)return;
  try{if(await Translator.availability({sourceLanguage:'en',targetLanguage:'zh'})==='unavailable')return;
   const tr=await Translator.create({sourceLanguage:'en',targetLanguage:'zh'});
   try{const result=await tr.translate(text);if(ticket===version&&seq===request)output.textContent=result;}finally{tr.destroy();}
  }catch{/* The paragraph link stays available when on-device translation fails. */}
 }
 const online=button('使用 MyMemory 在线翻译所选段落',async()=>{
  const seq=++request,text=paragraphs[picker.selectedIndex]||'';online.disabled=true;output.textContent='正在翻译…';
  try{const chunks=[];let chunk='';for(const word of text.split(/\s+/)){const next=(chunk+' '+word).trim();if(chunk&&new TextEncoder().encode(next).length>480){chunks.push(chunk);chunk=word;}else chunk=next;}if(chunk)chunks.push(chunk);
   const translated=[];for(const q of chunks){if(seq!==request||version!==ticket)return;const res=await fetch('https://api.mymemory.translated.net/get?'+new URLSearchParams({q,langpair:'en|zh-CN'}),{referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000)});const data=await res.json();if(!res.ok||Number(data.responseStatus)!==200||!data.responseData?.translatedText)throw Error();translated.push(data.responseData.translatedText);}if(seq===request&&version===ticket)output.textContent=translated.join(' ');
  }catch{if(seq===request&&version===ticket)output.textContent='在线翻译暂不可用，可用下方链接查看译文。';}finally{online.disabled=false;}
 });target.append(picker,output,online,fallback);picker.onchange=display;display();
}
async function speaking(ticket){
 const container=el('speaking');container.replaceChildren();const id=scope();
 const play=document.createElement('audio');play.controls=true;
 let transcript='',recStart=0,recognition=null;
 const SpeechRec=window.SpeechRecognition||window.webkitSpeechRecognition;
 function renderScorePanel(){
  container.querySelectorAll('.speaking-score').forEach(x=>x.remove());
  const p=progress();
  const panel=document.createElement('div');panel.className='speaking-score';
  panel.append(node('h4','口语评分（自评 + 录音指标）'));
  const dur=Number(p.speakingDuration||0),words=(p.speechTranscript||'').trim().split(/\s+/).filter(Boolean).length;
  if(dur)line(panel,`本次录音：约 ${dur} 秒${words?` · 识别到 ${words} 词 · 语速约 ${Math.round(words/(dur/60))} 词/分钟`:''}`);
  if(dur&&!words&&SpeechRec)line(panel,'本次没有识别到文字（浏览器语音识别可能不可用或网络受限），可以直接回放录音并按标准自评。');
  if(!SpeechRec)line(panel,'当前浏览器不支持语音转写：可回放录音，按 IELTS 口语标准自评。');
  const criteria=['流利度与连贯','词汇多样性','语法准确性','发音与清晰度'];
  const selects=criteria.map((c,i)=>{
   const label=node('label',c);
   const select=node('select');
   select.add(new Option('请选择',''));
   for(let n=0;n<=9;n++)select.add(new Option(n,n));
   if(Array.isArray(p.speakingMarks)&&p.speakingMarks[i]!==undefined&&p.speakingMarks[i]!=='')select.value=String(p.speakingMarks[i]);
   label.append(select);panel.append(label);return select;
  });
  panel.append(button(p.speakingBand!=null?'更新评分':'保存评分',()=>{
   if(selects.some(s=>s.value==='')){status('请为四项评分都选择分数（0–9）');return;}
   const vals=selects.map(s=>Number(s.value));
   const band=Math.round((vals.reduce((a,b)=>a+b,0)/4)*2)/2;
   save({speakingMarks:vals,speakingBand:band});
   status(`口语评分已保存：Band ${band.toFixed(1)}（自评）`);
   renderScorePanel();
  }));
  if(p.speakingBand!=null)line(panel,`本次口语估分：Band ${Number(p.speakingBand).toFixed(1)}（自评，仅供参考）`);
  if(p.speechTranscript){
   const aiWrap=document.createElement('div');aiWrap.className='ai-speaking-result';
   panel.append(aiWrap);
   panel.append(button('AI 批改口语（登录可用）',async()=>{
    if(!window.__aiGrade){status('AI 批改暂不可用');return;}
    status('AI 正在评估口语…');
    try{
     const data=await window.__aiGrade({kind:'speaking',part:String(item?.text||'').slice(0,2000),transcript:p.speechTranscript,durationSec:p.speakingDuration||0});
     renderAiResult(aiWrap,data);
     window.__recordAiGrade?.({at:Date.now(),kind:'speaking',band:Number(data.band||0),source:'练习',summary:(data.summary||'').slice(0,80)});
     status(`AI 口语评估完成：Band ${Number(data.band||0).toFixed(1)}`);
    }catch(error){status('AI 批改失败：'+(error.message||'请稍后再试'));}
   }));
  }else{
   line(panel,'提示：AI 口语批改需要浏览器语音转写；当前没有转写文本，可先自评。');
  }
  container.append(panel);
 }
 const old=await getRow('recordings',id);
 if(ticket!==version)return;
 if(old){play.src=objectUrl(old.blob);container.append(play);}
 const control=button('开始录音',async()=>{
  if(recorder?.state==='recording'){recorder.stop();return;}
  control.disabled=true;let stream;
  try{
   stream=await navigator.mediaDevices.getUserMedia({audio:true});
   if(ticket!==version){stream.getTracks().forEach(t=>t.stop());return;}
   const current=new MediaRecorder(stream),chunks=[];recorder=current;
   recStart=Date.now();transcript='';
   if(SpeechRec){
    try{
     recognition=new SpeechRec();recognition.lang='en-GB';recognition.continuous=true;recognition.interimResults=false;
     recognition.onresult=e=>{for(let i=e.resultIndex;i<e.results.length;i++){const r=e.results[i];if(r.isFinal)transcript+=r[0].transcript+' ';}};
     recognition.onerror=()=>{};
     recognition.start();
    }catch{recognition=null;}
   }
   current.ondataavailable=e=>chunks.push(e.data);
   current.onstop=async()=>{
    stream.getTracks().forEach(t=>t.stop());
    if(recognition){try{recognition.stop();}catch{}recognition=null;}
    if(recorder===current)recorder=null;
    const blob=new Blob(chunks,{type:current.mimeType});
    const seconds=Math.max(1,Math.round((Date.now()-recStart)/1000));
    try{
     await storeRows('recordings',[{id,blob}]);
     if(ticket===version){
      save({speakingDuration:seconds,speechTranscript:transcript.trim()});
      play.src=objectUrl(blob);container.append(play);control.textContent='重新录音';
      status(`录音已保存（约 ${seconds} 秒），可下方自评打分`);
      renderScorePanel();
     }
    }catch{if(ticket===version)status('录音保存失败，请检查存储空间');}
   };
   current.start();control.textContent='停止并保存录音';
  }catch{stream?.getTracks().forEach(t=>t.stop());status('无法录音，请检查麦克风权限或使用文字作答。');}
  finally{control.disabled=false;}
 });
 container.prepend(control);
 renderScorePanel();
}
const SUBJECT_NAMES={reading:'阅读',listening:'听力',writing:'写作',speaking:'口语'};
let archiveGet=()=>[],archiveSave=()=>{},archiveRemove=()=>{},archiveOpen=()=>{},archiveFilter='all';
function formatStamp(iso){try{const d=new Date(iso);return Number.isNaN(d.getTime())?'':d.toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'});}catch{return '';}}
function updateArchiveBadges(){
 const count=(archiveGet()||[]).length;
 for(const id of ['archive-count','archive-tab-count']){const node=document.getElementById(id);if(node)node.textContent=count;}
}
export function refreshExamArchive(){updateArchiveBadges();}
export function setupArchive(opts){
 archiveGet=typeof opts?.getArchive==='function'?opts.getArchive:()=>[];
 archiveSave=typeof opts?.saveRecord==='function'?opts.saveRecord:()=>{};
 archiveRemove=typeof opts?.removeRecord==='function'?opts.removeRecord:()=>{};
 archiveOpen=typeof opts?.openExam==='function'?opts.openExam:()=>{};
 updateArchiveBadges();
}
function completionRecord(row,label){
 return {examId:row.examId,skill:row.skill||'',title:label||realExamLabel(row),answer:(el('answer')?.value||'').trim().slice(0,4000),completedAt:new Date().toISOString()};
}
async function completionData(){
 const rows=await listRealExams();const archive=archiveGet()||[];
 const doneIds=new Set(archive.map(x=>x.examId));
 const by={reading:{done:0,total:0},listening:{done:0,total:0},writing:{done:0,total:0},speaking:{done:0,total:0}};
 for(const r of rows){if(!by[r.skill])by[r.skill]={done:0,total:0};by[r.skill].total++;if(doneIds.has(r.examId))by[r.skill].done++;}
 const total=rows.length,done=rows.filter(r=>doneIds.has(r.examId)).length;
 return {rows,archive,by,total,done};
}
function progressCard(data,options={}){
 const card=document.createElement('div');card.className='exam-progress-card';
 const head=document.createElement('div');head.className='exam-progress-head';
 const copy=document.createElement('div');
 const title=document.createElement('strong');title.textContent='真题完成度';
 const sub=document.createElement('small');sub.textContent=data.total?`已完成 ${data.done} / ${data.total} 篇 · 完成一份就自动归档`:'还没有导入实考真题，导入后这里会显示完成度';
 copy.append(title,sub);
 head.append(copy);
 if(options.archiveLink!==false){const link=document.createElement('button');link.type='button';link.className='text-button';link.textContent='查看过往真题 →';link.onclick=()=>document.querySelector('[data-go="archive"]')?.click();head.append(link);}
 card.append(head);
 const track=document.createElement('div');track.className='progress-track';
 const fill=document.createElement('div');fill.className='progress-fill';
 fill.style.width=(data.total?Math.round(data.done/data.total*100):0)+'%';track.append(fill);card.append(track);
 const chips=document.createElement('div');chips.className='exam-progress-chips';
 for(const [skill,stat] of Object.entries(data.by)){if(!stat.total&&!stat.done)continue;const chip=document.createElement('span');chip.className='exam-progress-chip';chip.textContent=`${SUBJECT_NAMES[skill]||skill} ${stat.done}/${stat.total}`;chips.append(chip);}
 card.append(chips);
 if(!data.total){const b=button('导入内置实考真题（433 篇）',importBundle);b.className='secondary-button';card.append(b);}
 return card;
}
async function renderExamProgress(){
 const box=document.getElementById('ex-progress');if(!box)return;
 const data=await completionData();if(!box.isConnected)return;
 box.replaceChildren(progressCard(data));
}
async function renderArchiveSummary(){
 const box=document.getElementById('archive-summary');if(!box)return;
 const data=await completionData();if(!box.isConnected)return;
 box.replaceChildren(progressCard(data,{archiveLink:false}));
}
function node(tag,text){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;}
function line(container,text){container.append(node('p',text));}
function controlVisibility(){
 const real=el('source').value==='real_exam';el('cambridge-controls').hidden=real;el('real-wrap').hidden=!real;if(el('bundle-wrap'))el('bundle-wrap').hidden=!real;
}
async function populateReal(selectId){
 const rows=await listRealExams();realRows=rows;
 const skill=el('real-skill')?el('real-skill').value:'';
 const filtered=rows.filter(r=>!skill||r.skill===skill||r.skill===undefined);
 const select=el('real');select.replaceChildren();
 if(!rows.length){select.add(new Option('（尚未导入，点下方按钮导入）',''));return 0;}
 if(!filtered.length){select.add(new Option('（该科目暂无实考真题，试试其他科目）',''));return rows.length;}
 for(const row of filtered)select.add(new Option(realExamLabel(row),row.examId));
 if(selectId){const hit=filtered.find(r=>r.examId===selectId);if(hit)select.value=selectId;}
 return rows.length;
}
function splitTranscript(text){
  const t=String(text||'').trim();
  if(!t)return [];
  let raw=t.split(/(?=(?:PART|Part|SECTION|Section)\s+(?:one|two|three|four)\b)/gi).map(x=>x.trim()).filter(Boolean);
  if(raw.length<2)raw=t.split(/(?=(?:PART|Part|SECTION|Section)\s*[1-4]\b)/g).map(x=>x.trim()).filter(Boolean);
  if(raw.length<2)raw=[t];
  if(raw.length>1&&raw[0].length<200){raw[1]=raw[0]+'\n'+raw[1];raw.shift();}
  while(raw.length>4){raw[3]=raw[3]+'\n'+raw[4];raw.splice(4,1);}
  while(raw.length<4){
    let idx=raw.findIndex(seg=>seg.length>900);
    if(idx<0)break;
    const seg=raw[idx];
    const mid=Math.floor(seg.length/2);
    let cut=seg.indexOf('. ',mid);
    if(cut<0)cut=seg.lastIndexOf('. ',mid);
    if(cut<200)break;
    raw.splice(idx,1,seg.slice(0,cut+1).trim(),seg.slice(cut+1).trim());
  }
  return raw.length?raw:[t];
}
const LISTEN_RATE_KEY="vocab-ielts-listen-rate";
const LISTEN_RATES=[0.5,0.6,0.75,0.9,1,1.25,1.5,1.75,2];
function listenRate(){
  let v=0.9;
  try{v=Number(localStorage.getItem(LISTEN_RATE_KEY))||0.9;}catch{}
  return LISTEN_RATES.includes(v)?v:0.9;
}
function listenRateSelect(onchange){
  const wrap=document.createElement("label");wrap.className="listen-speed";wrap.append(document.createTextNode("语速 "));
  const select=document.createElement("select");select.id="ex-rate";
  for(const r of LISTEN_RATES)select.add(new Option(r+"×",String(r)));
  select.value=String(listenRate());
  select.onchange=()=>{try{localStorage.setItem(LISTEN_RATE_KEY,select.value);}catch{};onchange&&onchange(Number(select.value));};
  wrap.append(select);
  return wrap;
}
function createListenAudio(url,rate){
  const wrap=document.createElement("div");wrap.className="listen-audio";
  const label=document.createElement("div");label.className="listen-original";label.textContent="原声录音";
  const audio=document.createElement("audio");
  audio.controls=true;audio.preload="metadata";audio.playsInline=true;
  audio.setAttribute("playsinline","");audio.setAttribute("webkit-playsinline","");
  audio.setAttribute("controlsList","nodownload");
  const source=document.createElement("source");source.src=url;source.type="audio/mpeg";
  audio.append(source);audio.playbackRate=rate;
  const meta=document.createElement("div");meta.className="listen-meta";
  const ops=document.createElement("div");ops.className="listen-ops";
  const retry=button("重新加载音频",()=>{status("正在重新加载原声录音…");meta.textContent="加载中…";try{audio.load();}catch{}});
  const open=document.createElement("a");open.href=url;open.target="_blank";open.rel="noopener";open.className="text-button";open.textContent="在浏览器打开音频";
  ops.append(retry,open);
  audio.onloadedmetadata=()=>{if(Number.isFinite(audio.duration))meta.textContent=`时长约 ${Math.round(audio.duration/60)} 分钟 · 可调语速`;};
  audio.onerror=()=>{window.__diag?.('audio',row.audioUrl||'');meta.textContent="原声音频加载失败（网络受限或浏览器限制）：可用下方「朗读原文」或点「在浏览器打开音频」";};
  wrap.append(label,audio,meta,ops);
  return {wrap,audio};
}
function renderListening(row){
  const box=el('tts');box.hidden=false;box.replaceChildren();
  const segs=splitTranscript(row.transcript);
  const rate=()=>listenRate();
  const isWeChat=/MicroMessenger/i.test(navigator.userAgent);
  let audio=null;
  if(row.audioUrl){
    const created=createListenAudio(row.audioUrl,rate());
    audio=created.audio;
    box.append(created.wrap);
    if("mediaSession" in navigator&&typeof MediaMetadata==="function"){
      try{navigator.mediaSession.metadata=new MediaMetadata({title:row.title||"IELTS 听力",artist:"Vocab IELTS · 实考真题"});}catch{}
    }
  }
  const speed=listenRateSelect((v)=>{if(audio)audio.playbackRate=v;status("听力语速已调整为 "+v+"×");});
  box.append(speed);
  if(isWeChat)status("检测到微信浏览器：部分机型会限制外部音频，建议点右上角「在浏览器打开」后用 Safari/Chrome 播放");
  if("speechSynthesis" in window){
    const ttsWrap=document.createElement("div");ttsWrap.className="listen-tts";
    const ttsTitle=document.createElement("div");ttsTitle.className="listen-tts-title";ttsTitle.textContent="朗读原文（语音合成，备用）";
    ttsWrap.append(ttsTitle);
    const resetLabels=()=>ttsWrap.querySelectorAll("button[data-label]").forEach(b=>{b.textContent=b.dataset.label;});
    ttsWrap.append(button('停止朗读',()=>{window.__vocabStopSpeech&&window.__vocabStopSpeech();resetLabels();status('已停止');}));
    segs.forEach((seg,idx)=>{
      const label=segs.length===4?`朗读 Part ${idx+1}`:(segs.length>1?`朗读第 ${idx+1} 段`:'朗读全文');
      const b=button(label,()=>{
        if(!window.__vocabSpeakLong){status('此浏览器不支持朗读；可展开下方「显示听力原文」阅读');el('transcript').open=true;return;}
        const r=rate();
        b.textContent='朗读中…';
        status(`正在朗读${segs.length>1?`第 ${idx+1} 段`:"全文"}（${r}×）…`);
        window.__vocabSpeakLong(seg,r,
          (n,total)=>{status(`正在朗读第 ${idx+1} 段（${r}×）· ${n}/${total} 句…`);},
          ()=>{b.textContent=label;status('朗读结束');},
          (e)=>{b.textContent=label;const err=(e&&e.error)||'浏览器限制';window.__diag?.('speech',err);status(`朗读失败（${err}）：已展开原文，可对照阅读；也可在单词库切换本地音色`);el('transcript').open=true;}
        );
      });
      b.dataset.label=label;
      ttsWrap.append(b);
    });
    box.append(ttsWrap);
  }else{
    status('此浏览器不支持语音合成：如原声录音无法播放，可展开下方「显示听力原文」阅读');
  }
  const tb=el('transcript');tb.hidden=false;tb.open=false;const p=tb.querySelector('p');if(p)p.textContent=row.transcript;
}
async function importBundle(){
 try{
  status('正在读取内置题包…');
  const rows=[];
  for(const name of ['real-exam-reading.json','real-exam-listening.json','real-exam-writing.json','real-exam-speaking.json']){
    const src=new URL('./exam-bundles/'+name,document.baseURI);src.searchParams.set('v',Date.now());
    const res=await fetch(src);
    if(!res.ok)throw Error('找不到内置题包文件：'+name);
    rows.push(...validatePack(await res.json()));
  }
  await storeRows('items',rows);
  el('source').value='real_exam';controlVisibility();
  await populateReal();
  await renderExam();
  renderExamProgress();
  status(`已导入 ${rows.length} 篇实考真题（阅读 ${rows.filter(r=>r.skill==='reading').length} / 听力 ${rows.filter(r=>r.skill==='listening').length} / 写作 ${rows.filter(r=>r.skill==='writing').length} / 口语 ${rows.filter(r=>r.skill==='speaking').length}）`);
 }catch(e){window.__diag?.('import',e.message);status('内置题包导入失败：'+e.message);}
}
export async function renderExam(){
 leaveExam();const ticket=version,source=el('source').value,{book,test,skill}=selected();
 el('content').hidden=true;el('translation').replaceChildren();el('media').replaceChildren();el('speaking').replaceChildren();el('questions').hidden=true;el('questions').textContent='';el('image').hidden=true;el('image').removeAttribute('src');el('tts').replaceChildren();el('tts').hidden=true;el('transcript').hidden=true;el('transcript').open=false;if(el('note'))el('note').hidden=true;status('');
 try{
  let row,label='',isReal=false;
  if(source==='real_exam'){
   const examId=el('real').value;
   if(!examId){status('还没有导入实考真题：点上方「导入内置实考真题」按钮，一键导入阅读 221 + 听力 51 + 写作 80 + 口语 81 篇。');return;}
   row=await getRow('items',`real/${examId}`);
   if(!row){status('该篇尚未导入。');return;}
   label=realExamLabel(row);isReal=true;
  }else{
   const demo=!book;
   row=demo?{...examples[skill],skill,id:'demo/'+skill}:await getRow('items',`${book}/${test}/${skill}`);
   if(!row){status(`剑 ${book} · Test ${test} · ${skills[skill]} 尚未导入。`);return;}
   label=(demo?'原创体验':`剑 ${book} · Test ${test}`)+' · '+skills[skill];
  }
  if(ticket!==version)return;
  item=row;el('content').hidden=false;el('title').textContent=label;el('text').textContent=row.text;
  if(row.image){el('image').src=row.image;el('image').hidden=false;}
  if(el('note')){
   if(row.imageNote){el('note').hidden=false;el('note').textContent=`提示：${row.imageNote}。`;}
   else if(row.skill==='writing'&&!row.image){el('note').hidden=false;el('note').textContent='提示：本题原站未提供 Task 1 图表，Task 1 仅可按题目描述练习；Task 2 可正常作答。';}
   else if(row.skill==='speaking'){el('note').hidden=false;el('note').textContent='口语练习：按 Part 1 → Part 2（准备 1 分钟，作答 2 分钟）→ Part 3 顺序作答，可点下方「开始录音」保存本机录音。';}
  }
  if(row.skill==='listening')renderListening(row);
  if(row.questions){el('questions').hidden=false;el('questions').textContent=row.questions;}
  if(isReal&&row.skill==='speaking')await speaking(ticket);
  if(el('grading')){el('grading').hidden=true;el('grading').replaceChildren();}
  if(row.skill==='writing'){
   const box=el('grading');box.hidden=false;
   box.append(button('智能分析我的作文',()=>{
    const text=el('answer').value.trim();
    if(text.split(/\s+/).filter(Boolean).length<40){status('先写至少 40 个词再做分析');return;}
    const result=analyzeWriting(text,2);
    box.replaceChildren(button('重新分析',()=>{}));
    const card=document.createElement('div');card.className='grading-card';
    const h=document.createElement('h4');h.textContent=`智能分析：估分约 Band ${result.band.toFixed(1)}（本地文本分析）`;card.append(h);
    const list=document.createElement('p');list.textContent=`${result.words} 词 · ${result.sentences} 句 · 平均 ${result.avgSentence} 词/句 · 不同实词 ${result.uniqueWords} · 连接词 ${result.linkers}`;card.append(list);
    result.tips.forEach(tip=>{const p=document.createElement('p');p.textContent='• '+tip;card.append(p);});
    const note=document.createElement('small');note.textContent=result.note;card.append(note);
    box.append(card);
   }));
   const aiWrap=document.createElement('div');aiWrap.id='ex-ai-result';
   box.append(aiWrap);
   box.append(button('AI 批改（登录可用）',async()=>{
    const text=el('answer').value.trim();
    if(text.split(/\s+/).filter(Boolean).length<40){status('先写至少 40 个词再做 AI 批改');return;}
    if(!window.__aiGrade){status('AI 批改暂不可用');return;}
    status('AI 正在批改…');
    try{
     const data=await window.__aiGrade({kind:'writing',task:2,prompt:String(el('text').textContent||'').slice(0,3000),text});
     renderAiResult(aiWrap,data,{essay:text});
     window.__recordAiGrade?.({at:Date.now(),kind:'writing',band:Number(data.band||0),source:'练习',summary:(data.summary||(data.improvements&&data.improvements[0])||'').slice(0,80)});
     status(`AI 批改完成：Band ${Number(data.band||0).toFixed(1)}`);
    }catch(error){status('AI 批改失败：'+(error.message||'请稍后再试'));}
   }));
  }
  document.querySelectorAll('#ex-actions .ex-complete,#ex-actions .ex-complete-tip').forEach(x=>x.remove());
  if(isReal&&row.examId){
   const existing=(archiveGet()||[]).find(x=>x.examId===row.examId);
   const complete=button(existing?'更新归档记录':'✓ 标记完成并归档',()=>{
    const record=completionRecord(row,label);archiveSave(record);
    status(`已归档到「过往真题」：${record.title}`);renderExam();
   });
   complete.className='primary-button ex-complete';complete.classList.add('ex-complete');
   el('actions').append(complete);
   if(existing){const tip=document.createElement('small');tip.className='ex-complete-tip';tip.textContent=`完成于 ${formatStamp(existing.completedAt)}`;el('actions').append(tip);}
  }
  if(isReal&&realRows.length>1)el('media').append(button('随机换一题',()=>{
   const want=el('real-skill')?el('real-skill').value:'';
   const pool=realRows.filter(r=>(!want||r.skill===want)&&r.examId!==row.examId);
   if(!pool.length)return;
   el('real').value=pool[Math.floor(Math.random()*pool.length)].examId;
   renderExam();
  }));
  if(row.audio){const a=document.createElement('audio');a.controls=true;a.src=objectUrl(row.audio);el('media').append(a);}else if(row.script){el('media').append(button('朗读练习材料',()=>{if(!window.__vocabSpeakLong){status('此浏览器不支持朗读');return;}status('正在朗读练习材料…');window.__vocabSpeakLong(row.script,1,null,()=>status('朗读结束'),(e)=>{status(`朗读失败（${(e&&e.error)||'浏览器限制'}），可展开原文阅读`);window.__diag?.('speech',(e&&e.error)||'exam-failed');});}));}
  if(row.pdf){const a=document.createElement('a');a.href=objectUrl(row.pdf);a.target='_blank';a.rel='noopener';a.textContent='打开原卷 PDF';el('media').append(a);}
  el('answer').value=progress().answer;el('count').textContent=countWords(el('answer').value)+' 词';el('key').hidden=!row.key;el('key').open=false;el('key').querySelector('p').textContent=row.key||'';showNotes();renderExamProgress();if(!isReal&&skill==='speaking')await speaking(ticket);
 }catch{if(ticket===version)status('本机题库读取失败，请检查浏览器存储权限。');}
}
async function importFiles(){const input=el('files'),files=[...input.files];if(!files.length)return;input.disabled=true;try{const json=files.filter(f=>/\.json$/i.test(f.name));let rows;
 if(json.length){if(json.length!==1)throw Error('每次请选择一个 JSON 清单');rows=validatePack(JSON.parse(await json[0].text()),new Map(files.map(f=>[f.name,f])));}else{const loc=selected();if(!loc.book)throw Error('请先选择剑 7–20 的册号和套题');const id=`${loc.book}/${loc.test}/${loc.skill}`;const row=await getRow('items',id)||{...loc,id,text:'请结合原卷附件作答。'};for(const f of files){if(/\.txt$/i.test(f.name))row.text=await f.text();else if(/\.pdf$/i.test(f.name))row.pdf=f;else if(f.type.startsWith('audio/')||/\.(mp3|wav|m4a|ogg)$/i.test(f.name))row.audio=f;else throw Error('文件类型不支持');}rows=[row];}
 if(!confirm(`导入 ${rows.length} 个单元？相同位置的材料将更新。`))return;await storeRows('items',rows);
 if(rows[0].source==='real_exam'){el('source').value='real_exam';controlVisibility();await populateReal(rows[0].examId);await renderExam();status(`已导入 ${rows.length} 篇实考真题`);}
 else{el('source').value='cambridge';controlVisibility();const first=rows[0];el('book').value=first.book;el('test').value=first.test;el('skill').value=first.skill;await renderExam();status(`已导入 ${rows.length} 个科目单元`);}
 }catch(e){status('导入失败：'+e.message);}finally{input.value='';input.disabled=false;}}
export async function renderArchive(){
 const box=document.getElementById('archive-list');if(!box)return;
 await renderArchiveSummary();
 const data=await completionData();const rows=data.rows;
 const filters=document.getElementById('archive-filters');
 if(filters){
  filters.replaceChildren();
  const defs=[['all','全部'],['reading','阅读'],['listening','听力'],['writing','写作'],['speaking','口语']];
  for(const [key,label] of defs){
   const count=key==='all'?data.archive.length:data.archive.filter(x=>x.skill===key).length;
   const btn=document.createElement('button');btn.type='button';btn.className='filter-chip'+(archiveFilter===key?' active':'');btn.textContent=`${label} ${count}`;
   btn.onclick=()=>{archiveFilter=key;renderArchive();};filters.append(btn);
  }
 }
 box.replaceChildren();
 const list=(data.archive||[]).filter(x=>archiveFilter==='all'||x.skill===archiveFilter).sort((a,b)=>String(b.completedAt||'').localeCompare(String(a.completedAt||'')));
 if(!list.length){
  const empty=document.createElement('div');empty.className='empty-state archive-empty';
  const p=document.createElement('p');p.textContent=archiveFilter==='all'?'还没有归档的真题：在「真题练习」里完成一份实考真题后，会自动出现在这里。':'这个科目还没有完成记录。';
  const go=document.createElement('button');go.type='button';go.className='primary-button';go.textContent='去完成一份真题';go.onclick=()=>document.querySelector('[data-go="practice"]')?.click();
  empty.append(p,go);box.append(empty);
  return;
 }
 for(const record of list){
  const card=document.createElement('article');card.className='archive-card';
  const top=document.createElement('div');top.className='archive-card-top';
  const tag=document.createElement('span');tag.className='archive-tag tag-'+(record.skill||'other');tag.textContent=SUBJECT_NAMES[record.skill]||'真题';
  const date=document.createElement('span');date.className='archive-date';date.textContent=formatStamp(record.completedAt);
  top.append(tag,date);
  const h=document.createElement('h3');h.textContent=record.title||realExamLabel({examId:record.examId,skill:record.skill});
  const preview=document.createElement('p');preview.className='archive-answer';
  preview.textContent=record.answer?record.answer.replace(/\s+/g,' ').slice(0,120)+(record.answer.length>120?'…':''):'（未填写作答，仅记录完成）';
  const actions=document.createElement('div');actions.className='archive-actions';
  const open=document.createElement('button');open.type='button';open.className='primary-button';open.textContent='再做一遍';open.onclick=()=>archiveOpen(record.examId,record.skill);
  const detail=document.createElement('button');detail.type='button';detail.className='secondary-button';detail.textContent='查看详情';
  const del=document.createElement('button');del.type='button';del.className='text-button danger-text';del.textContent='删除记录';
  const full=document.createElement('div');full.className='archive-detail';full.hidden=true;
  const fullText=document.createElement('pre');fullText.textContent=record.answer||'（未填写作答）';
  full.append(fullText);
  const meta=document.createElement('small');meta.textContent=`完成时间：${new Date(record.completedAt).toLocaleString('zh-CN')} · 来源：实考真题`;
  full.append(meta);
  detail.onclick=()=>{full.hidden=!full.hidden;detail.textContent=full.hidden?'查看详情':'收起详情';};
  del.onclick=()=>{if(!window.confirm('删除这份归档记录？不会影响题库与作答进度。'))return;archiveRemove(record.examId);renderArchive();};
  actions.append(open,detail,del);
  card.append(top,h,preview,actions,full);
  box.append(card);
 }
}
export function setupExams(getOwner,getEntries,write){owner=getOwner;entries=getEntries;commit=write;
 for(let b=7;b<=20;b++)el('book').add(new Option('剑 '+b,b));for(let t=1;t<=4;t++)el('test').add(new Option('Test '+t,t));for(const [key,label] of Object.entries(skills))el('skill').add(new Option(label,key));for(const id of ['book','test','skill','real'])el(id).onchange=()=>{if(id==='skill'&&el('source').value==='real_exam')populateReal().then(()=>renderExam());else renderExam();};
 if(el('real-skill'))el('real-skill').onchange=()=>populateReal().then(()=>renderExam());el('source').onchange=()=>{controlVisibility();renderExam();};controlVisibility();el('import-bundle').onclick=importBundle;populateReal();
 document.addEventListener('selectionchange',()=>{const s=window.getSelection();if(s?.rangeCount && el('text').contains(s.anchorNode)&&el('text').contains(s.focusNode))quote=s.toString().trim();});el('translate').onclick=translate;
 let quoted='';
 el('note').onclick=()=>{quoted=quote;el('citation').textContent=quoted;el('notepad').hidden=false;el('note-body').value='';el('note-body').focus();};
 el('cancel-note').onclick=()=>{el('notepad').hidden=true;};
 el('notepad').onsubmit=e=>{e.preventDefault();const text=el('note-body').value.trim();if(!text)return;save({notes:[...progress().notes,{id:crypto.randomUUID(),quote:quoted,text}]});el('notepad').hidden=true;showNotes();status('批注已保存');};
 setupMock(getOwner,getEntries,write);
 window.__openRealExam=async (examId,skillValue)=>{el('source').value='real_exam';controlVisibility();if(el('real-skill'))el('real-skill').value=skillValue||'';await populateReal(examId);await renderExam();window.scrollTo({top:0,behavior:'smooth'});};
 renderExamProgress();
 el('answer').oninput=()=>{save({answer:el('answer').value});el('count').textContent=countWords(el('answer').value)+' 词';};el('files').onchange=importFiles;
 el('template').onclick=()=>{const a=document.createElement('a');a.download='ielts-pack-template.json';a.href=URL.createObjectURL(new Blob([JSON.stringify({items:[{book:7,test:1,skill:'reading',text:'Replace with your passage and questions.',translation:'填写译文',key:'填写参考答案'}]},null,2)],{type:'application/json'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);};
}
