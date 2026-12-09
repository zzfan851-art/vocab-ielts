#!/usr/bin/env node
/**
 * 自动发布：升版本 → 测试 → 构建 → 打 zip → 提交 → 推送（GitHub main）。
 * 推送后 EdgeOne 会自动构建并部署（项目已关联仓库，生产环境跟踪 main）。
 *
 * 用法：
 *   npm run publish -- 0.11.1 "这次更新说明"
 *   npm run publish                       # 自动 patch +1
 *
 * 授权说明：用户已授权自动发布到 GitHub main（2026-12-09）。
 * 发布前会强制跑测试；测试失败会中止。
 */
import { spawnSync } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));

const args = process.argv.slice(2);
const explicit = args.find((a) => /^\d+\.\d+\.\d+$/.test(a));
let version = explicit;
if (!version) {
  const [maj, min, patch] = pkg.version.split(".").map(Number);
  version = `${maj}.${min}.${patch + 1}`;
}
const note = args.filter((a) => a !== explicit).join(" ") || "版本更新";

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { cwd: ROOT, stdio: "inherit", ...opts });
  if (r.status !== 0) {
    console.error(`\n❌ 失败：${cmd} ${args.join(" ")}`);
    process.exit(r.status || 1);
  }
}

console.log(`\n=== 自动发布 ${pkg.version} -> ${version} ===`);
if (existsSync(join(ROOT, ".github-deploy-key"))) {
  process.env.GIT_SSH_COMMAND =
    `ssh -i ${join(ROOT, ".github-deploy-key")} -o IdentitiesOnly=yes -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null`;
}

// 1) 版本 + 测试 + 构建 + 打包（release.mjs 内部会跑测试）
run(process.execPath, ["scripts/release.mjs", version, note]);

// 2) 提交
run("git", ["add", "-A"]);
run("git", ["-c", "user.name=dsh", "-c", "user.email=dsh@local", "commit", "-qm", `${version}: ${note}`]);

// 3) 推送（触发 EdgeOne 自动构建）
run("git", ["push", "origin", "main"]);

const buildId = (() => {
  try {
    const sw = readFileSync(join(ROOT, "dist/sw.js"), "utf8");
    const m = sw.match(/v\d+\.\d+\.\d+-[a-f0-9]+-app/);
    return m ? m[0] : "（未找到构建 ID）";
  } catch {
    return "（dist/sw.js 缺失）";
  }
})();

console.log(`
=== 自动发布完成 ===
版本：${version}
构建 ID：${buildId}
EdgeOne：GitHub main 已更新，项目 ielts 会自动构建（构建部署列表打开慢时可手动上传 dist 打包的 EdgeOne zip）
`);
