import { readFileSync, mkdirSync, copyFileSync } from "node:fs";
import { join } from "node:path";
import { APP_DIR, REPO_DIR, need, sleep, nowCST, httpJson } from "../lib/core.mjs";
import { makeMailer, pendingDns } from "../lib/mail.mjs";
import { DnsPod } from "../lib/dnspod.mjs";

/** 从仓库 supabase-config.js 读取当前项目 URL / anon key */
export function readRepoConfig() {
  const src = readFileSync(join(REPO_DIR, "supabase-config.js"), "utf8");
  const url = src.match(/url:\s*"([^"]*)"/)?.[1] || "";
  const anonKey = src.match(/anonKey:\s*"([^"]*)"/)?.[1] || "";
  const ref = url.match(/https:\/\/([a-z0-9]+)\.supabase\.co/)?.[1] || "";
  return { url, anonKey, ref, source: src };
}

export function projectRef(env) {
  if (env.SUPABASE_PROJECT_REF) return env.SUPABASE_PROJECT_REF;
  const cfg = readRepoConfig();
  if (!cfg.ref) throw new Error("无法确定 Supabase 项目 ref（请设置 SUPABASE_PROJECT_REF）");
  return cfg.ref;
}

/** 生成 .env 中可配置的 auth 配置补丁 */
export function buildAuthPatch(env, { confirmEmail }) {
  const provider = (env.MAIL_PROVIDER || "brevo").toLowerCase();
  const mailFrom = need(env, "MAIL_FROM");
  const patch = {
    smtp_admin_email: mailFrom,
    smtp_sender_name: env.MAIL_FROM_NAME || "Vocab IELTS",
    smtp_max_frequency: Number(env.SMTP_MAX_FREQUENCY || 30),
    mailer_autoconfirm: !confirmEmail,
    external_email_enabled: true,
  };
  if (provider === "brevo") {
    patch.smtp_host = env.SMTP_HOST || "smtp-relay.brevo.com";
    patch.smtp_port = String(env.SMTP_PORT || 587);
    patch.smtp_user = need(env, "BREVO_SMTP_USER");
    patch.smtp_pass = need(env, "BREVO_SMTP_KEY");
  } else {
    patch.smtp_host = env.SMTP_HOST || "smtp.resend.com";
    patch.smtp_port = String(env.SMTP_PORT || 465);
    patch.smtp_user = env.SMTP_USER || "resend";
    patch.smtp_pass = need(env, "RESEND_API_KEY");
  }
  const site = env.SITE_URL?.trim();
  if (site) {
    patch.site_url = site;
    patch.uri_allow_list = [site, `${site.replace(/\/$/, "")}/*`, "http://localhost:5173", "http://127.0.0.1:4173"].join(",");
  }
  return patch;
}

function backupRepoConfig() {
  const dir = join(APP_DIR, "backups");
  mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const dest = join(dir, `supabase-config.${stamp}.js`);
  copyFileSync(join(REPO_DIR, "supabase-config.js"), dest);
  return dest;
}
export { backupRepoConfig };

/**
 * 阶段一：邮件服务（SMTP + 域名认证 + 重新开启邮箱验证）
 * 返回 true 表示完成，可进入下一阶段；false 表示需要稍后重试（例如等待 DNS 生效）。
 */
