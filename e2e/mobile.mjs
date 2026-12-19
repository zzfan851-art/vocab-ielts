#!/usr/bin/env node
// 移动端冒烟测试：分别用 iPhone Safari / Android Chrome 的 UA 与视口验证。
// 重点覆盖朗读入口、四级练习布局、底部导航与横向溢出。
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import path from 'node:path';

const ROOT = path.resolve(process.cwd(), 'dist');
const PORT = 8918;
let cdpBase = process.env.E2E_CDP_URL || 'http://127.0.0.1:9222';
const CHROME = ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/Applications/Chromium.app/Contents/MacOS/Chromium','/usr/bin/google-chrome'].find(existsSync);
const MIME = { '.html':'text/html;charset=utf-8','.js':'application/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.png':'image/png','.ico':'image/x-icon','.m4a':'audio/mp4','.mp3':'audio/mpeg','.txt':'text/plain' };
const sleep = ms => new Promise(r => setTimeout(r, ms));

const DEVICES = [
  {
    name: 'iPhone Safari',
    width: 393, height: 852, scale: 3, mobile: true,
    ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
    platform: 'iPhone'
  },
  {
    name: 'Android Chrome',
    width: 412, height: 915, scale: 2.625, mobile: true,
    ua: 'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
    platform: 'Linux armv8l'
  }
];

function startServer() {
  return new Promise(resolve => {
    const server = createServer(async (req, res) => {
      try {
        let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
        if (p.endsWith('/')) p += 'index.html';
        const file = path.join(ROOT, p);
        if (!file.startsWith(ROOT)) throw Error('forbidden');
        const s = await stat(file);
        if (s.isDirectory()) throw Error('dir');
        const data = await readFile(file);
        const headers = { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' };
        const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
        if (range) {
          const start = Number(range[1]);
          const end = range[2] ? Math.min(Number(range[2]), data.length - 1) : data.length - 1;
          if (start > end) { res.writeHead(416, { 'Content-Range': 'bytes */' + data.length }); res.end(); return; }
          res.writeHead(206, { ...headers, 'Content-Range': 'bytes ' + start + '-' + end + '/' + data.length, 'Content-Length': end - start + 1 });
          res.end(data.subarray(start, end + 1));
          return;
        }
        res.writeHead(200, { ...headers, 'Content-Length': data.length });
        res.end(req.method === 'HEAD' ? undefined : data);
      } catch { res.writeHead(404); res.end('not found'); }
    });
    server.listen(PORT, '127.0.0.1', () => resolve(server));
  });
}
async function waitJson(url, timeout = 15000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    try { const r = await fetch(url, { signal: AbortSignal.timeout(1500) }); if (r.ok) return await r.json(); } catch {}
    await sleep(200);
  }
  throw new Error('timeout: ' + url);
}
async function cdpAvailable() {
  try { const r = await fetch(cdpBase + '/json/version', { signal: AbortSignal.timeout(1200) }); return r.ok; } catch { return false; }
}
async function createTab(url) {
  const end = Date.now() + 8000;
  while (Date.now() < end) {
    try {
      const r = await fetch(`${cdpBase}/json/new?${encodeURIComponent(url)}`, { method: 'PUT', signal: AbortSignal.timeout(2500) });
      if (r.ok) { const d = await r.json(); if (d.webSocketDebuggerUrl) return d; }
    } catch {}
    await sleep(200);
  }
  throw new Error('无法创建移动端标签页');
}
function connect(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    const t = setTimeout(() => reject(new Error('WebSocket 连接超时')), 6000);
    ws.addEventListener('open', () => { clearTimeout(t); resolve(ws); }, { once: true });
    ws.addEventListener('error', () => { clearTimeout(t); reject(new Error('WebSocket 错误')); }, { once: true });
  });
}

const results = [];
async function step(name, fn) {
  try { await fn(); results.push({ name, ok: true }); console.log(`✓ ${name}`); }
  catch (e) { results.push({ name, ok: false, error: e.message }); console.log(`✗ ${name} —— ${e.message}`); }
}
const assert = (cond, msg) => { if (!cond) throw new Error(msg || 'assertion failed'); };

