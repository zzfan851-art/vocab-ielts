import { httpJson } from "./core.mjs";

const BASE = "https://api.supabase.com/v1";

/** Supabase Management API client (Personal Access Token). */
export class SupabaseAdmin {
  constructor({ pat, log }) {
    this.pat = pat;
    this.log = log;
  }

  async call(method, path, body) {
    const res = await httpJson(method, BASE + path, {
      headers: {
        Authorization: `Bearer ${this.pat}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: body ?? null,
      timeout: 30000,
    });
    if (!res.ok) {
      const err = new Error(`Management API ${method} ${path} -> ${res.status}: ${String(res.text).slice(0, 400)}`);
      err.status = res.status;
      err.data = res.data;
      throw err;
    }
    return res.data;
  }

  listOrganizations() {
    return this.call("GET", "/organizations");
  }
  listProjects() {
    return this.call("GET", "/projects");
  }
  getProject(ref) {
    return this.call("GET", `/projects/${ref}`);
  }
  createProject({ organizationId, name, region, dbPass, plan = "free" }) {
    return this.call("POST", "/projects", {
      organization_id: organizationId,
      name,
      region,
      db_pass: dbPass,
      plan,
    });
  }
  async waitHealthy(ref, { timeoutMs = 15 * 60 * 1000, intervalMs = 8000 } = {}) {
    const started = Date.now();
    while (Date.now() - started < timeoutMs) {
      const p = await this.getProject(ref).catch(() => null);
      const status = p?.status;
      if (status === "ACTIVE_HEALTHY") return p;
      this.log?.info?.(`等待新项目就绪：${ref} status=${status || "unknown"}`);
      await new Promise((r) => setTimeout(r, intervalMs));
    }
    throw new Error(`项目 ${ref} 在超时时间内未变为 ACTIVE_HEALTHY`);
  }
  getAuthConfig(ref) {
    return this.call("GET", `/projects/${ref}/config/auth`);
  }
  patchAuthConfig(ref, patch) {
    return this.call("PATCH", `/projects/${ref}/config/auth`, patch);
  }
  async query(ref, sql) {
    const out = await this.call("POST", `/projects/${ref}/database/query`, { query: sql });
    return out;
  }
  async apiKeys(ref) {
    const keys = await this.call("GET", `/projects/${ref}/api-keys?reveal=true`);
    return Array.isArray(keys) ? keys : (keys?.api_keys ?? []);
  }
  async publicKey(ref) {
    const keys = await this.apiKeys(ref);
    const ok =
      keys.find((k) => /publishable/i.test(k.type || k.name || "")) ||
      keys.find((k) => /anon/i.test(k.type || k.name || ""));
    if (!ok) throw new Error("未找到 anon/publishable key");
    return ok.api_key || ok.key;
  }
}