export async function stepSmtp({ env, log, sm, state, saveState, status }) {
  const ref = projectRef(env);
  const mailer = makeMailer(env, log);
  const domain = env.MAIL_DOMAIN || "ielts.games";
  const s = state.smtp;

  // ---------- A. 域名认证 ----------
  if (!s.domainReady) {
    const info = await mailer.ensureDomain();
    s.records = info.records;
    s.domainReady = info.ready;
    log.info(`邮件域名 ${domain}（${mailer.provider}）：已就绪=${info.ready}，DNS 记录 ${info.records.length} 条`);

    if (!s.domainReady && s.records.length) {
      // A1. 自动写 DNS（可选）
      if (env.DNSPOD_TOKEN) {
        const dns = new DnsPod({ token: env.DNSPOD_TOKEN, log });
        for (const r of s.records) {
          try {
            const out = await dns.upsertRecord(domain, r);
            log.info(`DNSPod ${r.type} ${r.host} -> ${out.action}`);
          } catch (err) {
            log.warn(`DNSPod 写入失败（${r.type} ${r.host}）：${err.message}`);
          }
        }
      } else {
        log.warn("未配置 DNSPOD_TOKEN：请按 OPS-STATUS.md 里的表格手动添加 DNS 记录");
      }
      // A2. 等待 DNS 生效
      const pending = pendingDns(s.records, domain);
      if (pending.length) {
        s.waiting = pending.map((r) => `${r.type} ${r.host}`);
        saveState(state);
        status.notes = "等待 DNS 记录生效（通常 1–10 分钟）。如未配置 DNSPOD_TOKEN，请手动添加后等待。";
        log.warn(`仍有 ${pending.length} 条 DNS 记录未生效，稍后重试`);
        return false;
      }
      s.waiting = [];
    }

    if (!s.domainReady) {
      // DNS 已指向，主动触发一次验证并轮询
      try { await mailer.verifyDomain(); } catch (err) { log.warn(`触发域名验证失败：${err.message}`); }
      for (let i = 0; i < 10 && !s.domainReady; i++) {
        await sleep(6000);
        const st = await mailer.domainStatus();
        s.domainReady = st.ready;
        if (!s.domainReady) log.info("等待邮件服务完成域名认证…");
      }
    }
    saveState(state);
    if (!s.domainReady) {
      status.notes = "DNS 已生效，但邮件服务仍在认证域名，稍后重试。";
      return false;
    }
  }

  // ---------- B. 写入 Supabase SMTP 配置（先保持邮箱验证关闭，避免打断注册） ----------
  if (!s.configApplied) {
    const current = await sm.getAuthConfig(ref);
    log.info(`当前 mailer_autoconfirm=${current.mailer_autoconfirm}`);
    const patch = buildAuthPatch(env, { confirmEmail: false }); // 先关着，测通再开
    await sm.patchAuthConfig(ref, patch);
    const after = await sm.getAuthConfig(ref);
    s.configApplied = true;
    s.smtpHost = after.smtp_host;
    saveState(state);
    log.info(`Supabase SMTP 已配置：host=${after.smtp_host} port=${after.smtp_port} admin=${after.smtp_admin_email}`);
  }

  // ---------- C. 冒烟测试：触发一封找回密码邮件 ----------
  if (!s.smtpTested) {
    const testTo = need(env, "TEST_EMAIL");
    const cfg = readRepoConfig();
    const res = await httpJson(
      "POST",
      `${cfg.url}/auth/v1/recover`,
      {
        headers: { apikey: cfg.anonKey, "Content-Type": "application/json" },
        body: { email: testTo },
        timeout: 20000,
      }
    );
    if (!res.ok) {
      log.error(`SMTP 冒烟测试失败（HTTP ${res.status}）：${String(res.text).slice(0, 300)}`);
      status.notes = "SMTP 测试失败，已保持「确认电子邮件」关闭，避免影响注册。请检查 SMTP 账号/密钥。";
      return false;
    }
    s.smtpTested = true;
    s.testTo = testTo;
    saveState(state);
    log.info(`SMTP 冒烟测试通过：已向 ${testTo} 发送找回密码邮件`);
  }

  // ---------- D. 重新开启邮箱验证 ----------
  if (!s.confirmEnabled) {
    const patch = buildAuthPatch(env, { confirmEmail: true });
    await sm.patchAuthConfig(ref, patch);
    const after = await sm.getAuthConfig(ref);
    if (after.mailer_autoconfirm !== false) {
      log.error(`开启邮箱验证失败：mailer_autoconfirm=${after.mailer_autoconfirm}`);
      return false;
    }
    s.confirmEnabled = true;
    saveState(state);
    log.info("邮箱验证已重新开启（mailer_autoconfirm=false）");
  }

  // ---------- E. 端到端：真实注册一次（会发一封确认邮件到测试邮箱），然后清理 ----------
  if (!s.signupTested) {
    const cfg = readRepoConfig();
    const testEmail = `ops-check-${Date.now()}@${domain}`;
    const res = await httpJson(
      "POST",
      `${cfg.url}/auth/v1/signup`,
      {
        headers: { apikey: cfg.anonKey, "Content-Type": "application/json" },
        body: { email: testEmail, password: "OpsCheck12345!" },
        timeout: 25000,
      }
    );
    if (!res.ok) {
      log.error(`注册端到端测试失败（HTTP ${res.status}）：${String(res.text).slice(0, 300)}`);
      log.warn("回退：临时关闭邮箱验证，保证用户可注册");
      await sm.patchAuthConfig(ref, buildAuthPatch(env, { confirmEmail: false }));
      s.confirmEnabled = false;
      saveState(state);
      status.notes = "注册端到端测试失败，已临时回退为「不要求邮箱验证」。请检查 SMTP 与邮件域名认证。";
      return false;
    }
    // 清理测试账号
    try {
      await sm.query(ref, `delete from auth.users where email = '${testEmail.replace(/'/g, "''")}'`);
    } catch (err) {
      log.warn(`清理测试账号失败：${err.message}`);
    }
    s.signupTested = true;
    saveState(state);
    log.info("注册端到端测试通过（确认邮件已通过 SMTP 发出），测试账号已清理");
  }

  status.notes = "";
  s.done = true;
  s.doneAt = nowCST();
  saveState(state);
  log.info("阶段一完成：SMTP + 邮件域名 + 邮箱验证全部就绪");
  return true;
}
