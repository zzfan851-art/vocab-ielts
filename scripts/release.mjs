#!/usr/bin/env node
/**
 * 一条命令发新版（域名上线后日常更新用）。
 *
 * 用法：
 *   npm run release -- 0.9.3 "修复了 xxx"      # 正式发版
 *   npm run release:dry -- 0.9.3 "试运行"      # 只检查，不改文件不构建
 *   npm run release                            # 自动 patch +1（0.9.2 -> 0.9.3）
 *
 * 做了这些事：版本号同步（package/sw/部署脚本/文档）→ 跑测试 → 构建 → 打两个 zip → 提示上传步骤。
 */
import { readFileSync, writeFileSync, existsSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const pkgPath = join(ROOT, "package.json");
const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
const oldVersion = pkg.version;

const args = process.argv.slice(2).filter((a) => a !== "--dry-run");
const dryRun = process.argv.includes("--dry-run");
const explicit = args.find((a) => /^\d+\.\d+\.\d+$/.test(a));
const note = args.filter((a) => a !== explicit).join(" ") || "版本更新";

const newVersion = explicit || (() => {
  const [maj, min, patch] = oldVersion.split(".").map(Number);
  return `${maj}.${min}.${patch + 1}`;
})();

if (newVersion === oldVersion) {
  console.error(`新版本号不能等于当前版本 ${oldVersion}`);
  process.exit(1);
}

const files = [];
const plan = [
  ["package.json", (s) => s.replace(`"version": "${oldVersion}"`, `"version": "${newVersion}"`)],
  ["package-lock.json", (s) => s.replaceAll(`"version": "${oldVersion}"`, `"version": "${newVersion}"`)],
  ["sw.js", (s) => s.replaceAll(`v${oldVersion}-app`, `v${newVersion}-app`)],
  ["public/sw.js", (s) => s.replaceAll(`v${oldVersion}-app`, `v${newVersion}-app`)],
  ["scripts/version-worker.mjs", (s) => s.replaceAll(oldVersion, newVersion)],
  ["prepare-edgeone.sh", (s) => s.replaceAll(oldVersion, newVersion)],
  ["先读我-EdgeOne 部署.md", (s) => s.replaceAll(oldVersion, newVersion)],
  ["README.md", (s) => s.replace(new RegExp(`^# Vocab IELTS ${oldVersion.replace(/\./g, "\\.")}`, "m"), `# Vocab IELTS ${newVersion}`)],
  ["RELEASE-CHECKLIST.md", (s) => s.replace(/^(# Beta acceptance checklist — )\d+\.\d+\.\d+/m, `$1${newVersion}`)],
];

for (const [rel, fn] of plan) {
  const abs = join(ROOT, rel);
  if (!existsSync(abs)) continue;
  const before = readFileSync(abs, "utf8");
  const after = fn(before);
  if (after !== before) files.push({ rel, abs, after });
}

const changelogPath = join(ROOT, "CHANGELOG.md");
const changelogBefore = existsSync(changelogPath) ? readFileSync(changelogPath, "utf8") : "";
const changelogAfter = `# Vocab IELTS · ${newVersion}\n\n- ${note}\n\n---\n\n` + changelogBefore;

console.log(`\n=== 发版计划 ${oldVersion} -> ${newVersion} ${dryRun ? "（dry-run）" : ""} ===`);
for (const f of files) console.log("  • 更新", f.rel);
console.log("  • 更新 CHANGELOG.md（新版本说明）");
if (dryRun) {
  console.log("\ndry-run 结束：未修改任何文件、未构建。");
  process.exit(0);
}

// 1) 写版本号
for (const f of files) writeFileSync(f.abs, f.after);
writeFileSync(changelogPath, changelogAfter);
console.log("\n[1/4] 版本号已同步");

// 2) 测试
const test = spawnSync(process.execPath, ["--test"], { cwd: ROOT, stdio: "inherit" });
if (test.status !== 0) {
  console.error("\n测试失败，已停止发版。请修复后重试（版本号文件已改动，可用 git diff 还原）。");
  process.exit(1);
}
console.log("[2/4] 测试通过");

// 3) 构建
rmSync(join(ROOT, "dist"), { recursive: true, force: true });
const build = spawnSync("npm", ["run", "build"], {
  cwd: ROOT,
  stdio: "inherit",
  env: { ...process.env, VOCAB_CONFIG_FILE: join(ROOT, "supabase-config.js") },
  shell: process.platform === "win32",
});
if (build.status !== 0) {
  console.error("\n构建失败，已停止。");
  process.exit(1);
}
console.log("[3/4] 构建完成（dist/）");

// 4) 打包
const edgeZip = `Vocab-IELTS-${newVersion}-EdgeOne.zip`;
const sourceZip = `Vocab-IELTS-${newVersion}-Source.zip`;
for (const z of [edgeZip, sourceZip]) {
  const p = join(ROOT, z);
  if (existsSync(p)) rmSync(p);
}
let r = spawnSync("zip", ["-qX", "-r", `../${edgeZip}`, "."], { cwd: join(ROOT, "dist"), stdio: "inherit" });
if (r.status !== 0) process.exit(1);
r = spawnSync(
  "zip",
  [
    "-qX", "-r", sourceZip, ".",
    "-x", "node_modules/*", "dist/*", ".git/*", "*.zip", ".DS_Store",
    "ops-autopilot/.env", "ops-autopilot/.env.*", "ops-autopilot/ops-state.json",
    "ops-autopilot/opsstatus.json", "ops-autopilot/OPS-STATUS.md",
    "ops-autopilot/backups/*", "ops-autopilot/logs/*",
  ],
  { cwd: ROOT, stdio: "inherit" }
);
if (r.status !== 0) process.exit(1);
console.log(`[4/4] 打包完成：${edgeZip} / ${sourceZip}`);

console.log(`
=== 下一步 ===
1. 打开 EdgeOne Makers → 项目 ielts → 构建部署 → 新建部署（选「生产」环境），上传 ${edgeZip}
2. 部署完成后，打开你的正式域名确认版本（页面底部或浏览器控制台 __version 可查）
3. PWA 用户：刷新一次页面即可拿到新版本（Service Worker 缓存带版本哈希，会自动更新）
4. 需要回滚：EdgeOne 部署列表可回退到上一个部署；本地 zip 也保留着
5. 如果这次改了数据库结构：先在 Supabase SQL Editor 执行对应的 *.sql，再发版
`);
