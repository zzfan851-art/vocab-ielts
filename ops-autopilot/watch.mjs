import { httpJson } from "./lib/core.mjs";
import { makeMailer } from "./lib/mail.mjs";
import { readRepoConfig, buildAuthPatch } from "./steps/smtp.mjs";
import { nowCST } from "./lib/core.mjs";

/** 单次健康检查：注册/邮件/站点/证书/免费项目活性 */
export async function watchOnce({ env, log, sm, state, saveState }) {
  const cfg = readRepoConfig();
  const ref = cfg.ref;
  if (!ref) throw new Error("看护：无法确定当前 Supabase 项目（检查 supabase-config.js）");
  const checks = {};
  const incidents = [];
  const mailer = makeMailer(env, log);
  const expectedConfirm = String(env.EXPECT_CONFIRM_EMAIL ?? (state.smtp.done ? "true" : "false")) === "true";
  const expectedAutoconfirm = !expectedConfirm;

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
    if (!incidents.some((i) => i.key === "project")) incidents.push({ key: "ping", message: `数据库查询失败：${err.message.slice(0, 160)}` });
  }

  // 3) Auth 健康
  try {
    const h = await httpJson("GET", `${cfg.url}/auth/v1/health`, { headers: { apikey: cfg.anonKey }, timeout: 15000 });
    checks.auth = `HTTP ${h.status}`;
    if (!h.ok) incidents.push({ key: "auth", message: `Auth 健康检查 HTTP ${h.status}` });
  } catch (err) {
    checks.auth = "unreachable";
    incidents.push({ key: "auth", message: "Auth 健康检查不可达" });
  }

  // 4) Auth 配置漂移（邮箱验证开关 / SMTP）
  try {
    const a = await sm.getAuthConfig(ref);
    checks.confirmEmail = expectedConfirm ? "开启" : "关闭";
    checks.smtp = a.smtp_host ? `${a.smtp_host}:${a.smtp_port}` : "未配置";
    if (a.mailer_autoconfirm !== expectedAutoconfirm) {
      incidents.push({
        key: "confirm-drift",
        message: `邮箱验证开关漂移：期望 ${expectedConfirm ? "开启" : "关闭"}，实际 mailer_autoconfirm=${a.mailer_autoconfirm}`,
      });
      if (String(env.WATCH_AUTOFIX || "1") === "1" && state.smtp.done) {
        await sm.patchAuthConfig(ref, buildAuthPatch(env, { confirmEmail: expectedConfirm })).catch((e) => log.warn(`自动修复失败：${e.message}`));
        checks.autofix = "已尝试恢复邮箱验证设置";
      }
    }
    if (!a.smtp_host) incidents.push({ key: "smtp", message: "Supabase SMTP 未配置，注册邮件可能失败" });
  } catch (err) {
    checks.authConfig = "ERR";
  }

  // 5) 邮件域名认证状态
  try {
    const d = await mailer.domainStatus();
    checks.mailDomain = d.ready ? "已验证" : "未验证";
    if (!d.ready) incidents.push({ key: "mail-domain", message: "邮件发送域名尚未通过验证" });
  } catch (err) {
    checks.mailDomain = `ERR ${String(err.message).slice(0, 80)}`;
    incidents.push({ key: "mail-domain", message: `邮件服务不可用：${String(err.message).slice(0, 120)}` });
  }

  // 6) 站点可用性 + 证书
  const site = (env.SITE_URL || "").trim();
  const siteCheckEnabled = String(env.WATCH_SITE || "1") !== "0";
  if (site && siteCheckEnabled) {
    try {
      const r = await httpJson("GET", site, { timeout: 20000 });
      checks.site = `HTTP ${r.status}`;
      if (r.status >= 500) incidents.push({ key: "site", message: `站点返回 HTTP ${r.status}` });
    } catch (err) {
      checks.site = "unreachable";
      incidents.push({ key: "site", message: "站点不可访问" });
    }
    try {
      const tls = await import("node:tls");
      const u = new URL(site);
      const cert = await new Promise((resolve, reject) => {
        const s = tls.connect({ host: u.hostname, port: 443, servername: u.hostname }, () => resolve(s.getPeerCertificate()));
        s.on("error", reject);
        s.setTimeout(9000, () => { s.destroy(); reject(new Error("tls timeout")); });
      });
      const days = (new Date(cert.valid_to).getTime() - Date.now()) / 86400000;
      checks.cert = `${Math.round(days)} 天`;
      if (days < 14) incidents.push({ key: "cert", message: `HTTPS 证书仅剩 ${Math.round(days)} 天` });
    } catch {
      checks.cert = "ERR";
    }
  } else {
    checks.site = site ? "已暂停站点检查（WATCH_SITE=0，等待备案/域名绑定）" : "未配置 SITE_URL";
  }

  // 6.5 站点是否可访问 → 自动决定是否要求邮箱验证（域名上线后自动开启）
  if (siteCheckEnabled && site && String(env.AUTO_CONFIRM_WHEN_SITE_LIVE || "0") === "1") {
    const live = /^HTTP (2|3)\d\d/.test(String(checks.site || ""));
    try {
      const a = await sm.getAuthConfig(ref);
      if (live && a.mailer_autoconfirm !== false && a.smtp_host) {
        await sm.patchAuthConfig(ref, { mailer_autoconfirm: false });
        checks.autoconfirm = "站点已上线，已自动开启邮箱验证";
      } else if (!live && a.mailer_autoconfirm !== true) {
        await sm.patchAuthConfig(ref, { mailer_autoconfirm: true });
        checks.autoconfirm = "站点暂不可访问，已自动关闭邮箱验证以保注册";
      } else {
        checks.autoconfirm = a.mailer_autoconfirm ? "关闭（站点未上线）" : "开启";
      }
    } catch (err) {
      checks.autoconfirm = "ERR";
    }
  }

  // 7) 告警去重（同一问题 6 小时内最多一封邮件）
  state.watch.alerted = state.watch.alerted || {};
  const now = Date.now();
  if (env.ALERT_EMAIL) {
    for (const inc of incidents) {
      const last = state.watch.alerted[inc.key] || 0;
      if (now - last < 6 * 3600 * 1000) continue;
      try {
        await mailer.sendTest({
          to: env.ALERT_EMAIL,
          subject: `[Vocab IELTS 值守] ${inc.message.slice(0, 50)}`,
          html: `<p><b>${inc.message}</b></p><p>时间：${nowCST()}<br/>阶段：${state.phase}<br/>项目：${ref}</p><p>状态文件：ops-autopilot/OPS-STATUS.md</p>`,
        });
        state.watch.alerted[inc.key] = now;
        log.warn(`已发送告警邮件：${inc.key}`);
      } catch (err) {
        log.warn(`告警邮件发送失败：${err.message}`);
      }
    }
  }
  for (const key of Object.keys(state.watch.alerted)) {
    if (!incidents.some((i) => i.key === key)) delete state.watch.alerted[key];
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
