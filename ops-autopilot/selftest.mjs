#!/usr/bin/env node
/** 离线自检：不联网、不需要 .env，验证纯函数与配置生成逻辑 */
import assert from "node:assert/strict";
import { sqlQuoteJson, normalizeHost, randomPassword } from "./lib/core.mjs";
import { buildAuthPatch } from "./steps/smtp.mjs";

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

console.log(`\n自检通过：${pass} 项`);
