import { httpJson, dig, normalizeHost } from "./core.mjs";

/* =========================================================
 * 邮件服务提供方：Brevo（默认，国内可直连）/ Resend（需代理）
 * 统一接口：ensureDomain / domainStatus / verifyDomain / sendTest
 * ========================================================= */

export function makeMailer(env, log) {
  const provider = (env.MAIL_PROVIDER || "brevo").toLowerCase();
  const domain = env.MAIL_DOMAIN || "ielts.games";
  const from = env.MAIL_FROM || `no-reply@${domain}`;
  const fromName = env.MAIL_FROM_NAME || "Vocab IELTS";
  if (provider === "brevo") return new BrevoMailer({ env, log, domain, from, fromName });
  if (provider === "resend") return new ResendMailer({ env, log, domain, from, fromName });
  throw new Error(`不支持的 MAIL_PROVIDER: ${provider}`);
}

class BrevoMailer {
  constructor({ env, log, domain, from, fromName }) {
    this.env = env;
    this.log = log;
    this.domain = domain;
    this.from = from;
    this.fromName = fromName;
    this.provider = "brevo";
    this.apiKey = env.BREVO_API_KEY;
  }
  async call(method, path, body) {
    const res = await httpJson(method, "https://api.brevo.com/v3" + path, {
      headers: { "api-key": this.apiKey, "Content-Type": "application/json", Accept: "application/json" },
      body: body ?? null,
      timeout: 25000,
    });
    return res;
  }
  /** 添加/读取域名；返回 {ready, records:[{type,host,value}], raw} */
  async ensureDomain() {
    let res = await this.call("GET", `/senders/domains/${encodeURIComponent(this.domain)}`);
    if (res.status === 404) {
      res = await this.call("POST", "/senders/domains", { domain: this.domain });
      this.log.info(`Brevo 已提交域名认证：${this.domain}（HTTP ${res.status}）`);
    }
    if (!res.ok) throw new Error(`Brevo 域名接口失败（HTTP ${res.status}）：${String(res.text).slice(0, 300)}`);
    const raw = res.data || {};
    return { ready: domainReady(raw), records: extractRecords(raw, this.domain), raw };
  }
  async domainStatus() {
    const res = await this.call("GET", `/senders/domains/${encodeURIComponent(this.domain)}`);
    if (!res.ok) return { ready: false, status: res.status, raw: res.data };
    return { ready: domainReady(res.data || {}), raw: res.data };
  }
  async verifyDomain() {
    // Brevo 的验证通常在添加域名后由后台自动完成；这里尝试主动校验一次（失败不致命）
    const res = await this.call("POST", `/senders/domains/${encodeURIComponent(this.domain)}/verify`, {});
    return res;
  }
  async sendTest({ to, subject, html }) {
    return this.call("POST", "/smtp/email", {
      sender: { email: this.from, name: this.fromName },
      to: [{ email: to }],
      subject,
      htmlContent: html || `<p>${subject}</p>`,
    });
  }
  async account() {
    const res = await this.call("GET", "/account");
    return res.ok ? res.data : null;
  }
}

