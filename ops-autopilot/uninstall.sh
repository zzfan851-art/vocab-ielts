#!/usr/bin/env bash
# 卸载常驻服务（不删除日志、状态与配置）。
set -euo pipefail
LABEL="com.vocabielts.ops"
PLIST="$HOME/Library/LaunchAgents/${LABEL}.plist"
launchctl bootout "gui/$(id -u)" "$PLIST" >/dev/null 2>&1 || true
rm -f "$PLIST"
echo "已停止并移除 ${LABEL}。状态文件仍在 ops-autopilot/ 下。"
