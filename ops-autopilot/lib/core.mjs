import { readFileSync, writeFileSync, appendFileSync, existsSync, mkdirSync, renameSync, chmodSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";

export const APP_DIR = dirname(dirname(fileURLToPath(import.meta.url))); // ops-autopilot/
export const REPO_DIR = dirname(APP_DIR); // vocab-ielts/
export const P = {
  env: join(APP_DIR, ".env"),
  state: join(APP_DIR, "ops-state.json"),
  status: join(APP_DIR, "opsstatus.json"),
  report: join(APP_DIR, "OPS-STATUS.md"),
  logs: join(APP_DIR, "logs"),
};

/* ---------------- env ---------------- */
export function loadEnv() {
  if (!existsSync(P.env)) throw new Error(`缺少配置文件：${P.env}（复制 .env.example 为 .env 并填写）`);
  const env = {};
  for (const raw of readFileSync(P.env, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const i = line.indexOf("=");
    if (i < 0) continue;
    const key = line.slice(0, i).trim();
    let val = line.slice(i + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) val = val.slice(1, -1);
    env[key] = val;
  }
  return env;
}
export function need(env, key) {
  const v = env[key];
  if (!v) throw new Error(`.env 缺少必填项 ${key}`);
  return v;
}

/* ---------------- logging ---------------- */
export function makeLogger() {
  mkdirSync(P.logs, { recursive: true });
  const file = join(P.logs, `ops-${new Date().toISOString().slice(0, 10)}.log`);
  const write = (level, msg, extra) => {
    const line = `${new Date().toISOString()} ${level.padEnd(5)} ${msg}${extra ? " " + JSON.stringify(extra) : ""}`;
    console.log(line);
    try { appendFileSync(file, line + "\n"); } catch {}
  };
  return {
    info: (m, e) => write("INFO", m, e),
    warn: (m, e) => write("WARN", m, e),
    error: (m, e) => write("ERROR", m, e),
  };
}

/* ---------------- state ---------------- */
const EMPTY = () => ({ phase: "smtp", smtp: {}, migration: {}, watch: {}, updatedAt: new Date().toISOString() });
export function readState() {
  try {
    const s = JSON.parse(readFileSync(P.state, "utf8"));
    return { ...EMPTY(), ...s, smtp: s.smtp || {}, migration: s.migration || {}, watch: s.watch || {} };
  } catch {
    return EMPTY();
  }
}
export function writeState(state) {
  state.updatedAt = new Date().toISOString();
  const tmp = P.state + ".tmp";
  writeFileSync(tmp, JSON.stringify(state, null, 2));
  chmodSync(tmp, 0o600);
  renameSync(tmp, P.state);
}
export function writeStatus(state, extra = {}) {
  const out = { updatedAt: new Date().toISOString(), phase: state.phase, ...state.smtp, ...extra };
  writeFileSync(P.status, JSON.stringify(out, null, 2));
  writeMarkdownReport(state, extra);
}
function writeMarkdownReport(state, extra) {
  const L = [];
  L.push("# Vocab IELTS · Ops 值守状态\n");
  L.push(`更新时间：${new Date().toLocaleString("zh-CN", { timeZone: "Asia/Shanghai" })}（北京时间）`);
  L.push(`当前阶段：**${state.phase}**\n`);
  if (state.smtp.done) L.push("- ✅ 邮件服务（SMTP）已配置并验证");
  else if (state.smtp.records?.length) {
    L.push("- ⏳ 邮件域名验证：等待 DNS 记录生效");
    L.push("  | 类型 | 主机记录 | 记录值 |");
    L.push("  |---|---|---|");
    for (const r of state.smtp.records) L.push(`  | ${r.type} | ${r.host} | ${String(r.value).slice(0, 90)} |`);
  } else L.push("- ⏳ 邮件服务配置中");
  if (state.migration.done) L.push(`- ✅ 数据库已迁移到 ${state.migration.newRef}（${state.migration.region}）`);
  else if (state.migration.newRef) L.push(`- ⏳ 迁移进行中：新项目 ${state.migration.newRef}（${state.migration.region}）`);
  if (state.watch.lastCheck) {
    L.push("\n## 24h 看护");
    L.push(`最近检查：${state.watch.lastCheck}`);
    for (const [k, v] of Object.entries(state.watch.checks || {})) L.push(`- ${k}: ${v}`);
  }
  const incidents = [...(state.watch.incidents || [])].slice(-8).reverse();
  if (incidents.length) {
    L.push("\n## 最近异常");
    for (const it of incidents) L.push(`- ${it.at} ${it.message}`);
  }
  if (extra.notes) L.push(`\n## 备注\n${extra.notes}`);
  writeFileSync(P.report, L.join("\n") + "\n");
}

/* ---------------- http ---------------- */
export async function httpJson(method, url, opts = {}) {
  const { headers = {}, body = null, timeout = 20000, proxy = null } = opts;
  if (proxy) return curlJson(method, url, { headers, body, timeout, proxy });
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(url, {
      method,
      headers,
      body: body == null ? undefined : typeof body === "string" ? body : JSON.stringify(body),
      signal: ctrl.signal,
    });
    const text = await res.text();
    let data = text;
    try { data = JSON.parse(text); } catch {}
    return { ok: res.ok, status: res.status, data, text };
  } finally {
    clearTimeout(timer);
  }
}
const CURL_STATUS_MARKER = "\\n__VOCAB_HTTP_STATUS__:";

// curl exits successfully for HTTP 4xx/5xx unless --fail is used. Parse the
// status emitted by --write-out instead of treating every completed transfer
// as HTTP 200. A transport error remains a failure even if a partial response
// happened to include a 2xx status.
export function parseCurlResponse(output, transportError = false) {
  const raw = String(output ?? "");
  const markerAt = raw.lastIndexOf(CURL_STATUS_MARKER);
  if (markerAt < 0) return { ok: false, status: 0, data: raw, text: raw };
  const text = raw.slice(0, markerAt);
  const statusText = raw.slice(markerAt + CURL_STATUS_MARKER.length).trim();
  const status = /^\\d{3}$/.test(statusText) ? Number(statusText) : 0;
  let data = text;
  try { data = JSON.parse(text); } catch {}
  return { ok: !transportError && status >= 200 && status < 300, status, data, text };
}

function curlJson(method, url, { headers, body, timeout, proxy }) {
  const args = ["-sS", "--max-time", String(Math.ceil(timeout / 1000)), "-x", proxy, "-X", method];
  for (const [k, v] of Object.entries(headers)) args.push("-H", `${k}: ${v}`);
  if (body != null) args.push("--data-binary", "@-");
  args.push("--write-out", `${CURL_STATUS_MARKER}%{http_code}`);
  let out = "";
  try {
    out = execFileSync("curl", [...args, url], {
      encoding: "utf8",
      input: body == null ? undefined : typeof body === "string" ? body : JSON.stringify(body),
      timeout: timeout + 2000,
    });
  } catch (err) {
    const stdout = String(err.stdout || "");
    const parsed = parseCurlResponse(stdout, true);
    if (parsed.status !== 0) return parsed;
    const detail = String(err.stderr || "") || stdout;
    return { ok: false, status: 0, data: detail, text: detail };
  }
  return parseCurlResponse(out);
}

/* ---------------- dns ---------------- */
export function dig(name, type = "TXT") {
  try {
    const out = execFileSync("dig", ["+short", name, type], { encoding: "utf8", timeout: 8000 });
    return out
      .split("\n")
      .map((s) => s.trim().replace(/^"+|"+$/g, "").replace(/^'|'$/g, ""))
      .filter(Boolean);
  } catch {
    return [];
  }
}
export function dnsHas(record) {
  const name = record.host === "@" ? record._domain : `${record.host}.${record._domain}`;
  const type = record.type.toUpperCase();
  const got = dig(name, type);
  const want = String(record.value).trim();
  return got.some((v) => v === want || v.includes(want) || want.includes(v));
}
export function normalizeHost(host, domain) {
  if (!host || host === "@" || host === domain) return "@";
  const h = host.replace(/\.$/, "");
  if (h.endsWith("." + domain)) return h.slice(0, -(domain.length + 1));
  return h;
}

/* ---------------- misc ---------------- */
export function randomPassword(len = 24) {
  const abc = "abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!@#%^*-_";
  const bytes = randomBytes(len);
  let out = "";
  for (let i = 0; i < len; i++) out += abc[bytes[i] % abc.length];
  return out;
}
export function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}
export function nowCST() {
  return new Date().toLocaleString("zh-CN", { timeZone: "Asia/Shanghai" });
}
export function sqlQuoteJson(value) {
  const tag = "opscopy" + randomBytes(3).toString("hex");
  return `$${tag}$${value}$${tag}$`;
}
