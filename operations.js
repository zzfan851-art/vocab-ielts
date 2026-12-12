import { randomId } from "./compat.js";
const pendingKey = "vocab-ops-events-v1";
const deviceKey = "vocab-ops-device-v1";
let sending = false;
function readPending() {
  return JSON.parse(localStorage.getItem(pendingKey) || "[]");
}
export function record(client, kind, error) {
  try {
    let device = localStorage.getItem(deviceKey);
    if (!device) {
      device = randomId();
      localStorage.setItem(deviceKey, device);
    }
    const raw = String(error?.code || error?.status || "unknown");
    const event = {event_id:randomId(), device_id:device, event_kind:kind,
      event_time:new Date().toISOString(), code:error ? (/^[\w-]{1,64}$/.test(raw) ? raw : "unknown") : null};
    const queue = readPending();
    queue.push(event);
    localStorage.setItem(pendingKey, JSON.stringify(queue.slice(-300)));
    void flush(client);
  } catch { /* Metrics must never interrupt practice. */ }
}
export async function flush(client) {
  if (sending || !client || !navigator.onLine) return;
  sending = true;
  try {
    for (const event of readPending()) {
      if (Date.now()-Date.parse(event.event_time)<7*86400000) {
        const {error}=await client.rpc("vocab_record_event",event);
        if (error) break;
      }
      localStorage.setItem(pendingKey, JSON.stringify(readPending().filter(item=>item.event_id!==event.event_id)));
    }
  } catch { /* Retry after reconnecting. */ }
  finally { sending=false; }
}
export async function showOperations(client) {
  const dialog=document.querySelector("#operations");
  if (!dialog) return;
  if (!dialog.open) {
    if (typeof dialog.showModal === "function") { try { dialog.showModal(); } catch { dialog.setAttribute("open", ""); } }
    else dialog.setAttribute("open", "");
  }
  const summary=dialog.querySelector("dl"), list=dialog.querySelector("ol"), status=dialog.querySelector("p");
  summary.replaceChildren(); list.replaceChildren(); status.textContent="正在读取今日数据…";
  try {
    const {data,error}=await client.rpc("vocab_operations_today");
    if(error)throw error;
    status.textContent=data.day+" · 北京时间。登录后按账号去重，未登录按浏览器去重。";
    for(const [key,label] of Object.entries({signup_failed:"注册失败",study_started:"开始背词",study_completed:"完成十分钟练习",quiz_completed:"完成每日小测"})){
      const name=document.createElement("dt"),value=document.createElement("dd");
      name.textContent=label;value.textContent=String(data.counts[key]||0);summary.append(name,value);
    }
    for(const row of data.errors){
      const item=document.createElement("li");
      item.textContent=new Date(row.occurred_at).toLocaleTimeString("zh-CN",{timeZone:"Asia/Shanghai"})+" · "+(row.kind==="signup_failed"?"注册失败":"同步失败")+" · "+(row.error_code||"unknown");list.append(item);
    }
    if(!data.errors.length)list.textContent="今天暂无错误记录";
  }catch(error){status.textContent=error.code==="42501"?"当前账号没有运营查看权限。":"读取失败，请检查网络和后台部署状态。";}
}
