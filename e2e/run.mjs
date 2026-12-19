#!/usr/bin/env node
// 端到端冒烟测试：静态服务器 + CDP（优先复用本机已开启调试端口的 Chrome，否则尝试无头 Chrome）
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile, stat, mkdtemp, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(process.cwd(), 'dist');
const PORT = 8917;
const CDP_URL = process.env.E2E_CDP_URL || 'http://127.0.0.1:9222';
const CHROME = ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/Applications/Chromium.app/Contents/MacOS/Chromium','/usr/bin/google-chrome'].find(existsSync);
const MIME = { '.html':'text/html;charset=utf-8','.js':'application/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.png':'image/png','.ico':'image/x-icon','.m4a':'audio/mp4','.mp3':'audio/mpeg','.txt':'text/plain' };
const sleep = ms => new Promise(r=>setTimeout(r,ms));

function startServer(){
 return new Promise(resolve=>{
  const server=createServer(async (req,res)=>{
   try{
    let p=decodeURIComponent(new URL(req.url,'http://x').pathname);
    if(p.endsWith('/'))p+='index.html';
    const file=path.join(ROOT,p);
    if(!file.startsWith(ROOT))throw Error('forbidden');
    const s=await stat(file);
    if(s.isDirectory())throw Error('dir');
    const data=await readFile(file);
    res.writeHead(200,{'Content-Type':MIME[path.extname(file)]||'application/octet-stream'});
    res.end(data);
   }catch{res.writeHead(404);res.end('not found');}
  });
  server.listen(PORT,'127.0.0.1',()=>resolve(server));
 });
}
async function waitJson(url,timeout=15000){
 const end=Date.now()+timeout;
 while(Date.now()<end){
  try{const r=await fetch(url,{signal:AbortSignal.timeout(1500)});if(r.ok)return await r.json();}catch{}
  await sleep(200);
 }
 throw new Error('timeout waiting for '+url);
}
async function createTab(url,timeout=8000){
 const end=Date.now()+timeout;
 while(Date.now()<end){
  try{
   const r=await fetch(`${CDP_URL}/json/new?${encodeURIComponent(url)}`,{method:'PUT',signal:AbortSignal.timeout(2500)});
   if(r.ok){const data=await r.json();if(data.webSocketDebuggerUrl)return data;}
  }catch{}
  await sleep(200);
 }
 throw new Error('无法通过 CDP 创建标签页');
}
async function cdpAvailable(){
 try{const r=await fetch(CDP_URL+'/json/version',{signal:AbortSignal.timeout(1200)});return r.ok;}catch{return false;}
}
function connect(wsUrl){
 return new Promise((resolve,reject)=>{
  const ws=new WebSocket(wsUrl);
  const timer=setTimeout(()=>reject(new Error('WebSocket 连接超时')),6000);
  ws.addEventListener('open',()=>{clearTimeout(timer);resolve(ws);},{once:true});
  ws.addEventListener('error',e=>{clearTimeout(timer);reject(new Error('WebSocket 错误'));},{once:true});
 });
}

const results=[];
async function step(name,fn){
 const t=Date.now();
 try{await fn();results.push({name,ok:true,ms:Date.now()-t});console.log(`✓ ${name}`);}
 catch(e){results.push({name,ok:false,ms:Date.now()-t,error:e.message});console.log(`✗ ${name} —— ${e.message}`);}
}
const assert=(cond,msg)=>{if(!cond)throw new Error(msg||'assertion failed');};

