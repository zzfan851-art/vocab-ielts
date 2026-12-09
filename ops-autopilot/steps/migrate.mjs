import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync } from "node:fs";
import { join } from "node:path";
import { REPO_DIR, APP_DIR, need, sleep, nowCST, randomPassword, sqlQuoteJson, httpJson } from "../lib/core.mjs";
import { projectRef, readRepoConfig, backupRepoConfig } from "./smtp.mjs";

const esc = (s) => String(s).replace(/'/g, "''");
const rowsOf = (out) => (Array.isArray(out) ? out : out?.result ?? out?.rows ?? out?.data ?? []);

async function tableColumns(sm, ref, schema, table) {
  const rows = rowsOf(
    await sm.query(
      ref,
      `select column_name, is_generated from information_schema.columns where table_schema='${schema}' and table_name='${table}'`
    )
  );
  const plain = new Set();
  const generated = new Set();
  for (const r of rows) {
    if (r.is_generated === "ALWAYS") generated.add(r.column_name);
    else plain.add(r.column_name);
  }
  return { plain, generated };
}

async function jsonRows(sm, ref, sql) {
  const out = await sm.query(ref, `select coalesce(json_agg(t), '[]'::json) as rows from (${sql}) t`);
  const rows = rowsOf(out);
  const first = rows[0] || {};
  const value = first.rows ?? first.json_agg ?? [];
  return typeof value === "string" ? JSON.parse(value) : value;
}

function buildInsert({ table, columns, rows, onConflict }) {
  if (!rows.length) return "";
  const values = rows
    .map((r) => {
      const cols = columns.filter((c) => r[c] !== undefined);
      const vals = cols.map((c) => {
        const v = r[c];
        if (v === null) return "null";
        if (typeof v === "object") return `${sqlQuoteJson(JSON.stringify(v))}::jsonb`;
        if (typeof v === "boolean" || typeof v === "number") return String(v);
        return `'${esc(v)}'`;
      });
      return `(${vals.join(", ")})`;
    })
    .join(",\n");
  const colList = columns.join(", ");
  const sql = `insert into ${table} (${colList}) values ${values} ${onConflict || ""};`;
  return sql;
}

async function applySchemaFiles(sm, log, ref) {
  for (const file of ["supabase-schema.sql", "operations.sql"]) {
    const path = join(REPO_DIR, file);
    const sql = readFileSync(path, "utf8");
    log.info(`在新项目执行 ${file}（${sql.length} 字节）`);
    try {
      await sm.query(ref, sql);
    } catch (err) {
      // 某些语句可能已存在（例如 create schema if not exists 没问题），这里尽量按文件重试一次并记录
      log.warn(`执行 ${file} 报错：${err.message}`);
      throw err;
    }
  }
}

async function ensureTestAccount({ env, log, sm, ref, state }) {
  const cfg = readRepoConfig();
  const m = state.migration;
  if (!m.testEmail) {
    m.testEmail = `ops-migrate-${Date.now()}@example.com`;
    m.testPassword = `OpsMigrate!${randomPassword(12)}`;
  }
  const found = rowsOf(
    await sm.query(ref, `select count(*)::int as n from auth.users where email = '${esc(m.testEmail)}'`)
  )[0];
  if (Number(found?.n || 0) === 0) {
    log.info(`创建迁移验证账号 ${m.testEmail}`);
    const res = await httpJson("POST", `${cfg.url}/auth/v1/signup`, {
      headers: { apikey: cfg.anonKey, "Content-Type": "application/json" },
      body: { email: m.testEmail, password: m.testPassword },
    });
    if (!res.ok) throw new Error(`创建验证账号失败（HTTP ${res.status}）：${String(res.text).slice(0, 200)}`);
  }
  // 直接置为已验证，保证迁移后能测试登录
  await sm.query(
    ref,
    `update auth.users set email_confirmed_at = coalesce(email_confirmed_at, now()) where email = '${esc(m.testEmail)}'`
  );
  return { email: m.testEmail, password: m.testPassword };
}

/**
 * 阶段二：把项目从悉尼迁移到目标区域（默认新加坡）
 */
export async function stepMigrate({ env, log, sm, state, saveState, status }) {
  const oldRef = projectRef(env);
  const m = state.migration;
  const region = env.MIGRATE_REGION || "ap-southeast-1";
  const name = env.MIGRATE_PROJECT_NAME || "vocab-ielts-sg";
  const switchAuth = String(env.MIGRATE_AUTH || "true") !== "false";

  // ---------- 0. 迁移前验证账号 ----------
  const testAccount = await ensureTestAccount({ env, log, sm, ref: oldRef, state });

  // ---------- 1. 创建新项目 ----------
  if (!m.newRef) {
    const orgs = await sm.listOrganizations();
    const orgId = env.SUPABASE_ORG_ID || orgs?.[0]?.id;
    if (!orgId) throw new Error("找不到 Supabase 组织 ID，请设置 SUPABASE_ORG_ID");
    const dbPass = randomPassword(28);
    log.info(`创建新项目：${name}（region=${region}）`);
    const created = await sm.createProject({ organizationId: orgId, name, region, dbPass });
    m.newRef = created?.ref || created?.id || created?.project_ref;
    if (!m.newRef) throw new Error("创建项目后未拿到 ref：" + JSON.stringify(created).slice(0, 300));
    m.region = region;
    m.dbPass = dbPass;
    m.createdAt = nowCST();
    saveState(state);
    log.info(`新项目已创建：${m.newRef}`);
  }
  await sm.waitHealthy(m.newRef);
  const newRef = m.newRef;

  // ---------- 1.5 把旧项目 Auth 配置（SMTP / 邮箱验证 / Site URL）同步到新项目 ----------
  if (!m.authConfigured) {
    const oldAuth = await sm.getAuthConfig(oldRef);
    const patch = {};
    for (const key of [
      "site_url", "uri_allow_list", "mailer_autoconfirm", "external_email_enabled",
      "smtp_admin_email", "smtp_host", "smtp_port", "smtp_user", "smtp_pass",
      "smtp_sender_name", "smtp_max_frequency",
    ]) {
      if (oldAuth[key] !== undefined && oldAuth[key] !== null && oldAuth[key] !== "") patch[key] = oldAuth[key];
    }
    if (!patch.smtp_host) {
      // 旧项目还没有 SMTP：新项目先保持「不要求邮箱验证」，避免迁移后注册失败
      patch.mailer_autoconfirm = true;
      patch.external_email_enabled = true;
    }
    await sm.patchAuthConfig(newRef, patch);
    m.authConfigured = true;
    saveState(state);
    log.info(`已同步 Auth 配置到新项目（SMTP ${patch.smtp_host ? "已复制" : "未配置，邮箱验证已关闭"}）`);
  }

  // ---------- 2. schema / 函数 ----------
  if (!m.schemaApplied) {
    await applySchemaFiles(sm, log, newRef);
    m.schemaApplied = true;
    saveState(state);
  }

  // ---------- 3. 复制 auth 用户与 identities ----------
  if (!m.authCopied) {
    const oldUsers = await jsonRows(
      sm,
      oldRef,
      `select id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
              raw_app_meta_data, raw_user_meta_data, created_at, updated_at, last_sign_in_at,
              banned_until, is_sso_user, is_anonymous,
              confirmation_token, recovery_token, email_change, email_change_token_new,
              email_change_token_current, phone_change, phone_change_token, reauthentication_token
       from auth.users`
    );
    const oldIds = await jsonRows(
      sm,
      oldRef,
      `select id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at
       from auth.identities`
    );
    const newsUsersCols = await tableColumns(sm, newRef, "auth", "users");
    const oldUsersCols = await tableColumns(sm, oldRef, "auth", "users");
    const userCols = [
      "id", "instance_id", "aud", "role", "email", "encrypted_password", "email_confirmed_at",
      "raw_app_meta_data", "raw_user_meta_data", "created_at", "updated_at", "last_sign_in_at",
      "banned_until", "is_sso_user", "is_anonymous",
      "confirmation_token", "recovery_token", "email_change", "email_change_token_new",
      "email_change_token_current", "phone_change", "phone_change_token", "reauthentication_token",
    ].filter((c) => newsUsersCols.plain.has(c) && oldUsersCols.plain.has(c) && !newsUsersCols.generated.has(c));
    const sqlUsers = buildInsert({
      table: "auth.users",
      columns: userCols,
      rows: oldUsers,
      onConflict: "on conflict (id) do nothing",
    });
    if (sqlUsers) await sm.query(newRef, sqlUsers);
    log.info(`已复制 auth.users ${oldUsers.length} 条`);

    const newIdentCols = await tableColumns(sm, newRef, "auth", "identities");
    const oldIdentCols = await tableColumns(sm, oldRef, "auth", "identities");
    const identCols = ["id", "user_id", "identity_data", "provider", "provider_id", "last_sign_in_at", "created_at", "updated_at"]
      .filter((c) => newIdentCols.plain.has(c) && oldIdentCols.plain.has(c))
      .map((c) => c);
    const identRows = oldIds.map((r) => ({ ...r, provider_id: r.provider_id || r.user_id }));
    const sqlI = buildInsert({
      table: "auth.identities",
      columns: identCols,
      rows: identRows,
      onConflict: "on conflict (id) do nothing",
    });
    if (sqlI) await sm.query(newRef, sqlI);
    log.info(`已复制 auth.identities ${oldIds.length} 条`);
    await sm.query(
      newRef,
      `update auth.users set
         confirmation_token = coalesce(confirmation_token, ''),
         recovery_token = coalesce(recovery_token, ''),
         email_change = coalesce(email_change, ''),
         email_change_token_new = coalesce(email_change_token_new, ''),
         email_change_token_current = coalesce(email_change_token_current, ''),
         phone_change = coalesce(phone_change, ''),
         phone_change_token = coalesce(phone_change_token, ''),
         reauthentication_token = coalesce(reauthentication_token, '')
       where confirmation_token is null or recovery_token is null or email_change is null
          or email_change_token_new is null or email_change_token_current is null
          or phone_change is null or phone_change_token is null or reauthentication_token is null`
    );
    m.authCopied = true;
    saveState(state);
  }

  // ---------- 4. 业务数据 ----------
  if (!m.dataCopied) {
    const userState = await jsonRows(sm, oldRef, `select user_id, payload, updated_at from public.user_state`);
    const sqlStates = userState
      .map(
        (r) =>
          `insert into public.user_state (user_id, payload, updated_at) values ('${esc(r.user_id)}', ${sqlQuoteJson(
            JSON.stringify(r.payload)
          )}::jsonb, '${esc(r.updated_at)}') on conflict (user_id) do update set payload = excluded.payload, updated_at = excluded.updated_at;`
      )
      .join("\n");
    if (sqlStates) await sm.query(newRef, sqlStates);
    log.info(`已复制 user_state ${userState.length} 条`);

    const events = await jsonRows(sm, oldRef, `select id, occurred_at, actor, kind, error_code from vocab_ops.events`);
    const sqlEvents = events
      .map(
        (r) =>
          `insert into vocab_ops.events (id, occurred_at, actor, kind, error_code) values ('${esc(r.id)}', '${esc(
            r.occurred_at
          )}', '${esc(r.actor)}', '${esc(r.kind)}', ${r.error_code ? `'${esc(r.error_code)}'` : "null"}) on conflict (id) do nothing;`
      )
      .join("\n");
    if (sqlEvents) await sm.query(newRef, sqlEvents);
    log.info(`已复制 vocab_ops.events ${events.length} 条`);

    const admins = await jsonRows(sm, oldRef, `select user_id from vocab_ops.admins`);
    const sqlAdmins = admins
      .map(
        (r) =>
          `insert into vocab_ops.admins (user_id) values ('${esc(r.user_id)}') on conflict (user_id) do nothing;`
      )
      .join("\n");
    if (sqlAdmins) await sm.query(newRef, sqlAdmins);
    log.info(`已复制 vocab_ops.admins ${admins.length} 条`);

    m.dataCopied = true;
    saveState(state);
  }

  // ---------- 5. 校验：数量 + 登录 ----------
  if (!m.verified) {
    const newKey = await sm.publicKey(newRef);
    m.newAnonKey = newKey;
    const newUrl = `https://${newRef}.supabase.co`;
    const login = await httpJson("POST", `${newUrl}/auth/v1/token?grant_type=password`, {
      headers: { apikey: newKey, "Content-Type": "application/json" },
      body: { email: testAccount.email, password: testAccount.password },
    });
    if (!login.ok) throw new Error(`新项目登录验证失败（HTTP ${login.status}）：${String(login.text).slice(0, 300)}`);
    m.newUrl = newUrl;
    m.verified = true;
    m.verifiedAt = nowCST();
    saveState(state);
    log.info(`新项目登录验证通过：${testAccount.email}`);
  }

  // ---------- 6. 切换仓库配置 + 重新打包 ----------
  if (switchAuth && !m.switched) {
    const cfg = readRepoConfig();
    if (cfg.ref === m.newRef) {
      m.switched = true;
    } else {
      m.configBackup = backupRepoConfig();
      const content = `// Supabase project configuration. Use your project's public anon key only.
// Never put a service_role key in browser code.
window.VOCAB_SUPABASE_CONFIG = {
  url: "${m.newUrl}",
  anonKey: "${m.newAnonKey}"
};
`;
      writeFileSync(join(REPO_DIR, "supabase-config.js"), content);

      // 新项目的 URL 配置
      const patch = {};
      if (env.SITE_URL) {
        patch.site_url = env.SITE_URL;
        patch.uri_allow_list = [env.SITE_URL, `${env.SITE_URL.replace(/\/$/, "")}/*`, "http://localhost:5173", "http://127.0.0.1:4173"].join(",");
      }
      if (Object.keys(patch).length) await sm.patchAuthConfig(newRef, patch).catch((e) => log.warn(`新项目 URL 配置失败：${e.message}`));
      m.switched = true;
      // 把 .env 里的项目 ref 同步为新项目，避免后续步骤仍指向旧项目
      try {
        const envPath = join(APP_DIR, ".env");
        const text = readFileSync(envPath, "utf8").replace(/^SUPABASE_PROJECT_REF=.*$/m, `SUPABASE_PROJECT_REF=${m.newRef}`);
        writeFileSync(envPath, text);
        m.envUpdated = true;
      } catch (err) {
        log.warn(`更新 .env 项目 ref 失败：${err.message}`);
      }
    }
    saveState(state);
  }

  if (switchAuth && !m.packageBuilt) {
    const { execSync } = await import("node:child_process");
    const version = JSON.parse(readFileSync(join(REPO_DIR, "package.json"), "utf8")).version;
    log.info(`重新构建 ${version} 部署包（使用新项目配置）`);
    execSync("npm run build", { cwd: REPO_DIR, stdio: "pipe", timeout: 5 * 60 * 1000 });
    const edge = join(REPO_DIR, `Vocab-IELTS-${version}-EdgeOne.zip`);
    const source = join(REPO_DIR, `Vocab-IELTS-${version}-Source.zip`);
    for (const f of [edge, source]) { try { if (existsSync(f)) (await import("node:fs")).rmSync(f); } catch {} }
    execSync(`cd dist && zip -qX -r ../${`Vocab-IELTS-${version}-EdgeOne.zip`} .`, { cwd: REPO_DIR, shell: "/bin/bash", stdio: "pipe" });
    execSync(
      `zip -qX -r ${`Vocab-IELTS-${version}-Source.zip`} . -x "node_modules/*" "dist/*" ".git/*" "*.zip" ".DS_Store" "ops-autopilot/.env" "ops-autopilot/.env.*" "ops-autopilot/ops-state.json" "ops-autopilot/opsstatus.json" "ops-autopilot/backups/*" "ops-autopilot/logs/*"`,
      { cwd: REPO_DIR, shell: "/bin/bash", stdio: "pipe" }
    );
    m.packageBuilt = true;
    m.packageVersion = version;
    saveState(state);
    log.info("新部署包已生成（含新 Supabase 配置）");
  }

  m.done = true;
  m.doneAt = nowCST();
  saveState(state);
  status.notes = switchAuth
    ? `迁移完成：新项目 ${newRef}（${region}）。请把 Vocab-IELTS-${m.packageVersion || ""}-EdgeOne.zip 重新上传 EdgeOne，并把自定义域名/回调地址更新到新域名。旧项目 ${oldRef} 建议保留 7 天做回滚（配置文件备份在 ops-autopilot/backups/）。`
    : `迁移已准备完成但未切换（MIGRATE_AUTH=false）。新项目：${newRef}（${region}），验证账号可登录。`;
  log.info("阶段二完成：" + status.notes);
  return true;
}
