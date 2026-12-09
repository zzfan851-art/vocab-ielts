#!/usr/bin/env node
/**
 * 极简 Chrome DevTools Protocol 助手（本机 9222 端口）。
 *
 * 用法：
 *   node tools/cdp.mjs targets
 *   node tools/cdp.mjs eval  <url 片段> '<js 表达式>'
 *   node tools/cdp.mjs file  <url 片段> '<css 选择器>' '<本地文件绝对路径>'
 *   node tools/cdp.mjs click <url 片段> '<css 选择器>'
 */
const CDP = "http://127.0.0.1:9222";

async function listTargets() {
  const res = await fetch(`${CDP}/json`);
  if (!res.ok) throw new Error(`CDP /json HTTP ${res.status}`);
  return (await res.json()).filter((t) => t.type === "page");
}

function pickTargets(all, match) {
  if (!match) return all;
  return all.filter((t) => t.url.includes(match) || (t.title || "").includes(match));
}

async function connect(wsUrl) {
  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true });
    ws.addEventListener("error", reject, { once: true });
  });
  let id = 0;
  const pending = new Map();
  ws.addEventListener("message", (ev) => {
    const msg = JSON.parse(ev.data.toString());
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(JSON.stringify(msg.error)));
      else resolve(msg.result);
    }
  });
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const msgId = ++id;
      pending.set(msgId, { resolve, reject });
      ws.send(JSON.stringify({ id: msgId, method, params }));
      setTimeout(() => {
        if (pending.has(msgId)) {
          pending.delete(msgId);
          reject(new Error(`CDP timeout: ${method}`));
        }
      }, 30000);
    });
  return { ws, send };
}

async function evaluate(target, expression) {
  const { ws, send } = await connect(target.webSocketDebuggerUrl);
  try {
    const out = await send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
      userGesture: true,
    });
    if (out.exceptionDetails) throw new Error(out.exceptionDetails.text + " " + (out.exceptionDetails.exception?.description || ""));
    return out.result?.value;
  } finally {
    ws.close();
  }
}

async function setFile(target, selector, filePath) {
  const { ws, send } = await connect(target.webSocketDebuggerUrl);
  try {
    const doc = await send("DOM.getDocument", { depth: 1 });
    const q = await send("DOM.querySelector", { nodeId: doc.root.nodeId, selector });
    if (!q.nodeId) throw new Error(`找不到文件输入框：${selector}`);
    await send("DOM.setFileInputFiles", { nodeId: q.nodeId, files: [filePath] });
    return q.nodeId;
  } finally {
    ws.close();
  }
}

async function handleDialog(target, accept = true) {
  const { ws, send } = await connect(target.webSocketDebuggerUrl);
  try {
    await send("Page.enable", {});
    await send("Page.handleJavaScriptDialog", { accept });
    return "dialog handled";
  } finally {
    ws.close();
  }
}

async function mouseAt(target, x, y) {
  const { ws, send } = await connect(target.webSocketDebuggerUrl);
  try {
    const base = { x, y, button: "left", clickCount: 1, buttons: 1 };
    await send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
    await send("Input.dispatchMouseEvent", { type: "mousePressed", ...base });
    await send("Input.dispatchMouseEvent", { type: "mouseReleased", ...base, buttons: 0 });
    return `clicked ${x},${y}`;
  } finally {
    ws.close();
  }
}

async function click(target, selector) {
  return evaluate(
    target,
    `(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return "NOT_FOUND"; el.scrollIntoView({block:"center"}); el.click(); return "CLICKED"; })()`
  );
}

async function evaluateFile(target, filePath) {
  const { readFileSync } = await import("node:fs");
  const code = readFileSync(filePath, "utf8");
  return evaluate(target, code);
}

const [cmd, match, ...args] = process.argv.slice(2);
const targets = await listTargets();
if (cmd === "targets") {
  for (const t of targets) console.log(`${t.id.slice(0, 8)} | ${t.url.slice(0, 110)} | ${t.title?.slice(0, 60)}`);
  process.exit(0);
}
const matched = pickTargets(targets, match);
if (!matched.length) {
  console.error("没有匹配的页面：", match);
  process.exit(1);
}
const target = matched[0];
if (cmd === "dialog") {
  console.log(await handleDialog(target, true));
} else if (cmd === "mouseAt") {
  console.log(await mouseAt(target, Number(args[0]), Number(args[1])));
} else if (cmd === "evalfile") {
  const value = await evaluateFile(target, args[0]);
  console.log(typeof value === "string" ? value : JSON.stringify(value, null, 2));
} else if (cmd === "eval") {
  const value = await evaluate(target, args.join(" "));
  console.log(typeof value === "string" ? value : JSON.stringify(value, null, 2));
} else if (cmd === "file") {
  const nodeId = await setFile(target, args[0], args[1]);
  console.log("已设置文件输入框 nodeId:", nodeId);
} else if (cmd === "click") {
  console.log(await click(target, args[0]));
} else {
  console.error("未知命令");
  process.exit(1);
}
process.exit(0);
