const LISTEN_RATE_KEY="vocab-ielts-listen-rate";
const LISTEN_RATES=[0.5,0.6,0.75,0.9,1,1.25,1.5,1.75,2];
export function listenRate(){
  let v=0.9;
  try{v=Number(localStorage.getItem(LISTEN_RATE_KEY))||0.9;}catch{}
  return LISTEN_RATES.includes(v)?v:0.9;
}
export function listenRateSelect(onchange){
  const wrap=document.createElement("label");wrap.className="listen-speed";wrap.append(document.createTextNode("语速 "));
  const select=document.createElement("select");
  for(const r of LISTEN_RATES)select.add(new Option(r+"×",String(r)));
  select.value=String(listenRate());
  select.onchange=()=>{try{localStorage.setItem(LISTEN_RATE_KEY,select.value);}catch{};onchange&&onchange(Number(select.value));};
  wrap.append(select);
  return wrap;
}
export function createListenAudio(url,{type="audio/mpeg",title="原声录音",status=()=>{}}={}){
  const wrap=document.createElement("div");wrap.className="listen-audio";
  const label=document.createElement("div");label.className="listen-original";label.textContent=title;
  const audio=document.createElement("audio");
  audio.controls=true;audio.preload="metadata";audio.playsInline=true;
  audio.setAttribute("playsinline","");audio.setAttribute("webkit-playsinline","");
  audio.setAttribute("controlsList","nodownload");
  const source=document.createElement("source");source.src=url;source.type=type;
  audio.append(source);audio.playbackRate=listenRate();
  const meta=document.createElement("div");meta.className="listen-meta";
  const ops=document.createElement("div");ops.className="listen-ops";
  const retry=document.createElement("button");
  retry.type="button";retry.className="secondary-button";retry.textContent="重新加载音频";
  retry.onclick=()=>{status("正在重新加载音频…");meta.textContent="加载中…";audio.load();};
  const open=document.createElement("a");open.href=url;open.target="_blank";open.rel="noopener";open.className="text-button";open.textContent="在浏览器打开音频";
  ops.append(retry,open);
  audio.onloadedmetadata=()=>{if(Number.isFinite(audio.duration))meta.textContent=`时长约 ${Math.round(audio.duration/60)} 分钟 · 可调语速`;};
  const showError=()=>{
    window.__diag?.("audio",String(audio.error?.code||"source-error"));
    meta.textContent="音频加载失败。可重新加载、在浏览器打开音频，或使用朗读原文。";
  };
  audio.onerror=showError;
  source.onerror=showError;
  wrap.append(label,audio,meta,ops);
  return {wrap,audio};
}
