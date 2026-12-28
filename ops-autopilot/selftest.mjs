#!/usr/bin/env node
/** 离线自检：不联网、不需要 .env，验证纯函数与配置生成逻辑 */
import assert from "node:assert/strict";
import { sqlQuoteJson, normalizeHost, randomPassword, parseCurlResponse } from "./lib/core.mjs";
import { buildAuthPatch } from "./steps/smtp.mjs";
import { stepSmtp } from "./steps/smtp.mjs";
import { watchOnce } from "./watch.mjs";

let pass = 0;
const check = (name, fn) => {
  fn();
  pass++;
  console.log(`✔ ${name}`);
};

check("sqlQuoteJson 生成可解析的 dollar-quoted JSON", () => {
  const obj = { hello: "world", n: 3 };
  const s = sqlQuoteJson(JSON.stringify(obj));
  const m = s.match(/^\$([a-z0-9]+)\$(.*)\$\1\$$/s);
  assert.ok(m, "dollar quote 结构");
  assert.deepEqual(JSON.parse(m[2]), obj);
});

check("代理 HTTP 状态码按真实响应解析，不把 4xx/5xx 当成功", () => {
  const marker = "\\n__VOCAB_HTTP_STATUS__:";
  for (const status of [200, 204]) {
    const r = parseCurlResponse('{"ok":true}' + marker + status);
    assert.equal(r.status, status);
    assert.equal(r.ok, true);
    assert.deepEqual(r.data, { ok: true });
  }
  for (const status of [401, 403, 429, 500, 503]) {
    const r = parseCurlResponse('{"error":"upstream"}' + marker + status);
    assert.equal(r.status, status);
    assert.equal(r.ok, false);
  }
  assert.equal(parseCurlResponse("curl: timeout").status, 0);
  assert.equal(parseCurlResponse('{"ok":true}' + marker + "200", true).ok, false);
});

check("normalizeHost 处理根域名与前缀", () => {
  assert.equal(normalizeHost("send.ielts.games", "ielts.games"), "send");
  assert.equal(normalizeHost("@", "ielts.games"), "@");
  assert.equal(normalizeHost("ielts.games", "ielts.games"), "@");
});

check("buildAuthPatch 开启邮箱验证时 mailer_autoconfirm=false", () => {
  const env = {
    MAIL_PROVIDER: "brevo",
    MAIL_FROM: "no-reply@ielts.games",
    MAIL_FROM_NAME: "Vocab IELTS",
    BREVO_SMTP_USER: "owner@example.com",
    BREVO_SMTP_KEY: "smtp-key",
    SITE_URL: "https://ielts.games",
  };
  const p = buildAuthPatch(env, { confirmEmail: true });
  assert.equal(p.mailer_autoconfirm, false);
  assert.equal(p.smtp_host, "smtp-relay.brevo.com");
  assert.equal(String(p.smtp_port), "587");
  assert.equal(p.smtp_admin_email, "no-reply@ielts.games");
  assert.ok(p.uri_allow_list.includes("https://ielts.games/*"));
});

check("buildAuthPatch 关闭邮箱验证时 mailer_autoconfirm=true", () => {
  const env = {
    MAIL_PROVIDER: "resend",
    MAIL_FROM: "no-reply@ielts.games",
    RESEND_API_KEY: "re_key",
  };
  const p = buildAuthPatch(env, { confirmEmail: false });
  assert.equal(p.mailer_autoconfirm, true);
  assert.equal(p.smtp_host, "smtp.resend.com");
  assert.equal(p.smtp_user, "resend");
});

