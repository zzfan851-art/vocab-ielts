import { httpJson } from "./lib/core.mjs";
import { makeMailer } from "./lib/mail.mjs";
import { readRepoConfig } from "./steps/smtp.mjs";
import { nowCST } from "./lib/core.mjs";

/** 单次健康检查：注册/邮件/站点/证书/免费项目活性 */
export async function watchOnce({ env, log, sm, state, saveState, mailer = makeMailer(env, log), request = httpJson, certProbe }) {
  const cfg = readRepoConfig();
  const ref = cfg.ref;
  if (!ref) throw new Error("看护：无法确定当前 Supabase 项目（检查 supabase-config.js）");
  const checks = {};
  const incidents = [];
  // Monitoring never mutates authentication. The live policy stays pinned through outages.
  const expectedConfirm = env.AUTO_CONFIRM_WHEN_SITE_LIVE === "1" ||
    String(env.EXPECT_CONFIRM_EMAIL ?? state.smtp.done) === "true";
  const unknown = new Set();

  // 1) 管理 API 项目状态
  try {
    const p = await sm.getProject(ref);
    checks.project = `${p.status} / ${p.region}`;
    if (p.status !== "ACTIVE_HEALTHY") {
      incidents.push({ key: "project", message: `Supabase 项目状态异常：${p.status}` });
    }
  } catch (err) {
    checks.project = `ERR ${err.status || ""}`.trim();
    incidents.push({ key: "project", message: `管理 API 异常：${String(err.message).slice(0, 160)}` });
  }

  // 2) 保活查询（免费项目 7 天无活动会被暂停）
  try {
    await sm.query(ref, "select 1");
    checks.ping = "ok";
  } catch (err) {
    checks.ping = "ERR";
    incidents.push({ key: "ping", message: `数据库查询失败：${err.message.slice(0, 160)}` });
  }

  // 3) Auth 健康
  try {
    const h = await request("GET", `${cfg.url}/auth/v1/health`, { headers: { apikey: cfg.anonKey }, timeout: 15000 });
    checks.auth = `HTTP ${h.status}`;
    if (!h.ok) incidents.push({ key: "auth", message: `Auth 健康检查 HTTP ${h.status}` });
  } catch (err) {
    checks.auth = "unreachable";
    incidents.push({ key: "auth", message: "Auth 健康检查不可达" });
  }

  // 4) Auth 配置漂移（邮箱验证开关 / SMTP）
  try {
    const a = await sm.getAuthConfig(ref);
    if (typeof a.mailer_autoconfirm !== "boolean") throw new Error("Missing confirmation flag");
    const actual = !a.mailer_autoconfirm;
    checks.confirmEmail = actual ? "开启" : "关闭";
    checks.smtp = a.smtp_host ? `${a.smtp_host}:${a.smtp_port}` : "未配置";
    if (actual !== expectedConfirm) incidents.push({ key: "confirm-drift",
      message: "邮箱验证设置异常，当前" + checks.confirmEmail + "，预期" + (expectedConfirm ? "开启" : "关闭") });
    if (!a.smtp_host) incidents.push({ key: "smtp", message: "Supabase SMTP 未配置" });
  } catch {
    checks.authConfig = "ERR";
    unknown.add("confirm-drift");
    unknown.add("smtp");
    incidents.push({key:"auth-config", message:"无法读取认证设置"});
  }

  try {
    const d = await mailer.domainStatus();
    if (!d.ready && !d.raw?.status && mailer.provider === "resend") throw new Error("Unknown domain status");
    if (d.status >= 400) throw new Error("Domain API error");
    checks.mailDomain = d.ready ? "已验证" : "未验证";
    if (!d.ready) incidents.push({key:"mail-domain", message:"发信域名未通过验证"});
  } catch (err) {
    unknown.add("mail-domain");
    checks.mailDomain = "未知";
    const reason = /不可达|fetch failed|timeout/i.test(err.message)
      ? "请检查本机网络或代理" : "请检查服务接口及权限";
    incidents.push({key:"mail-probe", message:"邮件域名查询失败，" + reason + "，投递状态未知"});
  }

  // 6) 站点可用性 + 证书
  const site = (env.SITE_URL || "").trim();
  const siteCheckEnabled = String(env.WATCH_SITE || "1") !== "0";
  if (site && siteCheckEnabled) {
    try {
      const r = await request("GET", site, { timeout: 20000 });
      checks.site = `HTTP ${r.status}`;
      if (r.status >= 500) incidents.push({ key: "site", message: `站点返回 HTTP ${r.status}` });
    } catch (err) {
      checks.site = "unreachable";
      incidents.push({ key: "site", message: "站点不可访问" });
    }
    try {
      let days;
      if (certProbe) {
        days = await certProbe(site);
      } else {
        const tls = await import("node:tls");
        const u = new URL(site);
        const cert = await new Promise((resolve, reject) => {
          const s = tls.connect({ host: u.hostname, port: 443, servername: u.hostname }, () => resolve(s.getPeerCertificate()));
          s.on("error", reject);
          s.setTimeout(9000, () => { s.destroy(); reject(new Error("tls timeout")); });
        });
        days = (new Date(cert.valid_to).getTime() - Date.now()) / 86400000;
      }
      checks.cert = `${Math.round(days)} 天`;
      if (days < 14) incidents.push({ key: "cert", message: `HTTPS 证书仅剩 ${Math.round(days)} 天` });
    } catch {
      checks.cert = "ERR";
      incidents.push({key:"cert",message:"证书检查失败"});
    }
  } else {
    unknown.add("site"); unknown.add("cert");
    checks.site = site ? "已暂停站点检查（WATCH_SITE=0，等待备案/域名绑定）" : "未配置 SITE_URL";
  }

  // Persist across launches. Legacy timestamps cannot prove an incident is still open.
  const now = Date.now();
  const alerts = state.watch.alertsV2 ??= {};
  const failures = new Map(incidents.map(i => [i.key, i.message]));
  for (const key of new Set([...Object.keys(alerts), ...failures.keys()])) {
    const item = alerts[key] ??= {count:0};
    if (unknown.has(key)) {
      item.count = 0;
      continue;
    }
    const failing = failures.has(key);
    if (failing) {
      item.message = failures.get(key);
      if (++item.count < 3 || item.sent) continue;
    } else {
      item.count = 0;
      if (!item.sent) { delete alerts[key]; continue; }
    }
    if (!env.ALERT_EMAIL) continue;
    const title = failing ? "连续异常：" + item.message : "已恢复：" + key;
    try {
      const result = await mailer.sendTest({
        to:env.ALERT_EMAIL, subject:"[Vocab IELTS 值守] " + title.slice(0,80),
        html:"<p>" + title.replaceAll("&","&amp;").replaceAll("<","&lt;") + "</p><p>" + nowCST() + " · " + ref + "</p>"
      });
      if (!result?.ok) throw new Error("Mail rejected");
      if (failing) item.sent = true;
      else delete alerts[key];
    } catch {
      log.warn("通知未发送，下轮重试 " + key);
    }
  }

  // 8) 记录
  state.watch.lastCheck = nowCST();
  state.watch.checks = checks;
  if (incidents.length) {
    state.watch.incidents = [...(state.watch.incidents || []), ...incidents.map((i) => ({ at: nowCST(), key: i.key, message: i.message }))].slice(-50);
  }
  // 每日心跳（可选）
  if (String(env.DAILY_REPORT || "0") === "1" && env.ALERT_EMAIL) {
    const lastDaily = state.watch.lastDaily || 0;
    if (now - lastDaily > 24 * 3600 * 1000) {
      try {
        await mailer.sendTest({
          to: env.ALERT_EMAIL,
          subject: "[Vocab IELTS 值守] 每日报告",
          html: `<h3>Vocab IELTS 每日值守报告</h3><p>${nowCST()}</p><ul>${Object.entries(checks)
            .map(([k, v]) => `<li>${k}: ${v}</li>`)
            .join("")}</ul><p>异常：${incidents.length ? incidents.map((i) => i.message).join("；") : "无"}</p>`,
        });
        state.watch.lastDaily = now;
      } catch (err) {
        log.warn(`每日报告发送失败：${err.message}`);
      }
    }
  }
  saveState(state);
  log.info(`看护检查完成：${JSON.stringify(checks)}（异常 ${incidents.length}）`);
  return { checks, incidents };
}