async function runDevice(device, tab) {
  const ws = await connect(tab.webSocketDebuggerUrl);
  let id = 0;
  const pending = new Map();
  const pageErrors = [];
  ws.addEventListener('message', ev => {
    const m = JSON.parse(ev.data.toString());
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result); return; }
    if (m.method === 'Runtime.exceptionThrown') pageErrors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => { const i = ++id; pending.set(i, { resolve, reject }); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async expr => {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, userGesture: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const waitFor = async (expr, timeout = 12000, label = expr) => {
    const end = Date.now() + timeout;
    while (Date.now() < end) { try { if (await ev(expr)) return true; } catch {} await sleep(200); }
    throw new Error('等待超时：' + label);
  };
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: device.width, height: device.height, deviceScaleFactor: device.scale, mobile: device.mobile });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await send('Emulation.setUserAgentOverride', { userAgent: device.ua, platform: device.platform });
  await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/` });
  await waitFor(`document.readyState === 'complete'`, 20000, '应用启动');
  await ev(`localStorage.clear()`);
  await send('Page.reload');
  await waitFor(`document.querySelector('#service-gate')?.classList.contains('open')`, 20000, '首次启动方向选择');

  await step(`${device.name}：启动与移动端切换入口`, async () => {
    assert(await ev(`document.querySelector('#service-gate')?.classList.contains('open')`), '首次启动未要求选择方向');
    await ev(`document.querySelector('.service-option[data-service=ielts]').click()`);
    await waitFor(`!document.querySelector('#service-gate')?.classList.contains('open')`, 6000, '关闭方向选择');
    await ev(`document.querySelector('#onboarding-skip')?.click()`);
    await ev(`document.querySelector('#whats-new-dismiss')?.click()`);
    await waitFor(`document.querySelector('#mobile-service-switch')`, 6000, '手机模式切换');
    const switchVisible = await ev(`getComputedStyle(document.querySelector('#mobile-service-switch')).display !== 'none'`);
    assert(await ev(`document.querySelector('#install-app-button').offsetWidth > 0`), '安装入口不可见');
    await ev(`const installEvent=new Event('beforeinstallprompt',{cancelable:true}); installEvent.prompt=()=>Promise.reject(new Error('unavailable')); dispatchEvent(installEvent); document.querySelector('#install-app-button').click(); 'ok'`);
    await waitFor(`!!document.querySelector('#install-guide[open]')`, 3000, '安装指引');
    assert(await ev(`document.querySelector('#install-guide input').value==='https://ielts.games/'`), '安装网址错误');
    await ev(`document.querySelector('#install-guide button').click()`);
    await waitFor(`!document.querySelector('#install-guide')`, 3000, '关闭安装指引');
    await ev(`document.querySelector('#install-app-button').click()`);
    assert(await ev(`!!document.querySelector('#install-guide[open]')`),'无原生提示时未显示指引');
    await ev(`document.querySelector('#install-guide button').click()`);
    assert(switchVisible, '手机端切换模式按钮不可见');
    assert(await ev(`document.documentElement.scrollWidth <= window.innerWidth + 1`), '首页存在横向溢出');
  });

  await step(`${device.name}：雅思背词喇叭单次朗读`, async () => {
    await ev(`window.__speakCalls=0; window.__speechMode='noop'; if(!window.__nativeSpeak) window.__nativeSpeak=speechSynthesis.speak.bind(speechSynthesis); speechSynthesis.speak=(u)=>{window.__speakCalls++; if(window.__speechMode==='throw') throw new Error('forced speech failure'); if(window.__speechMode==='native') return window.__nativeSpeak(u);}; 'ok'`);
    await ev(`document.querySelector('#start-learning').click()`);
    await waitFor(`document.querySelector('#study-modal')?.classList.contains('open')`, 8000, '背词弹窗');
    await sleep(700); // 等自动发音结束后再单独计数
    await ev(`window.__speakCalls=0`);
    const before = await ev(`window.__speakCalls`);
    await ev(`document.querySelector('#card-sound').click()`);
    await sleep(500);
    const after = await ev(`window.__speakCalls`);
    assert(after - before === 1, `雅思喇叭触发 ${after - before} 次朗读（预期 1）`);
    await ev(`document.querySelector('#close-study').click()`);
  });

  await step(`${device.name}：四级词汇喇叭与练习布局`, async () => {
    await ev(`document.querySelector('#mobile-service-switch').click()`);
    await waitFor(`document.querySelector('#service-gate')?.classList.contains('open')`, 5000, '切换方向弹窗');
    await ev(`document.querySelector('.service-option[data-service=cet4]').click()`);
    await waitFor(`document.querySelector('#view-cet4')?.classList.contains('active')`, 6000, '四级首页');
    assert(await ev(`document.querySelector('#install-app-button').offsetWidth>0 && document.querySelector('#top-theme').getBoundingClientRect().right<=innerWidth+1`),'四级安装或顶栏布局异常');
    assert(await ev(`!!document.querySelector('.mobile-nav [data-view=cet4-mock]')`),'四级移动端缺少全真模考入口');
    await ev(`document.querySelector('.mobile-nav [data-view=cet4-mock]').click()`);
    await waitFor(`document.querySelector('#view-cet4-mock')?.classList.contains('active')`, 6000, '四级移动端模考页');
    assert((await ev(`document.querySelector('#cet4-mock-body')?.innerText||''`)).includes('开始全真模考'),'四级移动端模考内容缺失');
    await ev(`document.querySelector('.mobile-nav [data-view=cet4-vocab]').click()`);
    await waitFor(`document.querySelectorAll('#cet4-lib-list .cet4-word').length >= 20`, 15000, '四级词表');
    const before = await ev(`window.__speakCalls`);
    await ev(`document.querySelector('#cet4-lib-list .cet4-word-speak').click()`);
    await sleep(400);
    const after = await ev(`window.__speakCalls`);
    assert(after - before === 1, `四级词库喇叭触发 ${after - before} 次朗读（预期 1）`);
    await ev(`document.querySelector('[data-view=cet4-practice]').click()`);
    await waitFor(`document.querySelector('#view-cet4-practice')?.classList.contains('active')`, 8000, '四级练习');
    await ev(`document.querySelector('[data-cet4-tab=reading]').click()`);
    await waitFor(`document.querySelectorAll('#cet4-practice-body .cet4-pack-card').length >= 1`, 12000, '四级阅读包');
    await ev(`document.querySelector('#cet4-practice-body .cet4-pack-card .primary-button').click()`);
    await waitFor(`document.querySelectorAll('#cet4-practice-body .cet4-question').length >= 1`, 8000, '四级题目');
    assert(await ev(`document.querySelectorAll('#cet4-practice-body fieldset').length`) === 0, '四级题目仍使用 fieldset/legend 布局');
    const beforeRead = await ev(`window.__speakCalls`);
    await ev(`document.querySelector('#cet4-practice-body .cet4-read-button').click()`);
    await sleep(400);
    assert(await ev(`window.__speakCalls`) > beforeRead, '四级题目朗读未触发');
    assert(await ev(`document.documentElement.scrollWidth <= window.innerWidth + 1`), '四级练习存在横向溢出');
  });

  await step(`${device.name}：四级背词/听力朗读与错误恢复`, async () => {
    await ev(`document.querySelector('.mobile-nav [data-view=cet4]').click()`);
    await waitFor(`document.querySelector('#view-cet4')?.classList.contains('active')`, 8000, '四级首页');
    const resize=width=>send('Emulation.setDeviceMetricsOverride',{width,height:device.height,deviceScaleFactor:device.scale,mobile:device.mobile});
    try {
      for(const width of [320,360,375,393,430,768]){
        await resize(width);
        const fits=await ev(`(()=>{
          const buttons=[...document.querySelectorAll('.cet4-hero .hero-actions button')];
          return buttons.length===4 && buttons.every(b=>{
            const r=b.getBoundingClientRect();
            return r.height>=44 && r.left>=0 && r.right<=innerWidth && b.scrollWidth<=b.clientWidth+1 && b.scrollHeight<=b.clientHeight+1;
          });
        })()`);
        assert(fits, '四级首页按钮溢出或触控区域不足 '+width+'px');
      }
    } finally { await resize(device.width); }
    await ev(`document.querySelector('#cet4-start').click()`);
    await waitFor(`document.querySelector('#cet4-study-modal')?.classList.contains('open')`, 10000, '四级背词弹窗');
    await sleep(700);
    await ev(`window.__speakCalls=0`);
    const beforeStudy = await ev(`window.__speakCalls`);
    await ev(`document.querySelector('#cet4-study-body .sound-button').click()`);
    await sleep(400);
    assert(await ev(`window.__speakCalls`) - beforeStudy === 1, '四级背词喇叭朗读次数异常');
    await ev(`document.querySelector('#cet4-study-close').click()`);
    await ev(`document.querySelector('.mobile-nav [data-view=cet4-practice]').click()`);
    await waitFor(`document.querySelector('#view-cet4-practice')?.classList.contains('active')`, 8000, '四级练习');
    await ev(`document.querySelector('[data-cet4-tab=listening]').click()`);
    await waitFor(`document.querySelectorAll('#cet4-practice-body .cet4-pack-card').length >= 1`, 10000, '四级听力包');
    await ev(`document.querySelector('#cet4-practice-body .cet4-pack-card .primary-button').click()`);
    await waitFor(`document.querySelector('#cet4-practice-body .listen-audio audio')`, 8000, '四级听力播放器');
    const audioInfo = await ev(`(async()=>{const audio=document.querySelector('#cet4-practice-body .listen-audio audio');const src=audio?.querySelector('source')?.src||audio?.src||'';let status=0;try{status=(await fetch(src,{method:'HEAD'})).status;}catch{}return {hasAudio:!!audio,status,src:src.split('/').slice(-2).join('/'),canPlay:audio?audio.canPlayType('audio/mp4'):''};})()`);
    assert(audioInfo.hasAudio, '四级听力缺少内置音频元素');
    assert(audioInfo.status === 200, '四级听力音频文件无法加载：HTTP ' + audioInfo.status);
    // 原生播放器实际播放（headless 允许播放）
    const nativePlay = await ev(`(async()=>{const audio=document.querySelector('#cet4-practice-body .listen-audio audio');try{await window.__vocabPlayAudio(audio);await new Promise(r=>setTimeout(r,700));const ok=!audio.paused;window.__vocabStopAudio(audio);return {ok,paused:audio.paused,time:audio.currentTime};}catch(e){return {ok:false,error:e.name};}})()`);
    assert(nativePlay.ok, '四级听力原生播放失败：' + (nativePlay.error || 'unknown'));
    // 备用语音合成入口
    const beforeTts = await ev(`window.__speakCalls`);
    await ev(`[...document.querySelectorAll('#cet4-practice-body .cet4-listen-controls button')].find(b=>/朗读原文/.test(b.textContent)).click()`);
    await sleep(300);
    assert(await ev(`window.__speakCalls`) > beforeTts, '四级听力语音合成备用入口未触发');
    const stopState = await ev(`(()=>{const b=[...document.querySelectorAll('#cet4-practice-body .cet4-listen-controls button')];return {stopHidden:b.find(x=>/停止/.test(x.textContent))?.hidden};})()`);
    assert(stopState.stopHidden === false, '四级听力语音合成停止按钮未出现');
    await ev(`[...document.querySelectorAll('#cet4-practice-body .cet4-listen-controls button')].find(b=>/停止/.test(b.textContent)).click()`);
    await sleep(200);
    assert(await ev(`[...document.querySelectorAll('#cet4-practice-body .cet4-listen-controls button')].find(b=>/停止/.test(b.textContent)).hidden`) === true, '停止后按钮未恢复');
    // 语音引擎失败，检查备用入口提示与恢复
    await ev(`window.__speechMode='throw'; 'ok'`);
    await ev(`[...document.querySelectorAll('#cet4-practice-body .cet4-listen-controls button')].find(b=>/朗读原文/.test(b.textContent)).click()`);
    await sleep(400);
    const failed = await ev(`(()=>{const b=[...document.querySelectorAll('#cet4-practice-body .cet4-listen-controls button')];return {stopHidden:b.find(x=>/停止/.test(x.textContent))?.hidden,toast:document.querySelector('#toast')?.textContent||''};})()`);
    assert(failed.stopHidden === true, '语音合成失败后停止按钮未恢复');
    assert(/朗读未能播放|朗读被浏览器拦截/.test(failed.toast), '语音合成失败没有提示');
    await ev(`window.__speechMode='noop'`);
  });

  await step(`${device.name}：底部「练习」入口三卡片`, async () => {
    await ev(`document.querySelector('.mobile-nav [data-view=practice-hub]').click()`);
    await waitFor(`document.querySelector('#view-practice-hub')?.classList.contains('active')`, 8000, '练习中心');
    assert(await ev(`document.querySelectorAll('#view-practice-hub .practice-hub-card').length`) === 3, '练习中心入口数量异常');
    assert(await ev(`document.documentElement.scrollWidth <= window.innerWidth + 1`), '练习中心存在横向溢出');
  });

  await step(`${device.name}：无前端异常`, async () => {
    // 页面异常通过上面的操作覆盖；此处只做最后一条静态断言。
    assert(await ev(`!!window.__vocabSpeak && !!window.__vocabSpeakLong && !!window.__vocabStopSpeech`), '朗读 API 未暴露');
    assert(pageErrors.length === 0, '页面出现未捕获异常：' + pageErrors.join(' | '));
  });

  ws.close();
}

async function main() {
  if (!existsSync(ROOT)) throw new Error('dist 不存在，请先 npm run build');
  const server = await startServer();
  let launched = null, profile = null;
  try {
    if (!(await cdpAvailable())) {
      if (!CHROME) throw new Error('未找到 Chrome/Chromium，且 9222 不可用');
      profile = await waitJsonProfile();
      launched = spawn(CHROME, ['--headless=new','--no-sandbox','--disable-setuid-sandbox','--disable-dev-shm-usage','--remote-debugging-port=9338',`--user-data-dir=${profile}`,'--no-first-run','--disable-gpu','--mute-audio','--window-size=1280,900'], { stdio: 'ignore' });
      await waitJson('http://127.0.0.1:9338/json/version', 15000);
      cdpBase = 'http://127.0.0.1:9338';
      process.env.E2E_CDP_URL = cdpBase;
    }
    for (const device of DEVICES) {
      const tab = await createTab(`http://127.0.0.1:${PORT}/`);
      try { await runDevice(device, tab); }
      finally {
        const response = await fetch(cdpBase + '/json/close/' + encodeURIComponent(tab.id), {signal: AbortSignal.timeout(3000)});
        await response.text();
        if (!response.ok) throw new Error('无法关闭移动端测试标签页');
      }
    }
    const passed = results.filter(r => r.ok).length;
    console.log(`\n${passed}/${results.length} 移动端检查通过`);
    if (passed !== results.length) process.exitCode = 1;
  } finally {
    server.close();
    server.closeAllConnections();
    if (launched) { try { launched.kill(); } catch {} }
    if (profile) { try { await import('node:fs/promises').then(fs => fs.rm(profile, { recursive: true, force: true })); } catch {} }
  }
}
async function waitJsonProfile() {
  const { mkdtemp } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const pathMod = await import('node:path');
  return mkdtemp(pathMod.join(tmpdir(), 'vocab-ielts-mobile-'));
}

main().catch(err => { console.error('移动端测试失败:', err.message); process.exit(1); });
