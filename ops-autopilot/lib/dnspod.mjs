import { httpJson } from "./core.mjs";

/**
 * DNSPod 记录自动添加（可选）。
 * DNSPOD_TOKEN 格式： "ID,TOKEN"（DNSPod 控制台 → 用户中心 → 密钥管理 → 创建 Token，权限勾选「域名 DNS 修改」）
 */
export class DnsPod {
  constructor({ token, log }) {
    this.token = token;
    this.log = log;
  }
  async call(path, form) {
    const body = new URLSearchParams({
      login_token: this.token,
      format: "json",
      ...form,
    }).toString();
    const res = await httpJson("POST", "https://dnsapi.cn/" + path, {
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": "VocabIELTS-Ops/1.0 (ops@ielts.games)",
      },
      body,
      timeout: 20000,
    });
    if (!res.ok) throw new Error(`DNSPod ${path} HTTP ${res.status}: ${String(res.text).slice(0, 200)}`);
    const st = res.data?.status;
    if (!st || st.code !== "1") {
      const err = new Error(`DNSPod ${path} 失败: ${st?.code} ${st?.message}`);
      err.code = st?.code;
      throw err;
    }
    return res.data;
  }
  async listRecords(domain) {
    const data = await this.call("Record.List", { domain });
    return data?.records || [];
  }
  /** 添加或修正一条记录；返回 {ok, action, id} */
  async upsertRecord(domain, rec) {
    const sub = rec.host === "@" ? "@" : rec.host;
    const type = rec.type.toUpperCase();
    const existing = (await this.listRecords(domain)).filter(
      (r) => r.name === sub && String(r.type).toUpperCase() === type
    );
    const value = String(rec.value);
    if (existing.length) {
      const hit = existing[0];
      if (String(hit.value) === value) return { ok: true, action: "unchanged", id: hit.id };
      await this.call("Record.Modify", {
        domain,
        record_id: String(hit.id),
        sub_domain: sub,
        record_type: type,
        record_line: "默认",
        value,
        ttl: "600",
        ...(type === "MX" ? { mx: "10" } : {}),
      });
      return { ok: true, action: "modified", id: hit.id };
    }
    try {
      const data = await this.call("Record.Create", {
        domain,
        sub_domain: sub,
        record_type: type,
        record_line: "默认",
        value,
        ttl: "600",
        ...(type === "MX" ? { mx: "10" } : {}),
      });
      return { ok: true, action: "created", id: data?.record?.id };
    } catch (err) {
      // 104 = 记录已存在：再查一次，能对上就当成功
      if (String(err.code) === "104") {
        const again = await this.listRecords(domain);
        const hit = again.find((r) => r.name === sub && String(r.type).toUpperCase() === type);
        if (hit && String(hit.value) === value) return { ok: true, action: "unchanged", id: hit.id };
      }
      throw err;
    }
  }
}
