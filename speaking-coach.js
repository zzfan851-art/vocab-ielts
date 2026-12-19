import {renderAiResult} from './ai-grading-ui.js';

export function speakingEstimate(data){
 const criteria={};
 let total=0;
 for(const key of ['fluency','lexical','grammar']){
  const row=data?.criteria?.[key];
  const score=row?.score;
  if(typeof score!=='number'||!Number.isFinite(score)||score<0||score>9)
   throw Error('评分结果不完整，请重新评分。');
  criteria[key]={score,comment:String(row.comment||'')};
  total+=score;
 }
 return {...data,criteria,band:Math.round(total*2/3)/2};
}

export function speakingCoach(panel,{input,transcript,part,duration,active,source,onEdit}){
 const add=(tag,text)=>{
  const e=document.createElement(tag);
  e.textContent=text;panel.append(e);return e;
 };
 add('h4','AI 口语估分');
 if(!input){
  input=add('textarea','');
  input.rows=5;input.value=transcript||'';
  input.setAttribute('aria-label','口语英文回答');
  input.placeholder='粘贴英文转写，或使用键盘麦克风听写';
 }
 add('p','确认后将题目、转写文本及可用时长发给 DeepSeek 评分，不上传录音。根据连贯性、词汇和语法估分，不评发音或实际语速。');
 if(transcript && input.value!==transcript){
  const use=add('button','使用本次录音转写');
  use.type='button';use.className='secondary-button';
  use.onclick=()=>{
   if(!active()||(input.value.trim()&&!confirm('用录音转写替换当前回答？')))return;
   input.value=transcript;
   input.dispatchEvent(new Event('input',{bubbles:true}));
   input.focus();
  };
 }
 const submit=add('button','AI 评分并给出建议');
 submit.type='button';submit.className='primary-button';
 const message=add('p','');message.setAttribute('role','status');
 const output=add('div','');output.className='ai-speaking-result';
 let revision=0;
 input.onSpeakingEdit?.abort();
 const edits=new AbortController();input.onSpeakingEdit=edits;
 input.addEventListener('input',()=>{
  if(!panel.isConnected||!active())return;
  revision++;output.replaceChildren();message.textContent='';onEdit?.(input.value);
 },{signal:edits.signal});
 submit.onclick=async()=>{
  if(submit.disabled||!active())return;
  const text=input.value.trim(),ticket=revision;
  if(text.length<40||text.length>12000||!/[a-z]/i.test(text)){
   message.textContent='请提供 40 至 12000 个字符的英文回答。可用键盘听写或粘贴转写。';
   input.focus();return;
  }
  const current=()=>active()&&panel.isConnected&&revision===ticket&&text===input.value.trim();
  submit.disabled=true;message.textContent='正在分析英文回答…';output.replaceChildren();
  try{
   if(!window.__aiGrade)throw Error('AI 服务暂不可用');
   const raw=await window.__aiGrade({kind:'speaking',part:String(part||'').slice(0,2000),
    transcript:text,durationSec:text===transcript?duration||0:0});
   if(!current())return;
   const result=speakingEstimate(raw);
   renderAiResult(output,result);
   output.querySelector('h4').textContent='文本参考分 · Band '+result.band.toFixed(1);
   message.textContent='三项平均，取最近的 0.5 分。';
   window.__recordAiGrade?.({at:Date.now(),kind:'speaking',band:result.band,source,summary:String(result.summary||'').slice(0,80)});
  }catch(error){
   if(current())message.textContent=(error.message||'评分失败')+'。回答已保留，可重试。';
  }finally{submit.disabled=false;}
 };
 const manual=add('details','');
 const summary=document.createElement('summary');summary.textContent='手动自评（可选）';manual.append(summary);
 return manual;
}
