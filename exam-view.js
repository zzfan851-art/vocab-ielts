import {skills,examples,sources,validatePack,countWords,getRow,storeRows,listRealExams,realExamLabel} from './exam-library.js';
const el=id=>document.getElementById('ex-'+id);
let owner,entries,commit,item,version=0,urls=[],recorder,quote='';
const scope=()=>`${owner()}:${item.id}`;
function progress(){return entries()[scope()]||{answer:'',notes:[]};}
function save(fields){commit(scope(),{...progress(),...fields,updatedAt:new Date().toISOString()});}
function status(message){el('status').textContent=message;}
function button(label,run){const node=document.createElement('button');node.type='button';node.className='secondary-button';node.textContent=label;node.onclick=run;return node;}
function objectUrl(blob){const url=URL.createObjectURL(blob);urls.push(url);return url;}
function selected(){return {book:Number(el('book').value),test:Number(el('test').value),skill:el('skill').value};}
export function leaveExam(){version++;if(recorder?.state==='recording')recorder.stop();el('media').querySelector('audio')?.pause();el('speaking').querySelector('audio')?.pause();window.speechSynthesis?.cancel();urls.forEach(URL.revokeObjectURL);urls=[];quote='';}
function showNotes(){const list=el('notes');list.replaceChildren();for(const n of progress().notes){const p=document.createElement('p');p.textContent=(n.quote?'「'+n.quote+'」 ':'')+n.text+' ';p.append(button('删除',()=>{save({notes:progress().notes.filter(x=>x.id!==n.id)});showNotes();}));list.append(p);}}
async function translate(){
 const text=quote||item.text,target=el('translation'),ticket=version;target.replaceChildren();
 if(!quote && item.translation){target.textContent=item.translation;return;}
 if(globalThis.Translator){try{const translator=await Translator.create({sourceLanguage:'en',targetLanguage:'zh'});try{const result=await translator.translate(text);if(version===ticket)target.textContent=result;return;}finally{translator.destroy();}}catch{/* Offer an explicit external translation action. */}}
 if(ticket!==version)return;
 const a=document.createElement('a');a.textContent='用 Google 翻译这段文字（新窗口）';a.target='_blank';a.rel='noopener noreferrer';a.href='https://translate.google.com/?'+new URLSearchParams({sl:'en',tl:'zh-CN',text,op:'translate'});target.append(a);
}
async function speaking(ticket){const container=el('speaking'),id=scope();const play=document.createElement('audio');play.controls=true;const old=await getRow('recordings',id);if(ticket!==version)return;if(old){play.src=objectUrl(old.blob);container.append(play);}
 const control=button('开始录音',async()=>{if(recorder?.state==='recording'){recorder.stop();return;}control.disabled=true;let stream;
 try{stream=await navigator.mediaDevices.getUserMedia({audio:true});if(ticket!==version){stream.getTracks().forEach(t=>t.stop());return;}const current=new MediaRecorder(stream),chunks=[];recorder=current;
 current.ondataavailable=e=>chunks.push(e.data);current.onstop=async()=>{stream.getTracks().forEach(t=>t.stop());if(recorder===current)recorder=null;const blob=new Blob(chunks,{type:current.mimeType});try{await storeRows('recordings',[{id,blob}]);if(ticket===version){play.src=objectUrl(blob);container.append(play);control.textContent='重新录音';status('录音已保存到本机');}}catch{if(ticket===version)status('录音保存失败，请检查存储空间');}};
 current.start();control.textContent='停止并保存录音';}catch{stream?.getTracks().forEach(t=>t.stop());status('无法录音，请检查麦克风权限或使用文字作答。');}finally{control.disabled=false;}});container.prepend(control);
}
function controlVisibility(){
 const real=el('source').value==='real_exam';el('cambridge-controls').hidden=real;el('real-wrap').hidden=!real;
}
async function populateReal(selectId){
 const rows=await listRealExams();const select=el('real');select.replaceChildren();
 if(!rows.length){select.add(new Option('（尚未导入，点下方按钮导入）',''));return 0;}
 for(const row of rows)select.add(new Option(realExamLabel(row),row.examId));
 if(selectId)select.value=selectId;
 return rows.length;
}
async function importBundle(){
 try{
  status('正在读取内置题包…');
  const src=new URL('./exam-bundles/real-exam-reading.json',document.baseURI);src.searchParams.set('v',Date.now());const res=await fetch(src);
  if(!res.ok)throw Error('找不到内置题包文件（exam-bundles/real-exam-reading.json）');
  const rows=validatePack(await res.json());
  await storeRows('items',rows);
  el('source').value='real_exam';controlVisibility();
  await populateReal();
  await renderExam();
  status(`已导入 ${rows.length} 篇实考阅读真题`);
 }catch(e){status('内置题包导入失败：'+e.message);}
}
export async function renderExam(){
 leaveExam();const ticket=version,source=el('source').value,{book,test,skill}=selected();
 el('content').hidden=true;el('translation').replaceChildren();el('media').replaceChildren();el('speaking').replaceChildren();el('questions').hidden=true;el('questions').textContent='';status('');
 try{
  let row,label='',isReal=false;
  if(source==='real_exam'){
   const examId=el('real').value;
   if(!examId){status('还没有导入实考真题：点「导入内置实考阅读真题（242 篇）」即可一次导入。');return;}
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
  if(row.questions){el('questions').hidden=false;el('questions').textContent=row.questions;}
  if(row.audio){const a=document.createElement('audio');a.controls=true;a.src=objectUrl(row.audio);el('media').append(a);}else if(row.script){el('media').append(button('朗读练习材料',()=>{if(!window.speechSynthesis){status('此浏览器不支持朗读');return;}speechSynthesis.cancel();const voice=new SpeechSynthesisUtterance(row.script);voice.lang='en-GB';speechSynthesis.speak(voice);}));}
  if(row.pdf){const a=document.createElement('a');a.href=objectUrl(row.pdf);a.target='_blank';a.rel='noopener';a.textContent='打开原卷 PDF';el('media').append(a);}
  el('answer').value=progress().answer;el('count').textContent=countWords(el('answer').value)+' 词';el('key').hidden=!row.key;el('key').open=false;el('key').querySelector('p').textContent=row.key||'';showNotes();if(!isReal&&skill==='speaking')await speaking(ticket);
 }catch{if(ticket===version)status('本机题库读取失败，请检查浏览器存储权限。');}
}
async function importFiles(){const input=el('files'),files=[...input.files];if(!files.length)return;input.disabled=true;try{const json=files.filter(f=>/\.json$/i.test(f.name));let rows;
 if(json.length){if(json.length!==1)throw Error('每次请选择一个 JSON 清单');rows=validatePack(JSON.parse(await json[0].text()),new Map(files.map(f=>[f.name,f])));}else{const loc=selected();if(!loc.book)throw Error('请先选择剑 7–20 的册号和套题');const id=`${loc.book}/${loc.test}/${loc.skill}`;const row=await getRow('items',id)||{...loc,id,text:'请结合原卷附件作答。'};for(const f of files){if(/\.txt$/i.test(f.name))row.text=await f.text();else if(/\.pdf$/i.test(f.name))row.pdf=f;else if(f.type.startsWith('audio/')||/\.(mp3|wav|m4a|ogg)$/i.test(f.name))row.audio=f;else throw Error('文件类型不支持');}rows=[row];}
 if(!confirm(`导入 ${rows.length} 个单元？相同位置的材料将更新。`))return;await storeRows('items',rows);
 if(rows[0].source==='real_exam'){el('source').value='real_exam';controlVisibility();await populateReal(rows[0].examId);await renderExam();status(`已导入 ${rows.length} 篇实考真题`);}
 else{el('source').value='cambridge';controlVisibility();const first=rows[0];el('book').value=first.book;el('test').value=first.test;el('skill').value=first.skill;await renderExam();status(`已导入 ${rows.length} 个科目单元`);}
 }catch(e){status('导入失败：'+e.message);}finally{input.value='';input.disabled=false;}}
export function setupExams(getOwner,getEntries,write){owner=getOwner;entries=getEntries;commit=write;
 for(let b=7;b<=20;b++)el('book').add(new Option('剑 '+b,b));for(let t=1;t<=4;t++)el('test').add(new Option('Test '+t,t));for(const [key,label] of Object.entries(skills))el('skill').add(new Option(label,key));for(const id of ['book','test','skill','real'])el(id).onchange=renderExam;el('source').onchange=()=>{controlVisibility();renderExam();};controlVisibility();el('import-bundle').onclick=importBundle;populateReal();
 document.addEventListener('selectionchange',()=>{const s=window.getSelection();if(s?.rangeCount && el('text').contains(s.anchorNode)&&el('text').contains(s.focusNode))quote=s.toString().trim();});el('translate').onclick=translate;
 el('note').onclick=()=>{const text=prompt(quote?'给选中文字添加批注':'给这道题添加批注');if(text?.trim()){save({notes:[...progress().notes,{id:crypto.randomUUID(),quote,text:text.trim()}]});showNotes();}};
 el('answer').oninput=()=>{save({answer:el('answer').value});el('count').textContent=countWords(el('answer').value)+' 词';};el('files').onchange=importFiles;
 el('template').onclick=()=>{const a=document.createElement('a');a.download='ielts-pack-template.json';a.href=URL.createObjectURL(new Blob([JSON.stringify({items:[{book:7,test:1,skill:'reading',text:'Replace with your passage and questions.',translation:'填写译文',key:'填写参考答案'}]},null,2)],{type:'application/json'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);};
}