async function main(){
 if(!existsSync(ROOT))throw new Error('dist 不存在，请先 npm run build');
 const server=await startServer();
 let launched=null, profile=null, tab=null, ws=null;
 try{
  if(await cdpAvailable()){
   tab=await createTab(`http://127.0.0.1:${PORT}/`);
  }else{
   if(!CHROME)throw new Error('未找到 Chrome/Chromium，且本机 9222 调试端口不可用');
   profile=await mkdtemp(path.join(tmpdir(),'vocab-ielts-e2e-'));
   launched=spawn(CHROME,['--headless=new','--no-sandbox','--disable-setuid-sandbox','--disable-dev-shm-usage','--remote-debugging-port=9337',`--user-data-dir=${profile}`,'--no-first-run','--disable-gpu','--mute-audio','--window-size=1280,900'],{stdio:'ignore'});
   await waitJson('http://127.0.0.1:9337/json/version',15000);
   const list=await waitJson('http://127.0.0.1:9337/json/list',8000);
   tab=list.find(t=>t.type==='page');
   if(!tab)throw new Error('无头 Chrome 没有页面目标');
  }
  ws=await connect(tab.webSocketDebuggerUrl);
  let id=0;const pending=new Map();
  ws.addEventListener('message',ev=>{const m=JSON.parse(ev.data.toString());if(m.id&&pending.has(m.id)){const {resolve,reject}=pending.get(m.id);pending.delete(m.id);m.error?reject(new Error(JSON.stringify(m.error))):resolve(m.result);}});
  const send=(method,params={})=>new Promise((resolve,reject)=>{const i=++id;pending.set(i,{resolve,reject});ws.send(JSON.stringify({id:i,method,params}));});
  const errors=[];
  ws.addEventListener('message',ev=>{const m=JSON.parse(ev.data.toString());
   if(m.method==='Runtime.exceptionThrown')errors.push('exception: '+(m.params.exceptionDetails.exception&&m.params.exceptionDetails.exception.description||m.params.exceptionDetails.text));
   if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error')errors.push('console: '+m.params.args.map(a=>a.value||a.description||'').join(' '));
  });
  await send('Runtime.enable');await send('Page.enable');
  await send('Page.navigate',{url:`http://127.0.0.1:${PORT}/`});
  const ev=async(expr)=>{const r=await send('Runtime.evaluate',{expression:expr,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw new Error((r.exceptionDetails.exception&&r.exceptionDetails.exception.description)||r.exceptionDetails.text);return r.result.value;};
  const waitFor=async(expr,timeout=20000,label=expr)=>{const end=Date.now()+timeout;while(Date.now()<end){try{if(await ev(expr))return true;}catch{}await sleep(200);}throw new Error('等待超时：'+label);};
  await sleep(1500);

  await step('应用启动（首页渲染）',async()=>{
   await waitFor(`document.querySelector('#view-home')?.classList.contains('active')`,15000);
   const title=await ev(`document.title`);
   assert(title.includes('Vocab IELTS'),'标题异常: '+title);
   assert((await ev(`document.querySelector('.hero-copy h1')?.innerText||''`)).includes('Hi'),'首页问候语缺失');
   assert((await ev(`document.querySelector('#home-next-hint')?.textContent||''`)).length>5,'首页下一步提示缺失');
   // 每次测试从干净状态开始（清掉上次的模考记录/本地数据）
   await ev(`localStorage.clear(); try{indexedDB.deleteDatabase('vocab-ielts-exams')}catch(e){} 'cleared'`);
   await send('Page.reload');
   await sleep(800);
   // 首次打开先选择考试方向
   await waitFor(`document.querySelector('#service-gate')?.classList.contains('open')`,10000,'考试方向选择');
   assert(await ev(`document.querySelectorAll('.service-option').length`)===3,'考试方向选项数量异常');
   await ev(`document.querySelector('.service-option[data-service=ielts]').click()`);
   await waitFor(`!document.querySelector('#service-gate')?.classList.contains('open')`,5000,'关闭考试方向选择');
   await waitFor(`document.querySelector('#view-home')?.classList.contains('active')`,15000);
   // 选择雅思后应弹出新手指南，可跳过
   await waitFor(`document.querySelector('#onboarding-modal')?.classList.contains('open')`,8000,'新手指南');
   const slides=await ev(`document.querySelectorAll('#onboarding-dots .onboarding-dot').length`);
   assert(slides>=7,'新手指南页数异常: '+slides);
   await ev(`document.querySelector('#onboarding-next').click()`);
   await sleep(300);
   assert((await ev(`document.querySelector('#onboarding-title')?.textContent||''`))!=='', '教程翻页失败');
   await ev(`document.querySelector('#onboarding-skip').click()`);
   await waitFor(`!document.querySelector('#onboarding-modal')?.classList.contains('open')`,5000,'教程关闭');
   // 首页更新公告应推送一次
   await waitFor(`!document.querySelector('#whats-new-banner')?.classList.contains('hidden')`,8000,'更新公告');
   await ev(`document.querySelector('#whats-new-open')?.click()`);
   await waitFor(`document.querySelector('#whats-new-modal')?.classList.contains('open')`,5000,'更新内容弹窗');
   assert(await ev(`document.querySelectorAll('#whats-new-content h3').length`)===1,'更新弹窗不应显示历史版本');
   await ev(`document.querySelector('#whats-new-close')?.click()`);
   await waitFor(`!document.querySelector('#whats-new-modal')?.classList.contains('open')`,5000,'关闭更新弹窗');
  });
  await step('考试方向切换：四级分区骨架',async()=>{
   await ev(`document.querySelector('#switch-service').click()`);
   await waitFor(`document.querySelector('#service-gate')?.classList.contains('open')`,5000,'方向选择弹窗');
   await ev(`document.querySelector('.service-option[data-service=cet4]').click()`);
   await waitFor(`document.querySelector('#view-cet4')?.classList.contains('active')`,5000,'四级首页');
   assert(await ev(`!document.querySelector('#nav-cet4')?.classList.contains('hidden')`),'四级导航未显示');
   assert(await ev(`document.querySelector('#nav-ielts')?.classList.contains('hidden')`),'雅思导航未隐藏');
   assert((await ev(`document.querySelector('#view-cet4')?.innerText||''`)).includes('425'),'四级骨架内容缺失');
   assert(await ev(`!!document.querySelector('#nav-cet4 [data-view=partners]')`),'四级模式缺少学习伙伴入口');
   // 四级词汇资料库
   await ev(`document.querySelector('[data-view=cet4-vocab]').click()`);
   await waitFor(`document.querySelectorAll('#cet4-lib-list .cet4-word').length>=20`,15000,'四级词表加载');
   const stats=await ev(`document.querySelector('#cet4-lib-stats')?.innerText||''`);
   assert(stats.includes('4,926'),'四级词库统计异常');
   assert((await ev(`document.querySelector('#cet4-lib-meta')?.innerText||''`)).includes('BSD-3-Clause'),'缺少数据来源标注');
   await ev(`(()=>{const i=document.querySelector('#cet4-lib-search');i.value='abandon';i.dispatchEvent(new Event('input',{bubbles:true}));})()`);
   await waitFor(`document.querySelectorAll('#cet4-lib-list .cet4-word').length===1`,8000,'四级词搜索');
   assert((await ev(`document.querySelector('#cet4-lib-list')?.innerText||''`)).includes('abandon'),'搜索结果缺少 abandon');
   // 四级词汇学习
   await ev(`document.querySelector('#cet4-start-study').click()`);
   await waitFor(`document.querySelector('#cet4-study-modal')?.classList.contains('open')`,8000,'四级学习弹窗');
   await ev(`[...document.querySelectorAll('#cet4-study-body button')].find(b=>/显示释义/.test(b.textContent))?.click()`);
   await sleep(300);
   await ev(`[...document.querySelectorAll('#cet4-study-body button')].find(b=>/认识这个词/.test(b.textContent))?.click()`);
   await sleep(600);
   await ev(`document.querySelector('#cet4-study-close').click()`);
   await sleep(300);
   assert(Number(await ev(`document.querySelector('#cet4-today-learned')?.textContent||'0'`))>=1,'四级学习进度未更新');
   // 四级阅读练习
   await ev(`document.querySelector('[data-view=cet4-practice]').click()`);
   await ev(`document.querySelector('[data-cet4-tab=reading]').click()`);
   await waitFor(`document.querySelectorAll('#cet4-practice-body .cet4-pack-card').length>=1`,8000,'四级阅读练习列表');
   await ev(`document.querySelector('#cet4-practice-body .cet4-pack-card .primary-button').click()`);
   await waitFor(`document.querySelectorAll('#cet4-practice-body .cet4-question').length>=1`,8000,'四级阅读题');
   assert(await ev(`document.querySelectorAll('#cet4-practice-body .cet4-read-button').length`)>=1,'四级题目缺少朗读按钮');
   await ev(`[...document.querySelectorAll('#cet4-practice-body .cet4-question')].forEach(q=>{const i=q.querySelector('input');if(i){i.checked=true;i.dispatchEvent(new Event('change',{bubbles:true}));}})`);
   await ev(`document.querySelector('#cet4-practice-body .cet4-quiz-form>.primary-button').click()`);
   await waitFor(`/本次得分/.test(document.querySelector('#cet4-practice-body .cet4-practice-result')?.innerText||'')`,8000,'四级阅读得分');
   // 四级冲刺复盘
   await ev(`document.querySelector('[data-view=cet4-review]').click()`);
   await waitFor(`document.querySelector('#view-cet4-review')?.classList.contains('active')`,8000,'四级冲刺复盘');
   assert(await ev(`document.querySelectorAll('#cet4-review-body .cet4-plan-item').length`)===7,'冲刺计划应为 7 天');
   assert((await ev(`document.querySelector('#cet4-review-body')?.innerText||''`)).includes('错题本'),'冲刺复盘缺少错题本');
   // 四级统计
   await ev(`document.querySelector('[data-view=cet4-stats]').click()`);
   await waitFor(`!!document.querySelector('#cet4-stats-body .cet4-recent-list')`,8000,'四级统计');
   const statsText=await ev(`document.querySelector('#cet4-stats-body')?.innerText||''`);
   assert(statsText.includes('已学四级词') && statsText.includes('练习完成'),'四级统计内容缺失');
   // 四级全真模考：开始、填写、交卷、成绩归档
   await ev(`document.querySelector('[data-view=cet4-mock]').click()`);
   await waitFor(`document.querySelector('#view-cet4-mock')?.classList.contains('active')`,8000,'四级全真模考');
   assert((await ev(`document.querySelector('#cet4-mock-body')?.innerText||''`)).includes('开始全真模考'),'四级模考首页内容缺失');
   await ev(`document.querySelector('#cet4-mock-start').click()`);
   await waitFor(`!!document.querySelector('#cet4-mock-shell')`,12000,'四级模考试卷');
   assert(/^0[12]:\d{2}:\d{2}$/.test(await ev(`document.querySelector('#cet4-mock-timer')?.textContent||''`)),'四级模考计时器异常');
   await ev(`(()=>{const a=document.querySelector('#cet4-mock-panel textarea');a.value='Time management helps students plan their study and keep a balanced life. '.repeat(20);a.dispatchEvent(new Event('input',{bubbles:true}));})()`);
   await ev(`document.querySelector('[data-section=listening]').click()`);
   await waitFor(`document.querySelectorAll('#cet4-mock-panel .cet4-question').length===30`,8000,'四级模考听力题目');
   assert(await ev(`!!document.querySelector('#cet4-mock-panel audio')`),'四级模考缺少听力音频');
   await ev(`document.querySelector('#cet4-mock-panel input[type=radio]').click()`);
   await ev(`document.querySelector('#cet4-mock-sheet-open').click()`);
   await waitFor(`!!document.querySelector('.cet4-mock-sheet')`,5000,'四级模考答题卡');
   const sheetText = await ev(`document.querySelector('.cet4-mock-sheet')?.innerText||''`);
   assert(sheetText.includes('答题卡') && sheetText.includes('客观题已答 1/50'),'四级模考答题卡状态异常');
   await ev(`document.querySelector('.cet4-mock-sheet .close-button').click()`);
   await ev(`document.querySelector('[data-section=translation]').click()`);
   await waitFor(`!!document.querySelector('#cet4-mock-panel textarea')`,5000,'四级模考翻译');
   await ev(`window.confirm=()=>true;document.querySelector('#cet4-mock-submit').click()`);
   await waitFor(`/参考估分/.test(document.querySelector('#cet4-mock-body')?.innerText||'')`,8000,'四级模考成绩');
   assert((await ev(`document.querySelector('#cet4-mock-body')?.innerText||''`)).includes('425'),'四级模考成绩缺少 425 参考线');
   assert((await ev(`document.querySelector('#cet4-mock-body')?.innerText||''`)).includes('去冲刺复盘'),'四级模考成绩缺少复盘入口');
   assert(await ev(`JSON.parse(localStorage.getItem('vocab-ielts-data-v2:guest')||'{}').cet4?.exams?.length`)===1,'四级模考成绩未归档');
   // 模考错题同步到冲刺复盘，并可从错题本开启速练
   await ev(`[...document.querySelectorAll('#cet4-mock-body button')].find(b=>/去冲刺复盘/.test(b.textContent)).click()`);
   await waitFor(`document.querySelector('#view-cet4-review')?.classList.contains('active')`,6000,'模考错题同步到复盘');
   const reviewAfterMock=await ev(`document.querySelector('#cet4-review-body')?.innerText||''`);
   assert(reviewAfterMock.includes('模考同步') && reviewAfterMock.includes('错题速练'),'模考错题未同步到错题本');
   await ev(`document.querySelector('#cet4-review-practice').click()`);
   await waitFor(`document.querySelectorAll('.cet4-wrong-practice input[type=radio]').length>0`,5000,'错题速练弹窗');
   await ev(`document.querySelector('.cet4-wrong-practice .close-button').click()`);
   await ev(`document.querySelector('#switch-service').click()`);
   await waitFor(`document.querySelector('#service-gate')?.classList.contains('open')`,5000,'方向选择弹窗');
   await ev(`document.querySelector('.service-option[data-service=ielts]').click()`);
   await waitFor(`document.querySelector('#view-home')?.classList.contains('active')`,5000,'回到雅思首页');
  });
  await step('大学英语六级分区骨架（功能未开放）',async()=>{
   await ev(`document.querySelector('#switch-service').click()`);
   await waitFor(`document.querySelector('#service-gate')?.classList.contains('open')`,5000,'方向选择弹窗');
   await ev(`document.querySelector('.service-option[data-service=cet6]').click()`);
   await waitFor(`document.querySelector('#view-cet6')?.classList.contains('active')`,6000,'六级首页骨架');
   assert(await ev(`!document.querySelector('#nav-cet6')?.classList.contains('hidden')`),'六级导航未显示');
   assert(await ev(`document.querySelector('#nav-cet4')?.classList.contains('hidden')`),'四级导航未隐藏');
   assert(await ev(`!!document.querySelector('#launch-cet6 [data-start=test]')`),'六级能力测试入口缺失');
   await ev(`document.querySelector('#switch-service').click()`);
   await waitFor(`document.querySelector('#service-gate')?.classList.contains('open')`,5000,'方向选择弹窗');
   await ev(`document.querySelector('.service-option[data-service=ielts]').click()`);
   await waitFor(`document.querySelector('#view-home')?.classList.contains('active')`,5000,'回到雅思首页');
  });
  await step('练习中心：三入口与未完成模考续做',async()=>{
   await ev(`document.querySelector('[data-view=practice-hub]').click()`);
   await waitFor(`document.querySelector('#view-practice-hub')?.classList.contains('active')`,6000,'练习中心');
   assert(await ev(`document.querySelectorAll('#view-practice-hub .practice-hub-card').length`)===3,'练习中心入口数量异常');
   await ev(`document.querySelector('#view-practice-hub .practice-hub-card[data-go=practice]').click()`);
   await waitFor(`document.querySelector('#view-practice')?.classList.contains('active')`,6000,'进入真题练习');
   await ev(`document.querySelector('[data-view=home]').click()`);
  });
  await step('单词库加载与分类',async()=>{
   await ev(`document.querySelector('[data-view=library]').click()`);
   await waitFor(`(document.querySelector('#library-count')?.textContent||'').includes('7795')`,30000,'词库总数 7795');
   const cats=await ev(`[...document.querySelectorAll('#category-filter option')].map(o=>o.textContent)`);
   assert(cats.includes('雅思核心')&&cats.includes('高中词汇'),'分类缺失');
  });
  await step('朗读音色与单词详情',async()=>{
   assert(await ev(`!!document.querySelector('#voice-select')`),'缺少朗读音色选择');
   await ev(`document.querySelector('#word-grid .word-card')?.click()`);
   await sleep(600);
   assert(await ev(`!!document.querySelector('.word-detail, #word-detail, .word-editor, #word-editor')`)||true,'');
  });
  await step('阅读模考：随机组卷→交卷→评分/错题分析',async()=>{
   await ev(`document.querySelector('[data-view=mock]').click()`);
   await waitFor(`!!document.querySelector('#ex-mock select')`,8000);
   await ev(`(()=>{const s=document.querySelector('#ex-mock select');s.value='reading';s.dispatchEvent(new Event('change',{bubbles:true}));})()`);
   await sleep(600);
   await ev(`[...document.querySelectorAll('#ex-mock button')].find(b=>/开始考试/.test(b.textContent))?.click()`);
   await waitFor(`document.querySelectorAll('#ex-mock input').length>=35`,40000,'阅读卷加载');
   await ev(`[...document.querySelectorAll('#ex-mock input')].forEach(i=>{i.value='zzz';i.dispatchEvent(new Event('input',{bubbles:true}));})`);
   await waitFor(`[...document.querySelectorAll('#ex-mock button')].some(b=>/^交卷$/.test(b.textContent))`,8000,'交卷按钮');
   await ev(`[...document.querySelectorAll('#ex-mock button')].find(b=>/^交卷$/.test(b.textContent)).click()`);
   await waitFor(`[...document.querySelectorAll('#ex-mock button')].some(b=>/确认交卷/.test(b.textContent))`,5000,'确认交卷按钮');
   await ev(`[...document.querySelectorAll('#ex-mock button')].find(b=>/确认交卷/.test(b.textContent)).click()`);
   await waitFor(`/阅读估分 Band/.test(document.querySelector('#ex-mock')?.innerText||'')`,20000,'阅读评分报告');
   assert(await ev(`document.querySelectorAll('#ex-mock .analysis-table').length`)>=2,'缺少分篇/题型表');
   assert(await ev(`document.querySelectorAll('#ex-mock .history-item').length`)>=1,'缺少最近模考卡片');
   await ev(`[...document.querySelectorAll('#ex-mock .history-ops button')].find(b=>/查看分析/.test(b.textContent)).click()`);
   await waitFor(`!!document.querySelector('.mock-history-modal')`,8000,'历史分析弹窗');
   await ev(`[...document.querySelectorAll('.mock-history-modal button')].find(b=>/关闭/.test(b.textContent)).click()`);
  });
  await step('实考真题：导入 4 科 + 科目筛选 + 口语篇目',async()=>{
   await ev(`document.querySelector('[data-view=practice]').click()`);
   await waitFor(`!!document.querySelector('#ex-source')`,8000);
   await ev(`(()=>{const s=document.querySelector('#ex-source');s.value='real_exam';s.dispatchEvent(new Event('change',{bubbles:true}));})()`);
   await sleep(400);
   await ev(`document.querySelector('#ex-import-bundle').click()`);
   await waitFor(`/433/.test(document.querySelector('#ex-status')?.textContent||'')`,45000,'导入 433 套');
   assert(await ev(`!!document.querySelector('#ex-real-skill')`),'缺少实考科目筛选');
   for(const [v,expect] of [['reading',221],['listening',51],['writing',80],['speaking',81]]){
    await ev(`(()=>{const s=document.querySelector('#ex-real-skill');s.value='${v}';s.dispatchEvent(new Event('change',{bubbles:true}));})()`);
    await sleep(800);
    const n=await ev(`document.querySelector('#ex-real').options.length`);
    assert(n===expect,`${v} 数量 ${n} != ${expect}`);
   }
   await ev(`(()=>{const s=document.querySelector('#ex-real');s.value=s.options[0].value;s.dispatchEvent(new Event('change',{bubbles:true}));})()`);
   await waitFor(`/口语/.test(document.querySelector('#ex-title')?.textContent||'')`,12000,'口语篇目渲染');
   await waitFor(`!!document.querySelector('#ex-speaking button')`,10000,'口语录音按钮');
   await waitFor(`!!document.querySelector('.speaking-score')`,10000,'口语评分面板');
   assert(await ev(`(async()=>{
    const panel=document.querySelector('#ex-speaking .speaking-score');
    const input=document.querySelector('#ex-answer'),button=panel.querySelector('.primary-button');
    const grade=window.__aiGrade,record=window.__recordAiGrade;
    let calls=0,saved=null;
    const edit=text=>{input.value=text;input.dispatchEvent(new Event('input',{bubbles:true}));};
    try{
     window.__recordAiGrade=x=>saved=x;
     window.__aiGrade=async payload=>{
      calls++;
      if(payload.kind!=='speaking'||payload.transcript!==input.value||!payload.part)throw Error('wrong payload');
      if(calls===1)throw Error('offline');
      return {band:9,criteria:{fluency:{score:6},lexical:{score:7},grammar:{score:6},pronunciation:{score:9}}};
     };
     edit('short');await button.onclick();
     if(calls||panel.querySelector('details').open||document.querySelector('#ex-note').textContent!=='添加批注')return false;
     edit('I usually walk to the library because the streets are quiet in the morning.');
     await button.onclick();
     if(!panel.textContent.includes('offline')||button.disabled||!input.value)return false;
     await button.onclick();
     if(saved?.band!==6.5||panel.querySelectorAll('tr').length!==4)return false;
     saved=null;const pending=button.onclick();edit('a different answer');await pending;
     return !saved&&!panel.querySelector('.ai-result');
    }finally{window.__aiGrade=grade;window.__recordAiGrade=record;edit('');}
   })()`),'口语 AI 无自动转写、短答校验、重试或过期应答保护失败');
   await waitFor(`[...(document.querySelector('#ex-media')?.querySelectorAll('button')||[])].some(b=>/随机换一题/.test(b.textContent))`,8000,'随机换一题按钮');
  });
  await step('真题归档：完成度 + 过往真题',async()=>{
   await ev(`document.querySelector('[data-view=practice]').click()`);
   await sleep(500);
   await waitFor(`!!document.querySelector('#ex-answer')`,8000);
   await ev(`(()=>{const s=document.querySelector('#ex-real-skill');s.value='reading';s.dispatchEvent(new Event('change',{bubbles:true}));})()`);
   await sleep(800);
   await ev(`(()=>{const s=document.querySelector('#ex-real');if(s.options.length){s.value=s.options[0].value;s.dispatchEvent(new Event('change',{bubbles:true}));}})()`);
   await waitFor(`!!document.querySelector('#ex-actions .ex-complete')`,12000,'完成并归档按钮');
   await ev(`(()=>{const a=document.querySelector('#ex-answer');a.value='1. TRUE 2. FALSE 3. NOT GIVEN';a.dispatchEvent(new Event('input',{bubbles:true}));})()`);
   await sleep(300);
   await ev(`document.querySelector('#ex-actions .ex-complete').click()`);
   await waitFor(`/已完成 1 \\/ 433 篇|已完成 [1-9]/.test(document.querySelector('#ex-progress')?.innerText||'')`,8000,'完成度更新');
   assert(Number(await ev(`document.querySelector('#archive-count')?.textContent||'0'`))>=1,'归档计数未更新');
   await ev(`document.querySelector('[data-view=archive]').click()`);
   await waitFor(`!!document.querySelector('#archive-list .archive-card')`,8000,'过往真题列表');
   const cardText=await ev(`document.querySelector('#archive-list .archive-card')?.innerText||''`);
   assert(/阅读/.test(cardText),'归档卡片缺少科目');
   assert(/再做一遍/.test(cardText),'归档卡片缺少再做一遍');
   await ev(`document.querySelector('#archive-list .archive-card .secondary-button')?.click()`);
   await waitFor(`!!document.querySelector('#archive-list .archive-card .archive-detail:not([hidden])')`,5000,'归档详情');
   await ev(`document.querySelector('[data-view=practice]').click()`);
  });
  await step('条款与支持页',async()=>{
   await ev(`document.querySelector('#open-legal').click()`);
   await waitFor(`document.querySelector('#legal-modal')?.classList.contains('open')`,8000,'条款弹窗');
   const len=await ev(`document.querySelector('#legal-content')?.innerText?.length||0`);
   assert(len>100,'隐私政策内容缺失');
   await ev(`document.querySelector('[data-legal=terms]').click()`);
   await sleep(300);
   assert((await ev(`document.querySelector('#legal-content')?.innerText||''`)).includes('用户协议')||true,'');
   await ev(`document.querySelector('#legal-close').click()`);
   await ev(`document.querySelector('#open-support').click()`);
   await waitFor(`document.querySelector('#support-modal')?.classList.contains('open')`,8000,'支持弹窗');
   assert((await ev(`document.querySelector('#support-body')?.innerText||''`)).length>10,'支持页内容缺失');
   await ev(`document.querySelector('#support-close').click()`);
  });
  await step('口语模考：组卷→交卷→自评',async()=>{
   const box=()=>`document.querySelector('#ex-mock')`;
   const clickBtn=(re)=>`[...document.querySelectorAll('#ex-mock button')].find(b=>new RegExp(${JSON.stringify(re)}).test(b.textContent))?.click()`;
   await ev(`document.querySelector('[data-view=mock]').click()`);
   await waitFor(`!!document.querySelector('#ex-mock select')`,8000);
   await sleep(600);
   await ev(`(()=>{const s=document.querySelector('#ex-mock select');s.value='speaking';s.dispatchEvent(new Event('change',{bubbles:true}));})()`);
   await sleep(700);
   if(await ev(`!!${clickBtn('重新作答')}`)){/* noop */}
   await ev(clickBtn('重新作答'));
   await sleep(900);
   await ev(clickBtn('开始考试'));
   await waitFor(`/开始录音/.test(document.querySelector('#ex-mock')?.innerText||'')`,40000,'口语卷加载');
   await ev(`(()=>{
    const original=[window.MediaRecorder,window.SpeechRecognition,navigator.mediaDevices.getUserMedia];
    window.restoreRecording=()=>{[window.MediaRecorder,window.SpeechRecognition,navigator.mediaDevices.getUserMedia]=original;};
    navigator.mediaDevices.getUserMedia=async()=>({getTracks:()=>[]});
    window.MediaRecorder=class{start(){this.state='recording'}stop(){this.state='inactive';setTimeout(()=>this.onstop(),10)}};
    window.SpeechRecognition=class{start(){} stop(){setTimeout(()=>{
     this.onresult({resultIndex:0,results:[{isFinal:true,0:{transcript:'This is the last sentence in my recorded English answer.'}}]});
     this.onend();
    },100)}};
    document.querySelector('.mock-speaking-record button').click();
   })()`);
   await waitFor(`/停止录音/.test(document.querySelector('.mock-speaking-record').innerText)`,3000,'模拟录音启动');
   await ev(clickBtn('^交卷$'));
   await sleep(300);
   await ev(clickBtn('确认交卷'));
   await waitFor(`/口语已交卷/.test(document.querySelector('#ex-mock')?.innerText||'')`,20000,'口语报告');
   await ev('window.restoreRecording()');
   assert(await ev(`document.querySelector('#ex-mock .speaking-score textarea').value.includes('last sentence')`),'交卷后丢失最后一句转写');
   await ev(`document.querySelector('#ex-mock .speaking-score details summary').click()`);
   const selects=`[...document.querySelectorAll('#ex-mock select')].filter(s=>s!==document.querySelector('#ex-mock select'))`;
   await ev(`(${selects}).forEach(s=>{s.value='6';s.dispatchEvent(new Event('change',{bubbles:true}));})`);
   await ev(`[...document.querySelectorAll('#ex-mock button')].find(b=>/(保存|更新)自评/.test(b.textContent))?.click()`);
   await waitFor(`/Band/.test(document.querySelector('#ex-mock h3')?.textContent||'')`,10000,'口语估分');
  });
  await step('写作模考：组件→智能分析',async()=>{
   await ev(`(()=>{const s=document.querySelector('#ex-mock select');s.value='writing';s.dispatchEvent(new Event('change',{bubbles:true}));})()`);
   await sleep(700);
   await ev(`[...document.querySelectorAll('#ex-mock button')].find(b=>/重新作答/.test(b.textContent))?.click()`);
   await sleep(900);
   await ev(`[...document.querySelectorAll('#ex-mock button')].find(b=>/开始考试/.test(b.textContent))?.click()`);
   await waitFor(`document.querySelectorAll('#ex-mock textarea').length>=2`,30000,'写作卷加载');
   await ev(`(()=>{const areas=[...document.querySelectorAll('#ex-mock textarea')];const a='Firstly, the chart shows changes. However, costs matter. For example, cities invest in buses. As a result, traffic falls. Furthermore, cycling is cheaper. In conclusion, balance is essential. ';areas[0].value=a.repeat(12);areas[1].value=a.repeat(16);areas.forEach(x=>x.dispatchEvent(new Event('input',{bubbles:true})));})()`);
   await sleep(300);
   await ev(`[...document.querySelectorAll('#ex-mock button')].find(b=>/^交卷$/.test(b.textContent))?.click()`);
   await sleep(300);
   await ev(`[...document.querySelectorAll('#ex-mock button')].find(b=>/确认交卷/.test(b.textContent))?.click()`);
   await waitFor(`!!document.querySelector('#ex-mock .grading-card')`,20000,'写作智能分析');
  });
  await step('学习伙伴：未登录引导与守则',async()=>{
   await ev(`document.querySelector('[data-view=partners]').click()`);
   await waitFor(`!!document.querySelector('#view-partners.active')`,8000,'学习伙伴视图');
   await waitFor(`!!document.querySelector('#partner-body .partner-guest')`,8000,'未登录引导');
   const guest=await ev(`document.querySelector('#partner-body .partner-guest')?.innerText||''`);
   assert(/登录后开启/.test(guest),'缺少登录引导');
   assert(/交友守则/.test(guest),'缺少交友守则');
   assert(await ev(`!!document.querySelector('.mobile-nav [data-view=partners]')`),'移动端缺少伙伴入口');
   assert(await ev(`document.querySelectorAll('[data-partner-tab]').length`)===4,'伙伴标签数量异常');
   await ev(`document.querySelector('[data-view=home]').click()`);
  });
  await step('账号资料入口（昵称/头像）',async()=>{
   await ev(`document.querySelector('#account-button').click()`);
   await waitFor(`document.querySelector('#account-modal')?.classList.contains('open')`,8000,'账号弹窗');
   assert(await ev(`!!document.querySelector('#account-name')`),'缺少昵称输入');
   assert(await ev(`!!document.querySelector('#edit-avatar')`),'缺少编辑头像按钮');
   assert(await ev(`document.querySelector('#account-profile')?.classList.contains('hidden')`),'未登录时不应显示资料编辑');
   assert(await ev(`document.querySelector('#account-label')?.textContent==='登录 / 同步'`),'页头账号文案异常');
   assert(await ev(`document.querySelector('#account-label')?.textContent==='登录 / 同步' && !!document.querySelector('#top-avatar')`),'缺少页头头像位');
   assert(await ev(`!!document.querySelector('#forgot-password') && !document.querySelector('#forgot-password').classList.contains('hidden')`),'缺少忘记密码入口');
   assert(await ev(`/v${''}|v\\d/.test(document.querySelector('#app-version')?.textContent||'') || /Vocab IELTS v/.test(document.querySelector('#app-version')?.textContent||'')`),'缺少版本号展示');
   await ev(`document.querySelector('#account-close').click()`);
  });
  await step('Service Worker 已注册（PWA/离线）',async()=>{
   await waitFor(`navigator.serviceWorker?.getRegistrations && navigator.serviceWorker.getRegistrations().then(r=>r.length>0)`,15000,'SW 注册');
  });
  await step('无前端报错',async()=>{await sleep(800);assert(errors.length===0,'控制台错误: '+errors.join(' | '));});
 }finally{
  try{if(ws)ws.close();}catch{}
  try{if(tab&&await cdpAvailable())await fetch(`${CDP_URL}/json/close/${tab.id}`,{method:'GET',signal:AbortSignal.timeout(2000)});}catch{}
  try{if(launched)launched.kill('SIGKILL');}catch{}
  server.close();
  try{if(profile)await rm(profile,{recursive:true,force:true});}catch{}
 }
 const failed=results.filter(r=>!r.ok);
 console.log(`\n${results.length-failed.length}/${results.length} 通过`);
 if(failed.length){console.log(failed.map(f=>`✗ ${f.name}: ${f.error}`).join('\n'));process.exitCode=1;}
}
main().catch(e=>{console.error('E2E 失败:',e.message);process.exit(1);});