check("randomPassword 长度与字符集", () => {
  const p = randomPassword(24);
  assert.equal(p.length, 24);
  assert.match(p, /^[A-Za-z0-9!@#%^*\-_]+$/);
});

async function checkAsync(name, fn) {
  await fn();
  pass++;
  console.log(`✔ ${name}`);
}

await checkAsync("看护只读：站点连续三次失败后恢复，认证写入次数为零", async () => {
  let siteUp = false;
  const writes = [];
  const sent = [];
  const sm = {
    getProject: async () => ({ status: "ACTIVE_HEALTHY", region: "test" }),
    query: async () => ({ rows: [] }),
    getAuthConfig: async () => ({ mailer_autoconfirm: false, smtp_host: "smtp.example.com", smtp_port: 587 }),
    patchAuthConfig: async (...args) => { writes.push(args); },
  };
  const mailer = {
    provider: "resend",
    domainStatus: async () => ({ ready: true, raw: { status: "verified" } }),
    sendTest: async (message) => { sent.push(message); return { ok: true }; },
  };
  const request = async (method, url) => {
    if (url === "https://site.test") {
      if (siteUp) return { status: 200, ok: true };
      throw new Error("site timeout");
    }
    if (url.endsWith("/auth/v1/health")) return { status: 200, ok: true };
    throw new Error("unexpected request " + url);
  };
  const env = { EXPECT_CONFIRM_EMAIL: "true", SITE_URL: "https://site.test", WATCH_SITE: "1", ALERT_EMAIL: "alerts@example.com", DAILY_REPORT: "0" };
  const state = { smtp: { done: true }, watch: {} };
  const args = { env, log: { info() {}, warn() {}, error() {} }, sm, state, saveState() {}, mailer, request, certProbe: async () => 30 };
  for (let i = 0; i < 3; i++) await watchOnce(args);
  assert.equal(writes.length, 0, "失败期间不得改 Auth");
  assert.equal(sent.length, 1, "第三轮才发送异常告警");
  assert.match(sent[0].subject, /连续异常/);
  siteUp = true;
  await watchOnce(args);
  assert.equal(writes.length, 0, "恢复期间不得改 Auth");
  assert.equal(sent.length, 2, "恢复后发送恢复通知");
  assert.match(sent[1].subject, /已恢复/);
  assert.equal(state.watch.alertsV2.site, undefined, "恢复后清理告警状态");
});

function smtpFixture({ initialConfirm = true, currentConfirm = true, signup = null, cleanupFails = false } = {}) {
  const config = { mailer_autoconfirm: !currentConfirm, smtp_host: "smtp.example.com", smtp_port: 587 };
  const calls = { patch: [], cleanup: [], signup: [] };
  const sm = {
    getAuthConfig: async () => ({ ...config }),
    patchAuthConfig: async (_ref, patch) => { calls.patch.push(patch); Object.assign(config, patch); },
    query: async (_ref, sql) => {
      calls.cleanup.push(sql);
      if (cleanupFails) throw new Error("cleanup unavailable");
      return { rows: [] };
    },
  };
  const state = {
    smtp: {
      domainReady: true, configApplied: true, smtpTested: true, confirmEnabled: true,
      signupTested: false, done: false, initialConfirmEmail: initialConfirm,
    },
    watch: {},
  };
  const env = { SUPABASE_PROJECT_REF: "testref", MAIL_FROM: "no-reply@example.com", MAIL_DOMAIN: "example.com" };
  const args = {
    env,
    log: { info() {}, warn() {}, error() {} },
    sm,
    state,
    saveState() {},
    status: { notes: "" },
    mailerFactory: () => ({ provider: "resend" }),
    request: async (method, url) => {
      calls.signup.push(url);
      if (signup instanceof Error) throw signup;
      return signup;
    },
  };
  return { args, state, config, calls };
}

await checkAsync("SMTP 测试注册失败时保留原邮箱验证策略，并记录未接受/未清理", async () => {
  for (const [label, signup] of [["限流 429", { ok: false, status: 429, text: "rate limited" }], ["服务 500", { ok: false, status: 500, text: "server error" }], ["请求异常", new Error("timeout")]]) {
    const f = smtpFixture({ signup });
    const ok = await stepSmtp(f.args);
    assert.equal(ok, false, label);
    assert.equal(f.config.mailer_autoconfirm, false, label + " 原策略应保持开启");
    assert.equal(f.calls.patch.length, 0, label + " 不应改写认证配置");
    assert.equal(f.state.smtp.signupTest.requestAccepted, false, label);
    assert.equal(f.state.smtp.signupTest.cleanup, "not-needed", label);
    assert.equal(f.state.smtp.signupTest.delivery, label === "请求异常" ? "unverified" : "not-attempted", label);
    assert.equal(f.state.smtp.signupTested, false, label);
  }
});

await checkAsync("SMTP 测试注册初始策略为关闭时，失败后恢复关闭", async () => {
  const f = smtpFixture({ initialConfirm: false, currentConfirm: true, signup: { ok: false, status: 500, text: "boom" } });
  assert.equal(await stepSmtp(f.args), false);
  assert.equal(f.state.smtp.signupTest.requestAccepted, false);
  assert.equal(f.config.mailer_autoconfirm, true, "应恢复为不要求邮箱验证");
  assert.equal(f.calls.patch.length, 1);
  assert.deepEqual(f.calls.patch[0], { mailer_autoconfirm: true });
});

await checkAsync("SMTP 测试注册成功后清理失败不冒充成功，下一轮先重试清理", async () => {
  const f = smtpFixture({ signup: { ok: true, status: 200, data: { user: { id: "u1" } } }, cleanupFails: true });
  assert.equal(await stepSmtp(f.args), false);
  assert.equal(f.state.smtp.signupTest.requestAccepted, true);
  assert.equal(f.state.smtp.signupTest.cleanup, "failed");
  assert.equal(f.state.smtp.signupTested, false);
  assert.equal(f.state.smtp.signupTest.delivery, "unverified");
  assert.equal(f.config.mailer_autoconfirm, false, "初始开启时不得关闭");
  const requestsBefore = f.calls.signup.length;
  f.args.sm.query = async (_ref, sql) => { f.calls.cleanup.push(sql); return { rows: [] }; };
  assert.equal(await stepSmtp(f.args), true);
  assert.equal(f.calls.signup.length, requestsBefore, "重试清理不得重复注册");
  assert.equal(f.state.smtp.signupTest.cleanup, "ok");
  assert.equal(f.state.smtp.signupTested, true);
  assert.equal(f.state.smtp.signupTest.delivery, "unverified");
  assert.equal(f.state.smtp.signupTest.done, undefined);
});

await checkAsync("SMTP 测试注册成功且清理成功才标记完成，实际收件保持未验证", async () => {
  const f = smtpFixture({ signup: { ok: true, status: 200, data: { user: { id: "u2" } } } });
  assert.equal(await stepSmtp(f.args), true);
  assert.equal(f.state.smtp.signupTest.requestAccepted, true);
  assert.equal(f.state.smtp.signupTest.cleanup, "ok");
  assert.equal(f.state.smtp.signupTest.delivery, "unverified");
  assert.equal(f.state.smtp.signupTested, true);
  assert.equal(f.state.smtp.done, true);
  assert.equal(f.calls.patch.length, 0);
});


console.log(`\n自检通过：${pass} 项`);