class ResendMailer {
  constructor({ env, log, domain, from, fromName }) {
    this.env = env;
    this.log = log;
    this.domain = domain;
    this.from = from;
    this.fromName = fromName;
    this.provider = "resend";
    this.apiKey = env.RESEND_API_KEY;
    this.proxy = env.RESEND_PROXY || null;
    this.domainId = null;
  }
  async call(method, path, body) {
    const res = await httpJson(method, "https://api.resend.com" + path, {
      headers: { Authorization: `Bearer ${this.apiKey}`, "Content-Type": "application/json" },
      body: body ?? null,
      timeout: 25000,
      proxy: this.proxy,
    });
    if (res.status === 0) throw new Error(`Resend 不可达（代理 ${this.proxy} 是否开启？）`);
    return res;
  }
  async findDomain() {
    const res = await this.call("GET", "/domains");
    if (!res.ok) throw new Error(`Resend 域名列表失败（HTTP ${res.status}）：${String(res.text).slice(0, 300)}`);
    const list = res.data?.data || [];
    return list.find((d) => d.name === this.domain) || null;
  }
  async ensureDomain() {
    let d = await this.findDomain();
    if (!d) {
      const res = await this.call("POST", "/domains", { name: this.domain });
      if (!res.ok) throw new Error(`Resend 创建域名失败：${String(res.text).slice(0, 300)}`);
      d = res.data;
      this.log.info(`Resend 已创建域名：${this.domain}`);
    }
    this.domainId = d.id;
    if (!Array.isArray(d.records) || d.records.length === 0) {
      const detail = await this.call("GET", `/domains/${d.id}`);
      if (detail.ok && detail.data) d = detail.data;
    }
    return { ready: d.status === "verified", records: extractResendRecords(d), raw: d };
  }
  async domainStatus() {
    if (!this.domainId) {
      const d = await this.findDomain();
      if (!d) return { ready: false, raw: null };
      this.domainId = d.id;
    }
    const res = await this.call("GET", `/domains/${this.domainId}`);
    if (!res.ok) return { ready: false, raw: res.data };
    return { ready: res.data?.status === "verified", raw: res.data };
  }
  async verifyDomain() {
    if (!this.domainId) {
      const d = await this.findDomain();
      if (!d) throw new Error("Resend 中还没有该域名");
      this.domainId = d.id;
    }
    return this.call("POST", `/domains/${this.domainId}/verify`, {});
  }
  async sendTest({ to, subject, html }) {
    return this.call("POST", "/emails", {
      from: `${this.fromName} <${this.from}>`,
      to: [to],
      subject,
      html: html || `<p>${subject}</p>`,
    });
  }
}

/* ---------------- 响应解析（两家结构不同，做防御式解析） ---------------- */
function domainReady(raw) {
  const flags = [raw.authenticated, raw.verified, raw.valid, raw.is_verified, raw.status === "verified"];
  return flags.some((v) => v === true);
}
function extractRecords(raw, domain) {
  const candidates = [];
  for (const key of ["dns_records", "dnsRecords", "records", "dkim_records", "domain_records"]) {
    if (Array.isArray(raw?.[key])) candidates.push(...raw[key]);
  }
  if (Array.isArray(raw?.data)) candidates.push(...raw.data);
  const out = [];
  for (const r of candidates) {
    const type = r.type || r.record_type || r.recordType;
    const host = r.host || r.name || r.hostname || r.subdomain || r.sub_domain;
    const value = r.value || r.content || r.target || r.record_value;
    if (!type || value == null) continue;
    out.push({ type: String(type).toUpperCase(), host: normalizeHost(host, domain), value: String(value) });
  }
  return dedupeRecords(out);
}
function extractResendRecords(d) {
  const out = [];
  for (const r of d?.records || []) {
    if (!r.type || r.value == null) continue;
    out.push({ type: String(r.type).toUpperCase(), host: normalizeHost(r.name, d.name), value: String(r.value) });
  }
  return dedupeRecords(out);
}
function dedupeRecords(list) {
  const seen = new Set();
  return list.filter((r) => {
    const k = `${r.type}|${r.host}|${r.value}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** 检查 DNS 是否已生效；返回未生效的记录 */
export function pendingDns(records, domain) {
  const pending = [];
  for (const r of records) {
    const name = r.host === "@" ? domain : `${r.host}.${domain}`;
    const type = r.type.toUpperCase() === "CNAME" ? "CNAME" : r.type.toUpperCase();
    const got = dig(name, type);
    const want = r.value.trim();
    const ok = got.some((v) => v === want || v.includes(want) || want.includes(v));
    if (!ok) pending.push({ ...r, name, got });
  }
  return pending;
}
