#!/usr/bin/env bash
# 把 Ops Autopilot 安装为 macOS 常驻服务（launchd 开机自启 + 崩溃自拉）。
set -euo pipefail
cd "$(dirname "$0")"

NODE_BIN="$(command -v node || true)"
if [ -z "$NODE_BIN" ]; then
  echo "找不到 node。请先安装 Node.js 18+（建议用官方安装包或 Homebrew）。" >&2
  exit 1
fi
if [ ! -f .env ]; then
  echo "缺少 .env。请先执行：cp .env.example .env 并填写必填项。" >&2
  exit 1
fi

echo "1) 自检…"
"$NODE_BIN" selftest.mjs

echo "2) 安装 launchd 服务…"
mkdir -p logs
PLIST="$HOME/Library/LaunchAgents/com.vocabielts.ops.plist"
LABEL="com.vocabielts.ops"
cat > "$PLIST" <<PLISTEOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>${LABEL}</string>
  <key>ProgramArguments</key>
  <array>
    <string>${NODE_BIN}</string>
    <string>${PWD}/run.mjs</string>
  </array>
  <key>WorkingDirectory</key><string>${PWD}</string>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ThrottleInterval</key><integer>30</integer>
  <key>StandardOutPath</key><string>${PWD}/logs/launchd.out.log</string>
  <key>StandardErrorPath</key><string>${PWD}/logs/launchd.err.log</string>
  <key>EnvironmentVariables</key>
  <dict>
    <key>PATH</key><string>/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin</string>
  </dict>
</dict>
</plist>
PLISTEOF

launchctl bootout "gui/$(id -u)" "$PLIST" >/dev/null 2>&1 || true
launchctl bootstrap "gui/$(id -u)" "$PLIST"
launchctl enable "gui/$(id -u)/${LABEL}"

echo "3) 已启动。查看状态："
sleep 1
launchctl print "gui/$(id -u)/${LABEL}" 2>/dev/null | head -25 || true
echo
echo "日志：$PWD/logs/ ；状态文件：$PWD/OPS-STATUS.md"
echo "停止/卸载：bash uninstall.sh"
