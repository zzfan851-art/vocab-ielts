#!/usr/bin/env node
import { loadEnv, makeLogger, readState, writeState, writeStatus, need, sleep } from "./lib/core.mjs";
import { SupabaseAdmin } from "./lib/supabase.mjs";
import { stepSmtp } from "./steps/smtp.mjs";
import { stepMigrate } from "./steps/migrate.mjs";
import { watchOnce } from "./watch.mjs";

const argv = process.argv.slice(2);
const once = argv.includes("--once");
const watchOnly = argv.includes("--watch");

async function main() {
  const env = loadEnv();
  const log = makeLogger();
  const pat = need(env, "SUPABASE_PAT");
  const sm = new SupabaseAdmin({ pat, log });
  const state = readState();
  if (watchOnly) state.phase = "watch";
  const saveState = (s) => writeState(s);
  const status = { notes: "" };

  const runOnce = async () => {
    if (state.phase === "smtp") {
      log.info("—— 阶段一：配置邮件服务（SMTP + 域名认证 + 邮箱验证）——");
      const ok = await stepSmtp({ env, log, sm, state, saveState, status });
      writeStatus(state, status);
      if (ok) {
        state.phase = "migrate";
        saveState(state);
        writeStatus(state, { notes: "阶段一完成，进入数据库迁移阶段。" });
      }
      return ok;
    }
    if (state.phase === "migrate") {
      log.info("—— 阶段二：迁移 Supabase 项目（悉尼 → 目标区域）——");
      const ok = await stepMigrate({ env, log, sm, state, saveState, status });
      writeStatus(state, status);
      if (ok) {
        state.phase = "watch";
        saveState(state);
      }
      return ok;
    }
    log.info("—— 阶段三：24h 看护检查 ——");
    await watchOnce({ env, log, sm, state, saveState });
    writeStatus(state, { notes: "24h 看护运行中。" });
    return true;
  };

  if (once) {
    await runOnce().catch((err) => {
      log.error("单次执行失败：" + (err?.stack || err));
      throw err;
    });
    return;
  }

  let backoff = 60 * 1000;
  let stopping = false;
  for (const sig of ["SIGINT", "SIGTERM"]) {
    process.on(sig, () => {
      log.info(`收到 ${sig}，准备退出`);
      stopping = true;
      process.exit(0);
    });
  }
  while (!stopping) {
    let waitMs;
    try {
      await runOnce();
      backoff = 60 * 1000;
      waitMs = state.phase === "watch" ? Number(env.WATCH_INTERVAL_SEC || 300) * 1000 : 3 * 60 * 1000;
    } catch (err) {
      log.error("循环执行失败：" + (err?.stack || String(err)));
      waitMs = Math.min(backoff, 15 * 60 * 1000);
      backoff = Math.min(backoff * 2, 30 * 60 * 1000);
    }
    log.info(`下一轮检查约 ${Math.round(waitMs / 1000)} 秒后`);
    await sleep(waitMs);
  }
}

main().catch((err) => {
  console.error("ops-autopilot 退出：" + (err?.message || String(err)));
  if (!/缺少配置文件|\.env 缺少必填项/.test(String(err?.message || ""))) console.error(err?.stack || "");
  process.exit(1);
});
